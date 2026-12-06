import { Hono } from 'hono';
import { getSettings } from '../db';
import { TelegramApi } from '../telegram/api';
import type { Env } from '../types';

export const settingsRouter = new Hono<{ Bindings: Env }>();

const ALLOWED_SETTING_KEYS = [
  'shop_name',
  'bot_username',
  'telegram_bot_token',
  'telegram_webhook_secret',
  'admin_telegram_id',
  'bank_webhook_secret',
  'bank_bin',
  'bank_name',
  'bank_account_no',
  'bank_account_name',
  'pay_prefix',
  'min_deposit',
  'admin_contact_url',
  'notify_channel_url',
  'checkin_enabled',
  'checkin_reward',
  'crypto_enabled',
  'usdt_bep20_address',
  'usdt_trc20_address',
  'binance_pay_id',
  'usdt_rate',
  'order_retention_days',
  'maintenance_mode',
  'btn_wallet',
  'btn_deposit_vn',
  'btn_orders',
  'btn_lang',
  'btn_contact_admin',
  'btn_checkin',
  'btn_channel',
  'btn_back',
];

settingsRouter.get('/settings', async (c) => {
  const settings = await getSettings(c.env.DB, c.env);
  const origin = new URL(c.req.url).origin;
  return c.json({
    ok: true,
    settings,
    webhooks: {
      telegramUrl: `${origin}/webhook/telegram`,
      bankUrl: `${origin}/webhook/bank`,
      hasBotToken: Boolean(settings.telegram_bot_token),
      hasBankSecret: Boolean(settings.bank_webhook_secret),
      hasEncryptionKey: Boolean(c.env.DATA_ENCRYPTION_KEY),
    },
  });
});

settingsRouter.put('/settings', async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const now = Math.floor(Date.now() / 1000);
  const stmts = [];

  for (const key of ALLOWED_SETTING_KEYS) {
    if (key in body) {
      const rawVal = body[key];
      const strVal =
        typeof rawVal === 'boolean' ? (rawVal ? '1' : '0') : String(rawVal ?? '').trim();
      stmts.push(
        c.env.DB
          .prepare(
            `INSERT INTO settings (key, value, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = ?3`
          )
          .bind(key, strVal, now)
      );
    }
  }

  if (stmts.length > 0) {
    await c.env.DB.batch(stmts);
  }

  // Keep saved bot_menu_json button labels synchronized if Admin updated basic labels from Templates tab
  const legacyToAction: Record<string, string> = {
    btn_wallet: 'wallet',
    btn_deposit_vn: 'dep_bank',
    btn_orders: 'orders',
    btn_lang: 'lang',
    btn_contact_admin: 'contact_admin',
    btn_checkin: 'checkin',
    btn_channel: 'notify_channel',
    btn_back: 'categories',
  };
  const touchedActions = new Map<string, string>();
  for (const [k, act] of Object.entries(legacyToAction)) {
    if (k in body && String(body[k] ?? '').trim()) {
      touchedActions.set(act, String(body[k]).trim());
    }
  }
  if (touchedActions.size > 0) {
    const existing = await c.env.DB
      .prepare("SELECT value FROM settings WHERE key = 'bot_menu_json'")
      .first<{ value: string }>();
    if (existing?.value) {
      try {
        const parsed = JSON.parse(existing.value) as {
          inlineRows?: Array<Array<{ type?: string; value?: string; label?: string }>>;
        };
        if (Array.isArray(parsed.inlineRows)) {
          for (const row of parsed.inlineRows) {
            for (const btn of row) {
              if (btn.type === 'action' && btn.value && touchedActions.has(btn.value)) {
                btn.label = touchedActions.get(btn.value)!;
              }
            }
          }
          await c.env.DB
            .prepare("UPDATE settings SET value = ?1, updated_at = ?2 WHERE key = 'bot_menu_json'")
            .bind(JSON.stringify(parsed), now)
            .run();
        }
      } catch {
        // ignore malformed json
      }
    }
  }
  return c.json({ ok: true });
});

settingsRouter.get('/telegram/webhook', async (c) => {
  const settings = await getSettings(c.env.DB, c.env);
  if (!settings.telegram_bot_token) {
    return c.json({ ok: false, error: 'Chưa nhập Mã Token Bot Telegram trong Cài đặt.' }, 400);
  }
  const tg = new TelegramApi(settings.telegram_bot_token);
  const info = await tg.getWebhookInfo();
  return c.json({ ok: true, info });
});

settingsRouter.post('/telegram/webhook', async (c) => {
  const settings = await getSettings(c.env.DB, c.env);
  if (!settings.telegram_bot_token) {
    return c.json({ ok: false, error: 'Chưa nhập Mã Token Bot Telegram trong Cài đặt.' }, 400);
  }
  const body = await c.req.json<{ baseUrl?: string }>().catch(() => ({ baseUrl: '' }));
  const origin = (body.baseUrl || new URL(c.req.url).origin).replace(/\/+$/, '');
  const webhookUrl = `${origin}/webhook/telegram`;

  const tg = new TelegramApi(settings.telegram_bot_token);
  const res = await tg.setWebhook(webhookUrl, settings.telegram_webhook_secret || undefined);
  return c.json({ ...res, webhookUrl });
});

settingsRouter.post('/broadcast', async (c) => {
  const settings = await getSettings(c.env.DB, c.env);
  if (!settings.telegram_bot_token) {
    return c.json({ ok: false, error: 'Chưa nhập Mã Token Bot Telegram trong Cài đặt.' }, 400);
  }
  const body = await c.req.json<{ message?: string }>();
  const message = String(body.message || '').trim();
  if (!message) {
    return c.json({ ok: false, error: 'Nội dung thông báo không được trống.' }, 400);
  }

  const { results } = await c.env.DB
    .prepare('SELECT telegram_id FROM users WHERE is_banned = 0')
    .all<{ telegram_id: number }>();

  const tg = new TelegramApi(settings.telegram_bot_token);

  c.executionCtx.waitUntil(
    (async () => {
      for (let i = 0; i < results.length; i += 20) {
        const batch = results.slice(i, i + 20);
        await Promise.allSettled(
          batch.map((u) =>
            tg.sendMessage(u.telegram_id, message, {
              inline_keyboard: [[{ text: 'Xem danh mục sản phẩm', callback_data: 'm:home' }]],
            })
          )
        );
        if (i + 20 < results.length) {
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
    })()
  );

  return c.json({ ok: true, targetCount: results.length });
});
