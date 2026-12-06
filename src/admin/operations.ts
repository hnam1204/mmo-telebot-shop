import { Hono } from 'hono';
import { processBankTransactions } from '../bank/webhook';
import { decryptPayload } from '../crypto';
import {
  formatVnd,
  getOrderItemsDecrypted,
  getRuntimeConfig,
  getSettings,
  purgeExpiredData,
  vnDateString,
} from '../db';
import { escapeHtml, TelegramApi } from '../telegram/api';
import { renderTemplate } from '../templates';
import type { DepositRow, Env, OrderRow, UserRow } from '../types';

export const operationsRouter = new Hono<{ Bindings: Env }>();

// Orders (7-day window) & 1-Click Warranty Replacement
operationsRouter.get('/orders', async (c) => {
  const q = (c.req.query('q') || '').trim();
  const now = Math.floor(Date.now() / 1000);

  const stmt = q
    ? c.env.DB
        .prepare(
          `SELECT o.*, u.username, u.full_name
           FROM orders o
           LEFT JOIN users u ON u.telegram_id = o.telegram_id
           WHERE o.expires_at > ?1 AND (o.id LIKE ?2 OR CAST(o.telegram_id AS TEXT) LIKE ?2)
           ORDER BY o.created_at DESC
           LIMIT 100`
        )
        .bind(now, `%${q}%`)
    : c.env.DB
        .prepare(
          `SELECT o.*, u.username, u.full_name
           FROM orders o
           LEFT JOIN users u ON u.telegram_id = o.telegram_id
           WHERE o.expires_at > ?1
           ORDER BY o.created_at DESC
           LIMIT 100`
        )
        .bind(now);

  const { results } = await stmt.all<OrderRow & { username: string | null; full_name: string | null }>();
  return c.json({ ok: true, orders: results });
});

operationsRouter.get('/orders/:id', async (c) => {
  const orderId = c.req.param('id');
  const detail = await getOrderItemsDecrypted(c.env.DB, orderId, undefined, c.env.DATA_ENCRYPTION_KEY);
  if (!detail) {
    return c.json({ ok: false, error: 'Không tìm thấy đơn hàng (hoặc đã quá 7 ngày).' }, 404);
  }
  return c.json({ ok: true, order: detail.order, items: detail.items });
});

operationsRouter.post('/orders/:id/warranty', async (c) => {
  const orderId = c.req.param('id');
  const order = await c.env.DB
    .prepare('SELECT * FROM orders WHERE id = ?1')
    .bind(orderId)
    .first<OrderRow>();

  if (!order) {
    return c.json({ ok: false, error: 'Đơn hàng không tồn tại.' }, 404);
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
      { ok: false, error: 'Kho của sản phẩm này hiện đã hết, không thể lấy hàng bảo hành.' },
      400
    );
  }

  const plainItem = await decryptPayload(claimed.payload, c.env.DATA_ENCRYPTION_KEY);
  const { settings, templates } = await getRuntimeConfig(c.env.DB, c.env);

  if (settings.telegram_bot_token) {
    const tg = new TelegramApi(settings.telegram_bot_token);
    const warrantyMsg = renderTemplate(templates, 'tpl_warranty_delivery', {
      order_id: order.id,
      product_name: escapeHtml(order.product_name),
      item: escapeHtml(plainItem),
    });
    c.executionCtx.waitUntil(tg.sendMessage(order.telegram_id, warrantyMsg));
  }

  return c.json({ ok: true, replacement: plainItem });
});

operationsRouter.post('/orders/purge', async (c) => {
  const settings = await getSettings(c.env.DB, c.env);
  const stats = await purgeExpiredData(c.env.DB, settings.order_retention_days);
  return c.json({ ok: true, ...stats });
});

// Users & Wallet Adjustments
operationsRouter.get('/users', async (c) => {
  const q = (c.req.query('q') || '').trim();
  const stmt = q
    ? c.env.DB
        .prepare(
          `SELECT * FROM users
           WHERE CAST(telegram_id AS TEXT) LIKE ?1
              OR username LIKE ?1
              OR full_name LIKE ?1
              OR pay_code LIKE ?1
           ORDER BY created_at DESC
           LIMIT 100`
        )
        .bind(`%${q}%`)
    : c.env.DB.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 100');

  const { results } = await stmt.all<UserRow>();
  return c.json({ ok: true, users: results });
});

operationsRouter.get('/users/:id/logs', async (c) => {
  const telegramId = parseInt(c.req.param('id'), 10);
  const { results } = await c.env.DB
    .prepare('SELECT * FROM balance_logs WHERE telegram_id = ?1 ORDER BY created_at DESC LIMIT 50')
    .bind(telegramId)
    .all<Record<string, unknown>>();
  return c.json({ ok: true, logs: results });
});

operationsRouter.post('/users/:id/balance', async (c) => {
  const telegramId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json<{ delta?: number; reason?: string; notify?: boolean }>();
  const delta = Math.trunc(Number(body.delta ?? 0));
  const reason = String(body.reason || 'Admin điều chỉnh số dư').trim();

  if (!delta) return c.json({ ok: false, error: 'Số tiền cộng/trừ phải khác 0.' }, 400);

  const now = Math.floor(Date.now() / 1000);
  try {
    const updated = await c.env.DB
      .prepare(
        `UPDATE users
         SET balance = balance + ?1,
             total_deposited = CASE WHEN ?1 > 0 THEN total_deposited + ?1 ELSE total_deposited END
         WHERE telegram_id = ?2
         RETURNING balance`
      )
      .bind(delta, telegramId)
      .first<{ balance: number }>();

    if (!updated) return c.json({ ok: false, error: 'Không tìm thấy khách hàng.' }, 404);

    await c.env.DB
      .prepare(
        `INSERT INTO balance_logs (telegram_id, delta, balance_after, reason, ref_id, created_at)
         VALUES (?1, ?2, ?3, ?4, 'ADMIN_MANUAL', ?5)`
      )
      .bind(telegramId, delta, updated.balance, reason, now)
      .run();

    const settings = await getSettings(c.env.DB, c.env);
    if (body.notify !== false && settings.telegram_bot_token) {
      const tg = new TelegramApi(settings.telegram_bot_token);
      const signLabel = delta > 0 ? `+${formatVnd(delta)}` : formatVnd(delta);
      c.executionCtx.waitUntil(
        tg.sendMessage(
          telegramId,
          `<b>CẬP NHẬT SỐ DƯ VÍ</b>\n────────────────────\nBiến động: <b>${signLabel}</b>\nNội dung: ${escapeHtml(
            reason
          )}\nSố dư mới: <b>${formatVnd(updated.balance)}</b>`
        )
      );
    }

    return c.json({ ok: true, newBalance: updated.balance });
  } catch {
    return c.json({ ok: false, error: 'Không thể trừ số dư xuống dưới 0đ.' }, 400);
  }
});

operationsRouter.post('/users/:id/ban', async (c) => {
  const telegramId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json<{ is_banned?: boolean }>();
  const banned = body.is_banned ? 1 : 0;
  await c.env.DB
    .prepare('UPDATE users SET is_banned = ?1 WHERE telegram_id = ?2')
    .bind(banned, telegramId)
    .run();
  return c.json({ ok: true, is_banned: banned });
});

// Deposits & Manual Assignment
operationsRouter.get('/deposits', async (c) => {
  const status = c.req.query('status') || 'all';
  const stmt =
    status !== 'all'
      ? c.env.DB
          .prepare('SELECT * FROM deposits WHERE status = ?1 ORDER BY created_at DESC LIMIT 100')
          .bind(status)
      : c.env.DB.prepare('SELECT * FROM deposits ORDER BY created_at DESC LIMIT 100');

  const { results } = await stmt.all<DepositRow>();
  return c.json({ ok: true, deposits: results });
});

operationsRouter.post('/deposits/:id/assign', async (c) => {
  const depositId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json<{ target?: string }>();
  const target = String(body.target || '').trim();
  if (!target) return c.json({ ok: false, error: 'Nhập ID Telegram hoặc Mã nạp của khách.' }, 400);

  const deposit = await c.env.DB
    .prepare("SELECT * FROM deposits WHERE id = ?1 AND status = 'unmatched'")
    .bind(depositId)
    .first<DepositRow>();

  if (!deposit) {
    return c.json({ ok: false, error: 'Giao dịch không tồn tại hoặc đã được cộng trước đó.' }, 400);
  }

  const user = await c.env.DB
    .prepare('SELECT * FROM users WHERE CAST(telegram_id AS TEXT) = ?1 OR UPPER(pay_code) = UPPER(?1)')
    .bind(target)
    .first<UserRow>();

  if (!user) {
    return c.json({ ok: false, error: 'Không tìm thấy khách hàng khớp ID / Mã nạp này.' }, 404);
  }

  const now = Math.floor(Date.now() / 1000);
  const statDate = vnDateString();

  const batch = await c.env.DB.batch([
    c.env.DB
      .prepare(
        `UPDATE deposits
         SET telegram_id = ?1, pay_code_matched = ?2, status = 'manual_assigned'
         WHERE id = ?3 AND status = 'unmatched'`
      )
      .bind(user.telegram_id, user.pay_code, depositId),
    c.env.DB
      .prepare(
        `UPDATE users
         SET balance = balance + ?1, total_deposited = total_deposited + ?1
         WHERE telegram_id = ?2
         RETURNING balance`
      )
      .bind(deposit.amount, user.telegram_id),
    c.env.DB
      .prepare(
        `INSERT INTO balance_logs (telegram_id, delta, balance_after, reason, ref_id, created_at)
         SELECT telegram_id, ?1, balance, 'Gán giao dịch nạp thủ công', ?2, ?3
         FROM users WHERE telegram_id = ?4`
      )
      .bind(deposit.amount, deposit.bank_tx_id, now, user.telegram_id),
    c.env.DB
      .prepare(
        `INSERT INTO daily_stats (stat_date, deposit_amount)
         VALUES (?1, ?2)
         ON CONFLICT(stat_date) DO UPDATE SET deposit_amount = deposit_amount + ?2`
      )
      .bind(statDate, deposit.amount),
  ]);

  const rows = (batch[1].results || []) as Array<{ balance: number }>;
  const newBalance = rows[0]?.balance ?? user.balance + deposit.amount;

  const { settings, templates } = await getRuntimeConfig(c.env.DB, c.env);
  if (settings.telegram_bot_token) {
    const tg = new TelegramApi(settings.telegram_bot_token);
    const msg = renderTemplate(templates, 'tpl_deposit_success', {
      amount: formatVnd(deposit.amount),
      new_balance: formatVnd(newBalance),
      tx_id: escapeHtml(deposit.bank_tx_id),
    });
    c.executionCtx.waitUntil(tg.sendMessage(user.telegram_id, msg));
  }

  return c.json({ ok: true, newBalance });
});

operationsRouter.post('/deposits/simulate', async (c) => {
  const body = await c.req.json<{ amount?: number; content?: string }>();
  const amount = Math.trunc(Number(body.amount || 0));
  const content = String(body.content || '').trim();
  if (amount <= 0) return c.json({ ok: false, error: 'Số tiền kiểm thử phải lớn hơn 0.' }, 400);

  const res = await processBankTransactions(
    [{ bankTxId: `SIM_${Date.now()}`, amount, content, gateway: 'admin_test' }],
    c.env,
    c.executionCtx
  );
  return c.json({ ok: true, ...res });
});
