import { Hono } from 'hono';
import { adminApp } from './admin/routes';
import {
  parseBankWebhookPayload,
  processBankTransactions,
  verifyBankWebhookAuth,
} from './bank/webhook';
import { timingSafeEqualStr } from './crypto';
import { getSettings, purgeExpiredData } from './db';
import type { TelegramUpdate } from './telegram/api';
import { handleTelegramUpdate } from './telegram/handler';
import type { Env } from './types';

const app = new Hono<{ Bindings: Env }>();

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    service: 'mmo-telebot-cloudflare',
    timestamp: Math.floor(Date.now() / 1000),
  })
);

// 1. TELEGRAM BOT WEBHOOK
app.post('/webhook/telegram', async (c) => {
  const settings = await getSettings(c.env.DB, c.env).catch(() => null);
  const expectedSecret = settings?.telegram_webhook_secret || c.env.TELEGRAM_WEBHOOK_SECRET || '';

  if (expectedSecret) {
    const incomingSecret = c.req.header('X-Telegram-Bot-Api-Secret-Token') || '';
    const valid = await timingSafeEqualStr(incomingSecret, expectedSecret);
    if (!valid) {
      return c.json({ ok: false, error: 'Invalid Telegram secret token' }, 401);
    }
  }

  const update = await c.req.json<TelegramUpdate>().catch(() => null);
  if (!update) {
    return c.json({ ok: true });
  }

  await handleTelegramUpdate(update, c.env, c.executionCtx);
  return c.json({ ok: true });
});

// 2. AUTO BANK SCANNER WEBHOOK (SePay / Casso / Android Forwarder)
app.post('/webhook/bank', async (c) => {
  const settings = await getSettings(c.env.DB, c.env);
  const authorized = await verifyBankWebhookAuth(c.req.raw, settings.bank_webhook_secret);
  if (!authorized) {
    return c.json({ success: false, error: 'Unauthorized bank webhook' }, 401);
  }

  const payload = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!payload) {
    return c.json({ success: false, error: 'Invalid JSON payload' }, 400);
  }

  const txList = parseBankWebhookPayload(payload);
  if (txList.length === 0) {
    return c.json({ success: true, message: 'No incoming positive transactions' });
  }

  const result = await processBankTransactions(txList, c.env, c.executionCtx);
  return c.json({ success: true, ...result });
});

// 3. WEB ADMIN REST API
app.route('/api/admin', adminApp);

// 4. ADMIN DASHBOARD STATIC SPA ASSETS
app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('MMO TeleBot Cloudflare Worker Active', 200);
});

export default {
  fetch: app.fetch,

  // Hourly Cron Trigger: Auto-purges orders & sold credentials older than 7 days
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        const settings = await getSettings(env.DB, env);
        const result = await purgeExpiredData(env.DB, settings.order_retention_days);
        console.log(
          `[Cron 7-Day Purge] Deleted ${result.deletedOrders} expired orders, ${result.deletedItems} sold items, ${result.deletedLogs} old logs.`
        );
      })()
    );
  },
};
