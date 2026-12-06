import { Hono } from 'hono';
import { getSettings, listActiveProductsWithStock } from '../db';
import { buildDefaultMenuConfig, MENU_ACTIONS, sanitizeMenuConfig } from '../menu';
import { TelegramApi } from '../telegram/api';
import type { Env } from '../types';

export const menuRouter = new Hono<{ Bindings: Env }>();

menuRouter.get('/menu', async (c) => {
  const [settings, products] = await Promise.all([
    getSettings(c.env.DB, c.env),
    listActiveProductsWithStock(c.env.DB),
  ]);

  return c.json({
    ok: true,
    menu: settings.menu_config,
    actions: MENU_ACTIONS,
    shopName: settings.shop_name,
    hasBotToken: Boolean(settings.telegram_bot_token),
    cryptoEnabled: settings.crypto_enabled,
    checkinEnabled: settings.checkin_enabled,
    sampleProducts: products.slice(0, 6).map((p) => ({
      id: p.id,
      name: p.name,
      button_label: p.button_label,
      price: p.price,
      stock: p.stock,
    })),
  });
});

menuRouter.put('/menu', async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const settings = await getSettings(c.env.DB, c.env);
  const sanitized = sanitizeMenuConfig(body.menu ?? body, settings);
  const now = Math.floor(Date.now() / 1000);

  const stmts = [
    c.env.DB
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ('bot_menu_json', ?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2`
      )
      .bind(JSON.stringify(sanitized), now),
  ];

  // Keep legacy single-button labels synced for secondary screens (wallet/checkout/orders)
  const actionToLegacyKey: Record<string, string> = {
    wallet: 'btn_wallet',
    dep_bank: 'btn_deposit_vn',
    orders: 'btn_orders',
    lang: 'btn_lang',
    contact_admin: 'btn_contact_admin',
    checkin: 'btn_checkin',
    notify_channel: 'btn_channel',
    categories: 'btn_back',
  };

  const syncedKeys = new Set<string>();
  for (const row of sanitized.inlineRows) {
    for (const btn of row) {
      if (btn.type === 'action' && actionToLegacyKey[btn.value]) {
        const legacyKey = actionToLegacyKey[btn.value];
        if (!syncedKeys.has(legacyKey)) {
          syncedKeys.add(legacyKey);
          stmts.push(
            c.env.DB
              .prepare(
                `INSERT INTO settings (key, value, updated_at)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = ?3`
              )
              .bind(legacyKey, btn.label, now)
          );
        }
      }
    }
  }

  await c.env.DB.batch(stmts);
  return c.json({ ok: true, menu: sanitized });
});

menuRouter.post('/menu/reset', async (c) => {
  await c.env.DB.prepare("DELETE FROM settings WHERE key = 'bot_menu_json'").run();
  const settings = await getSettings(c.env.DB, c.env);
  const defaults = buildDefaultMenuConfig(settings);
  return c.json({ ok: true, menu: defaults });
});

menuRouter.post('/menu/sync-commands', async (c) => {
  const settings = await getSettings(c.env.DB, c.env);
  if (!settings.telegram_bot_token) {
    return c.json(
      { ok: false, error: 'Chưa kết nối Mã Token Bot Telegram trong mục Cài đặt hệ thống.' },
      400
    );
  }

  const tg = new TelegramApi(settings.telegram_bot_token);
  const commands = settings.menu_config.commands.map((item) => ({
    command: item.command,
    description: item.description,
  }));

  const cmdRes = await tg.setMyCommands(commands);
  if (!cmdRes.ok) {
    return c.json(
      { ok: false, error: cmdRes.description || 'Telegram từ chối cập nhật danh sách lệnh.' },
      400
    );
  }

  await tg.setChatMenuButton();
  return c.json({ ok: true, syncedCount: commands.length });
});
