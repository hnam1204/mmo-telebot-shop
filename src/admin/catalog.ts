import { Hono } from 'hono';
import { decryptPayload, encryptPayload, sha256Hex } from '../crypto';
import type { CategoryRow, Env, ProductWithStock } from '../types';

export const catalogRouter = new Hono<{ Bindings: Env }>();

// Categories
catalogRouter.get('/categories', async (c) => {
  const { results } = await c.env.DB
    .prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC')
    .all<CategoryRow>();
  return c.json({ ok: true, categories: results });
});

catalogRouter.post('/categories', async (c) => {
  const b = await c.req.json<Partial<CategoryRow>>();
  const name = String(b.name || '').trim();
  if (!name) return c.json({ ok: false, error: 'Tên danh mục không được trống.' }, 400);

  await c.env.DB
    .prepare(
      'INSERT INTO categories (name, description, icon_emoji, sort_order, is_active) VALUES (?1, ?2, ?3, ?4, ?5)'
    )
    .bind(
      name,
      b.description || null,
      b.icon_emoji || '',
      Number(b.sort_order ?? 0),
      b.is_active === 0 ? 0 : 1
    )
    .run();

  return c.json({ ok: true });
});

catalogRouter.put('/categories/:id', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  const b = await c.req.json<Partial<CategoryRow>>();
  await c.env.DB
    .prepare(
      `UPDATE categories
       SET name = ?1, description = ?2, icon_emoji = ?3, sort_order = ?4, is_active = ?5
       WHERE id = ?6`
    )
    .bind(
      String(b.name || '').trim(),
      b.description || null,
      b.icon_emoji || '',
      Number(b.sort_order ?? 0),
      b.is_active ? 1 : 0,
      id
    )
    .run();
  return c.json({ ok: true });
});

catalogRouter.delete('/categories/:id', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  await c.env.DB.prepare('DELETE FROM categories WHERE id = ?1').bind(id).run();
  return c.json({ ok: true });
});

async function insertStockLines(
  db: D1Database,
  encryptionKey: string | undefined,
  productId: number,
  rawText: string
): Promise<{ totalInput: number; added: number; skippedDuplicates: number; newStock: number }> {
  const rawLines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    const stockRow = await db
      .prepare("SELECT COUNT(*) AS cnt FROM product_items WHERE product_id = ?1 AND status = 'available'")
      .bind(productId)
      .first<{ cnt: number }>();
    return { totalInput: 0, added: 0, skippedDuplicates: 0, newStock: stockRow?.cnt ?? 0 };
  }

  const seenHashes = new Set<string>();
  const preparedItems: Array<{ encrypted: string; hash: string }> = [];

  for (const line of rawLines) {
    const hash = await sha256Hex(line);
    if (seenHashes.has(hash)) continue;
    seenHashes.add(hash);
    const encrypted = await encryptPayload(line, encryptionKey);
    preparedItems.push({ encrypted, hash });
  }

  const now = Math.floor(Date.now() / 1000);
  let added = 0;
  const chunkSize = 75;

  for (let i = 0; i < preparedItems.length; i += chunkSize) {
    const slice = preparedItems.slice(i, i + chunkSize);
    const stmts = slice.map((item) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO product_items (product_id, payload, data_hash, status, created_at)
           VALUES (?1, ?2, ?3, 'available', ?4)`
        )
        .bind(productId, item.encrypted, item.hash, now)
    );
    const batchRes = await db.batch(stmts);
    for (const r of batchRes) {
      added += r.meta?.changes ?? 0;
    }
  }

  const stockRow = await db
    .prepare("SELECT COUNT(*) AS cnt FROM product_items WHERE product_id = ?1 AND status = 'available'")
    .bind(productId)
    .first<{ cnt: number }>();

  return {
    totalInput: rawLines.length,
    added,
    skippedDuplicates: rawLines.length - added,
    newStock: stockRow?.cnt ?? 0,
  };
}

// Products
catalogRouter.get('/products', async (c) => {
  const { results } = await c.env.DB
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM product_items pi WHERE pi.product_id = p.id AND pi.status = 'available') AS stock,
        (SELECT COUNT(*) FROM product_items pi WHERE pi.product_id = p.id AND pi.status = 'sold') AS sold_count
       FROM products p
       ORDER BY p.sort_order ASC, p.id ASC`
    )
    .all<ProductWithStock>();
  return c.json({ ok: true, products: results });
});

catalogRouter.post('/products', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const name = String(b.name || '').trim();
  const price = Math.max(0, Math.trunc(Number(b.price ?? 0)));
  if (!name) return c.json({ ok: false, error: 'Tên sản phẩm không được trống.' }, 400);

  const res = await c.env.DB
    .prepare(
      `INSERT INTO products
       (category_id, name, button_label, icon_emoji, custom_emoji_id, price, tier_prices, description, warranty_info, delivery_guide, min_qty, max_qty, sort_order, is_active)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`
    )
    .bind(
      b.category_id ? Number(b.category_id) : 1,
      name,
      b.button_label ? String(b.button_label).trim() : null,
      String(b.icon_emoji || '').trim(),
      b.custom_emoji_id ? String(b.custom_emoji_id).trim() : null,
      price,
      b.tier_prices ? String(b.tier_prices).trim() : null,
      b.description ? String(b.description).trim() : null,
      b.warranty_info ? String(b.warranty_info).trim() : null,
      b.delivery_guide ? String(b.delivery_guide).trim() : null,
      Math.max(1, Number(b.min_qty || 1)),
      Math.max(1, Number(b.max_qty || 50)),
      Number(b.sort_order || 0),
      b.is_active === 0 || b.is_active === false ? 0 : 1
    )
    .run();

  return c.json({ ok: true, id: res.meta?.last_row_id });
});

catalogRouter.put('/products/:id', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  const b = await c.req.json<Record<string, unknown>>();
  const name = String(b.name || '').trim();
  const price = Math.max(0, Math.trunc(Number(b.price ?? 0)));
  if (!name) return c.json({ ok: false, error: 'Tên sản phẩm không được trống.' }, 400);

  await c.env.DB
    .prepare(
      `UPDATE products
       SET category_id = ?1,
           name = ?2,
           button_label = ?3,
           icon_emoji = ?4,
           custom_emoji_id = ?5,
           price = ?6,
           tier_prices = ?7,
           description = ?8,
           warranty_info = ?9,
           delivery_guide = ?10,
           min_qty = ?11,
           max_qty = ?12,
           sort_order = ?13,
           is_active = ?14
       WHERE id = ?15`
    )
    .bind(
      b.category_id ? Number(b.category_id) : 1,
      name,
      b.button_label ? String(b.button_label).trim() : null,
      String(b.icon_emoji || '').trim(),
      b.custom_emoji_id ? String(b.custom_emoji_id).trim() : null,
      price,
      b.tier_prices ? String(b.tier_prices).trim() : null,
      b.description ? String(b.description).trim() : null,
      b.warranty_info ? String(b.warranty_info).trim() : null,
      b.delivery_guide ? String(b.delivery_guide).trim() : null,
      Math.max(1, Number(b.min_qty || 1)),
      Math.max(1, Number(b.max_qty || 50)),
      Number(b.sort_order || 0),
      b.is_active === 0 || b.is_active === false ? 0 : 1,
      id
    )
    .run();

  return c.json({ ok: true });
});

catalogRouter.delete('/products/:id', async (c) => {
  const id = parseInt(c.req.param('id'), 10);
  await c.env.DB.prepare('DELETE FROM products WHERE id = ?1').bind(id).run();
  return c.json({ ok: true });
});

// Stock Manager
catalogRouter.post('/products/:id/stock', async (c) => {
  const productId = parseInt(c.req.param('id'), 10);
  const body = await c.req.json<{ lines?: string }>();
  const rawText = String(body.lines || '').trim();

  if (!rawText) {
    return c.json({ ok: false, error: 'Danh sách kho hàng trống.' }, 400);
  }

  const result = await insertStockLines(c.env.DB, c.env.DATA_ENCRYPTION_KEY, productId, rawText);
  return c.json({ ok: true, ...result });
});

catalogRouter.get('/products/:id/stock', async (c) => {
  const productId = parseInt(c.req.param('id'), 10);
  const exportMode = c.req.query('export');

  const { results } = await c.env.DB
    .prepare(
      `SELECT id, payload, created_at
       FROM product_items
       WHERE product_id = ?1 AND status = 'available'
       ORDER BY id ASC
       LIMIT 1000`
    )
    .bind(productId)
    .all<{ id: number; payload: string; created_at: number }>();

  const decrypted = await Promise.all(
    results.map(async (r) => ({
      id: r.id,
      payload: await decryptPayload(r.payload, c.env.DATA_ENCRYPTION_KEY),
      created_at: r.created_at,
    }))
  );

  if (exportMode === 'txt') {
    const content = decrypted.map((d) => d.payload).join('\n');
    return new Response(content, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="kho_hang_${productId}.txt"`,
      },
    });
  }

  return c.json({ ok: true, items: decrypted });
});

catalogRouter.delete('/products/:id/stock', async (c) => {
  const productId = parseInt(c.req.param('id'), 10);
  const res = await c.env.DB
    .prepare("DELETE FROM product_items WHERE product_id = ?1 AND status = 'available'")
    .bind(productId)
    .run();
  return c.json({ ok: true, deleted: res.meta?.changes ?? 0 });
});

catalogRouter.delete('/stock/:itemId', async (c) => {
  const itemId = parseInt(c.req.param('itemId'), 10);
  await c.env.DB
    .prepare("DELETE FROM product_items WHERE id = ?1 AND status = 'available'")
    .bind(itemId)
    .run();
  return c.json({ ok: true });
});
