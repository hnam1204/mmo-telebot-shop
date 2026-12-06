import { Hono } from 'hono';
import { decryptPayload } from '../crypto';
import { appendTicketMessage, createSupportTicket, getRuntimeConfig } from '../db';
import { escapeHtml, TelegramApi } from '../telegram/api';
import { renderTemplate } from '../templates';
import type { Env, OrderRow, TicketMessageRow, TicketRow, UserRow } from '../types';

export const ticketsRouter = new Hono<{ Bindings: Env }>();

ticketsRouter.get('/tickets', async (c) => {
  const status = c.req.query('status') || 'all';
  const q = (c.req.query('q') || '').trim();

  const whereParts: string[] = [];
  const binds: unknown[] = [];

  if (status !== 'all') {
    binds.push(status);
    whereParts.push(`t.status = ?${binds.length}`);
  }
  if (q) {
    binds.push(`%${q}%`);
    const p = `?${binds.length}`;
    whereParts.push(
      `(CAST(t.id AS TEXT) LIKE ${p} OR CAST(t.telegram_id AS TEXT) LIKE ${p} OR COALESCE(u.username, '') LIKE ${p} OR COALESCE(u.full_name, '') LIKE ${p} OR COALESCE(t.order_id, '') LIKE ${p} OR t.message LIKE ${p})`
    );
  }

  const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
  const sql = `
    SELECT
      t.*,
      u.username,
      u.full_name,
      COALESCE(u.balance, 0) AS balance,
      COALESCE(
        (SELECT m.body FROM ticket_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1),
        t.admin_reply,
        t.message
      ) AS last_message,
      COALESCE(
        (SELECT m.sender FROM ticket_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1),
        CASE WHEN t.admin_reply IS NOT NULL THEN 'admin' ELSE 'customer' END
      ) AS last_sender,
      COALESCE(
        (SELECT m.created_at FROM ticket_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1),
        t.replied_at,
        t.created_at
      ) AS last_at,
      (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) AS message_count
    FROM tickets t
    LEFT JOIN users u ON u.telegram_id = t.telegram_id
    ${whereClause}
    ORDER BY CASE WHEN t.status = 'open' THEN 0 WHEN t.status = 'replied' THEN 1 ELSE 2 END,
             last_at DESC,
             t.id DESC
    LIMIT 100
  `;

  const stmt = binds.length > 0 ? c.env.DB.prepare(sql).bind(...binds) : c.env.DB.prepare(sql);
  const { results } = await stmt.all<TicketRow>();
  return c.json({ ok: true, tickets: results });
});

ticketsRouter.post('/tickets', async (c) => {
  const body = await c.req.json<{ telegram_id?: number | string; order_id?: string; message?: string }>();
  const target = String(body.telegram_id || '').trim();
  const message = String(body.message || '').trim();
  const orderId = body.order_id ? String(body.order_id).trim() : null;

  if (!target || !message) {
    return c.json({ ok: false, error: 'Vui lòng nhập ID Telegram khách hàng và nội dung tin nhắn.' }, 400);
  }

  const user = await c.env.DB
    .prepare('SELECT * FROM users WHERE CAST(telegram_id AS TEXT) = ?1 OR UPPER(username) = UPPER(?2) OR UPPER(pay_code) = UPPER(?1)')
    .bind(target, target.replace(/^@/, ''))
    .first<UserRow>();

  const telegramId = user ? user.telegram_id : parseInt(target.replace(/\D/g, ''), 10);
  if (!telegramId || !Number.isFinite(telegramId)) {
    return c.json({ ok: false, error: 'Không tìm thấy khách hàng khớp ID / username này.' }, 404);
  }

  const ticketId = await createSupportTicket(c.env.DB, telegramId, message, orderId, 'admin');

  const { settings, templates } = await getRuntimeConfig(c.env.DB, c.env);
  if (settings.telegram_bot_token) {
    const tg = new TelegramApi(settings.telegram_bot_token);
    const orderLine = orderId ? `\nĐơn hàng: <code>${escapeHtml(orderId)}</code>` : '';
    const msgText = renderTemplate(templates, 'tpl_ticket_reply', {
      ticket_id: ticketId,
      order_line: orderLine,
      reply: escapeHtml(message),
    });
    c.executionCtx.waitUntil(
      tg.sendMessage(telegramId, msgText, {
        inline_keyboard: [
          [{ text: '💬 Nhắn tiếp cho Admin', callback_data: `tkreply:${ticketId}` }],
          [{ text: settings.btn_back, callback_data: 'm:home' }],
        ],
      })
    );
  }

  return c.json({ ok: true, id: ticketId });
});

ticketsRouter.get('/tickets/:id/messages', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  const ticket = await c.env.DB
    .prepare(
      `SELECT t.*, u.username, u.full_name, COALESCE(u.balance, 0) AS balance
       FROM tickets t
       LEFT JOIN users u ON u.telegram_id = t.telegram_id
       WHERE t.id = ?1`
    )
    .bind(id)
    .first<TicketRow>();

  if (!ticket) {
    return c.json({ ok: false, error: 'Không tìm thấy cuộc trò chuyện hỗ trợ.' }, 404);
  }

  const [msgsRes, orderRow] = await Promise.all([
    c.env.DB
      .prepare('SELECT * FROM ticket_messages WHERE ticket_id = ?1 ORDER BY id ASC LIMIT 250')
      .bind(id)
      .all<TicketMessageRow>(),
    ticket.order_id
      ? c.env.DB
          .prepare('SELECT id, product_name, quantity, total_price, created_at FROM orders WHERE id = ?1')
          .bind(ticket.order_id)
          .first<Pick<OrderRow, 'id' | 'product_name' | 'quantity' | 'total_price' | 'created_at'>>()
      : Promise.resolve(null),
  ]);

  let messages = msgsRes.results || [];
  // Fallback for legacy tickets created before ticket_messages table
  if (messages.length === 0) {
    messages = [
      {
        id: 0,
        ticket_id: ticket.id,
        sender: 'customer',
        body: ticket.message,
        created_at: ticket.created_at,
      },
    ];
    if (ticket.admin_reply) {
      messages.push({
        id: 1,
        ticket_id: ticket.id,
        sender: 'admin',
        body: ticket.admin_reply,
        created_at: ticket.replied_at || ticket.created_at,
      });
    }
  }

  return c.json({
    ok: true,
    ticket,
    order: orderRow || null,
    messages,
  });
});

async function handleAdminSendReply(c: {
  req: { param: (k: string) => string; json: <T>() => Promise<T> };
  env: Env;
  executionCtx: { waitUntil: (p: Promise<unknown>) => void };
  json: (data: unknown, status?: number) => Response;
}) {
  const id = parseInt(c.req.param('id'), 10);
  const body = await c.req.json<{ body?: string; reply?: string }>();
  const text = String(body.body ?? body.reply ?? '').trim();
  if (!text) return c.json({ ok: false, error: 'Nội dung tin nhắn không được trống.' }, 400);

  const ticket = await c.env.DB
    .prepare('SELECT * FROM tickets WHERE id = ?1')
    .bind(id)
    .first<TicketRow>();

  if (!ticket) return c.json({ ok: false, error: 'Không tìm thấy yêu cầu hỗ trợ.' }, 404);

  const savedMsg = await appendTicketMessage(c.env.DB, id, 'admin', text);

  const { settings, templates } = await getRuntimeConfig(c.env.DB, c.env);
  if (settings.telegram_bot_token) {
    const tg = new TelegramApi(settings.telegram_bot_token);
    const orderLine = ticket.order_id ? `\nĐơn hàng: <code>${escapeHtml(ticket.order_id)}</code>` : '';
    const msg = renderTemplate(templates, 'tpl_ticket_reply', {
      ticket_id: ticket.id,
      order_line: orderLine,
      reply: escapeHtml(text),
    });
    c.executionCtx.waitUntil(
      tg.sendMessage(ticket.telegram_id, msg, {
        inline_keyboard: [
          [{ text: '💬 Nhắn tiếp cho Admin', callback_data: `tkreply:${ticket.id}` }],
          [{ text: settings.btn_back, callback_data: 'm:home' }],
        ],
      })
    );
  }

  return c.json({ ok: true, message: savedMsg });
}

ticketsRouter.post('/tickets/:id/messages', (c) => handleAdminSendReply(c as never));
ticketsRouter.post('/tickets/:id/reply', (c) => handleAdminSendReply(c as never));

ticketsRouter.post('/tickets/:id/warranty', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  const ticket = await c.env.DB
    .prepare('SELECT * FROM tickets WHERE id = ?1')
    .bind(id)
    .first<TicketRow>();

  if (!ticket || !ticket.order_id) {
    return c.json({ ok: false, error: 'Cuộc trò chuyện này chưa gắn với mã đơn hàng nào.' }, 400);
  }

  const order = await c.env.DB
    .prepare('SELECT * FROM orders WHERE id = ?1')
    .bind(ticket.order_id)
    .first<OrderRow>();

  if (!order) {
    return c.json({ ok: false, error: 'Đơn hàng đã hết hạn lưu trữ 7 ngày hoặc không tồn tại.' }, 404);
  }

  const now = Math.floor(Date.now() / 1000);
  const claimed = await c.env.DB
    .prepare(
      `UPDATE product_items
       SET status = 'sold',
           order_id = ?1,
           is_warranty = 1,
           sold_at = ?2
       WHERE id IN (
         SELECT id FROM product_items
         WHERE product_id = ?3 AND status = 'available'
         ORDER BY id ASC
         LIMIT 1
       )
       RETURNING id, payload`
    )
    .bind(order.id, now, order.product_id)
    .first<{ id: number; payload: string }>();

  if (!claimed) {
    return c.json(
      { ok: false, error: 'Kho sản phẩm này hiện đã hết, không thể xuất hàng bảo hành.' },
      400
    );
  }

  const plainItem = await decryptPayload(claimed.payload, c.env.DATA_ENCRYPTION_KEY);
  const systemMessage = await appendTicketMessage(
    c.env.DB,
    id,
    'system',
    `Đã cấp đổi 1 sản phẩm bảo hành cho đơn ${order.id} (${order.product_name})`
  );

  const { settings, templates } = await getRuntimeConfig(c.env.DB, c.env);
  if (settings.telegram_bot_token) {
    const tg = new TelegramApi(settings.telegram_bot_token);
    const warrantyMsg = renderTemplate(templates, 'tpl_warranty_delivery', {
      order_id: order.id,
      product_name: escapeHtml(order.product_name),
      item: escapeHtml(plainItem),
    });
    c.executionCtx.waitUntil(
      tg.sendMessage(order.telegram_id, warrantyMsg, {
        inline_keyboard: [[{ text: '💬 Phản hồi lại Admin', callback_data: `tkreply:${id}` }]],
      })
    );
  }

  return c.json({ ok: true, replacement: plainItem, systemMessage });
});

ticketsRouter.post('/tickets/:id/close', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  await c.env.DB.prepare("UPDATE tickets SET status = 'closed' WHERE id = ?1").bind(id).run();
  await appendTicketMessage(c.env.DB, id, 'system', 'Quản trị viên đã đóng phiên hỗ trợ này.');
  return c.json({ ok: true });
});

ticketsRouter.post('/tickets/:id/reopen', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  await c.env.DB.prepare("UPDATE tickets SET status = 'open' WHERE id = ?1").bind(id).run();
  await appendTicketMessage(c.env.DB, id, 'system', 'Quản trị viên đã mở lại cuộc trò chuyện.');
  return c.json({ ok: true });
});
