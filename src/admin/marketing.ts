import { Hono } from 'hono';
import { DEFAULT_TEMPLATES } from '../templates';
import type { CouponRow, Env, GiftcodeRow } from '../types';

export const marketingRouter = new Hono<{ Bindings: Env }>();

// Coupons
marketingRouter.get('/coupons', async (c) => {
  const { results } = await c.env.DB
    .prepare('SELECT * FROM coupons ORDER BY created_at DESC')
    .all<CouponRow>();
  return c.json({ ok: true, coupons: results });
});

marketingRouter.post('/coupons', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const code = String(b.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  if (!code) return c.json({ ok: false, error: 'Mã giảm giá không hợp lệ.' }, 400);

  const discountType = b.discount_type === 'fixed' ? 'fixed' : 'percent';
  const discountValue = Math.max(1, Math.trunc(Number(b.discount_value || 10)));
  if (discountType === 'percent' && discountValue > 100) {
    return c.json({ ok: false, error: 'Phần trăm giảm tối đa 100%.' }, 400);
  }

  const now = Math.floor(Date.now() / 1000);
  const validDays = Number(b.valid_days || 0);
  const expiresAt = validDays > 0 ? now + validDays * 86400 : null;

  await c.env.DB
    .prepare(
      `INSERT OR REPLACE INTO coupons
       (code, discount_type, discount_value, min_order_value, max_discount, max_uses, used_count, expires_at, is_active, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, 1, ?8)`
    )
    .bind(
      code,
      discountType,
      discountValue,
      Math.max(0, Number(b.min_order_value || 0)),
      Math.max(0, Number(b.max_discount || 0)),
      Math.max(1, Number(b.max_uses || 100)),
      expiresAt,
      now
    )
    .run();

  return c.json({ ok: true });
});

marketingRouter.delete('/coupons/:code', async (c) => {
  const code = c.req.param('code');
  await c.env.DB.prepare('DELETE FROM coupons WHERE code = ?1').bind(code).run();
  return c.json({ ok: true });
});

// Giftcodes
marketingRouter.get('/giftcodes', async (c) => {
  const { results } = await c.env.DB
    .prepare('SELECT * FROM giftcodes ORDER BY created_at DESC')
    .all<GiftcodeRow>();
  return c.json({ ok: true, giftcodes: results });
});

marketingRouter.post('/giftcodes', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const code = String(b.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  const reward = Math.max(100, Math.trunc(Number(b.reward || 0)));
  if (!code) return c.json({ ok: false, error: 'Mã quà tặng không hợp lệ.' }, 400);

  const now = Math.floor(Date.now() / 1000);
  const validDays = Number(b.valid_days || 0);
  const expiresAt = validDays > 0 ? now + validDays * 86400 : null;

  await c.env.DB
    .prepare(
      `INSERT OR REPLACE INTO giftcodes (code, reward, max_uses, used_count, expires_at, is_active, created_at)
       VALUES (?1, ?2, ?3, 0, ?4, 1, ?5)`
    )
    .bind(code, reward, Math.max(1, Number(b.max_uses || 10)), expiresAt, now)
    .run();

  return c.json({ ok: true });
});

marketingRouter.delete('/giftcodes/:code', async (c) => {
  const code = c.req.param('code');
  await c.env.DB.prepare('DELETE FROM giftcodes WHERE code = ?1').bind(code).run();
  return c.json({ ok: true });
});

// Bot Customer Response Templates
marketingRouter.get('/templates', async (c) => {
  const { results } = await c.env.DB
    .prepare('SELECT key, content, updated_at FROM bot_templates')
    .all<{ key: string; content: string; updated_at: number }>();

  const customMap = new Map<string, { content: string; updated_at: number }>();
  for (const r of results) customMap.set(r.key, r);

  const list = DEFAULT_TEMPLATES.map((meta) => {
    const custom = customMap.get(meta.key);
    return {
      ...meta,
      content: custom?.content ?? meta.defaultContent,
      isCustomized: Boolean(custom),
      updatedAt: custom?.updated_at ?? null,
    };
  });

  return c.json({ ok: true, templates: list });
});

marketingRouter.put('/templates/:key', async (c) => {
  const key = c.req.param('key');
  const validMeta = DEFAULT_TEMPLATES.find((t) => t.key === key);
  if (!validMeta) {
    return c.json({ ok: false, error: 'Mẫu tin nhắn không hợp lệ.' }, 400);
  }

  const body = await c.req.json<{ content?: string }>();
  const content = String(body.content || '').trim();
  if (!content) {
    return c.json({ ok: false, error: 'Nội dung phản hồi không được để trống.' }, 400);
  }

  const now = Math.floor(Date.now() / 1000);
  await c.env.DB
    .prepare(
      `INSERT INTO bot_templates (key, content, updated_at)
       VALUES (?1, ?2, ?3)
       ON CONFLICT(key) DO UPDATE SET content = ?2, updated_at = ?3`
    )
    .bind(key, content, now)
    .run();

  return c.json({ ok: true });
});

marketingRouter.post('/templates/:key/reset', async (c) => {
  const key = c.req.param('key');
  await c.env.DB.prepare('DELETE FROM bot_templates WHERE key = ?1').bind(key).run();
  return c.json({ ok: true });
});
