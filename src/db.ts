import { decryptPayload, generateOrderId } from './crypto';
import { parseMenuConfig } from './menu';
import { buildDefaultTemplateMap, type TemplateMap } from './templates';
import type {
  BotSessionState,
  CategoryRow,
  CouponRow,
  Env,
  GiftcodeRow,
  OrderRow,
  PriceTier,
  ProductRow,
  ProductWithStock,
  PurchaseResult,
  ShopSettings,
  UserRow,
} from './types';

export function vnDateString(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 10);
}

export function formatVnd(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(amount));
  return `${sign}${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export function formatTimeVN(unixSec: number): string {
  const d = new Date((unixSec + 7 * 3600) * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mi} ${dd}/${mm}/${yyyy}`;
}

/**
 * Parses wholesale price tiers from either JSON `[{"minQty":5,"unitPrice":65000}]`
 * or shorthand lines/commas `5:65000, 10:60000`.
 */
export function parsePriceTiers(raw: string | null | undefined): PriceTier[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  try {
    if (trimmed.startsWith('[')) {
      const arr = JSON.parse(trimmed) as PriceTier[];
      return arr
        .filter((t) => Number(t.minQty) > 1 && Number(t.unitPrice) >= 0)
        .map((t) => ({ minQty: Math.trunc(Number(t.minQty)), unitPrice: Math.trunc(Number(t.unitPrice)) }))
        .sort((a, b) => a.minQty - b.minQty);
    }
  } catch {
    // fallback to shorthand parser
  }
  const out: PriceTier[] = [];
  for (const token of trimmed.split(/[,\n]+/)) {
    const [qStr, pStr] = token.split(':').map((s) => s.trim());
    const minQty = parseInt(qStr, 10);
    const unitPrice = parseInt(pStr, 10);
    if (minQty > 1 && Number.isFinite(unitPrice) && unitPrice >= 0) {
      out.push({ minQty, unitPrice });
    }
  }
  return out.sort((a, b) => a.minQty - b.minQty);
}

export function resolveEffectiveUnitPrice(basePrice: number, rawTiers: string | null, qty: number): number {
  const tiers = parsePriceTiers(rawTiers);
  let effective = basePrice;
  for (const t of tiers) {
    if (qty >= t.minQty) {
      effective = t.unitPrice;
    }
  }
  return effective;
}

function parseSettingsRows(
  rows: Array<{ key: string; value: string }>,
  env?: Partial<Env>
): ShopSettings {
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(row.key, row.value);
  }
  const retentionRaw = map.get('order_retention_days') || env?.ORDER_RETENTION_DAYS || '7';

  const checkinEnabled = map.get('checkin_enabled') !== '0';
  const cryptoEnabled = map.get('crypto_enabled') !== '0';
  const btnWallet = map.get('btn_wallet') || '👛 Ví của tôi';
  const btnDepositVn = map.get('btn_deposit_vn') || '💰 Nạp tiền Việt Nam';
  const btnOrders = map.get('btn_orders') || '📋 Đơn hàng gần đây';
  const btnLang = map.get('btn_lang') || '🌐 Ngôn ngữ';
  const btnContactAdmin = map.get('btn_contact_admin') || '💬 Liên hệ admin';
  const btnCheckin = map.get('btn_checkin') || '✅ Điểm danh';
  const btnChannel = map.get('btn_channel') || '🔔 Thông báo';
  const btnBack = map.get('btn_back') || '🔙 Quay lại';

  return {
    shop_name: map.get('shop_name') || 'MMO AUTO SHOP',
    bot_username: (map.get('bot_username') || '').replace(/^@/, '').trim(),
    telegram_bot_token: map.get('telegram_bot_token') || env?.TELEGRAM_BOT_TOKEN || '',
    telegram_webhook_secret:
      map.get('telegram_webhook_secret') || env?.TELEGRAM_WEBHOOK_SECRET || '',
    admin_telegram_id: map.get('admin_telegram_id') || env?.ADMIN_TELEGRAM_ID || '',
    bank_webhook_secret: map.get('bank_webhook_secret') || env?.BANK_WEBHOOK_SECRET || '',
    bank_bin: map.get('bank_bin') || '970422',
    bank_name: map.get('bank_name') || 'MBBank',
    bank_account_no: map.get('bank_account_no') || '',
    bank_account_name: map.get('bank_account_name') || '',
    pay_prefix: (map.get('pay_prefix') || 'MMO').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'MMO',
    min_deposit: Math.max(1000, parseInt(map.get('min_deposit') || '10000', 10) || 10000),
    admin_contact_url: map.get('admin_contact_url') || 'https://t.me/telegram',
    notify_channel_url: map.get('notify_channel_url') || 'https://t.me/telegram',
    checkin_enabled: checkinEnabled,
    checkin_reward: Math.max(0, parseInt(map.get('checkin_reward') || '1000', 10) || 0),
    crypto_enabled: cryptoEnabled,
    usdt_bep20_address: map.get('usdt_bep20_address') || '',
    usdt_trc20_address: map.get('usdt_trc20_address') || '',
    binance_pay_id: map.get('binance_pay_id') || '',
    usdt_rate: Math.max(1000, parseInt(map.get('usdt_rate') || '25500', 10) || 25500),
    order_retention_days: Math.max(1, parseInt(retentionRaw, 10) || 7),
    maintenance_mode: map.get('maintenance_mode') === '1',
    btn_wallet: btnWallet,
    btn_deposit_vn: btnDepositVn,
    btn_orders: btnOrders,
    btn_lang: btnLang,
    btn_contact_admin: btnContactAdmin,
    btn_checkin: btnCheckin,
    btn_channel: btnChannel,
    btn_back: btnBack,
    menu_config: parseMenuConfig(map.get('bot_menu_json'), {
      btn_wallet: btnWallet,
      btn_deposit_vn: btnDepositVn,
      btn_orders: btnOrders,
      btn_lang: btnLang,
      btn_contact_admin: btnContactAdmin,
      btn_checkin: btnCheckin,
      btn_channel: btnChannel,
      btn_back: btnBack,
      crypto_enabled: cryptoEnabled,
      checkin_enabled: checkinEnabled,
    }),
  };
}

export async function getSettings(db: D1Database, env?: Partial<Env>): Promise<ShopSettings> {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  return parseSettingsRows(results, env);
}

export async function getRuntimeConfig(
  db: D1Database,
  env?: Partial<Env>
): Promise<{ settings: ShopSettings; templates: TemplateMap }> {
  const [settingsRes, tplRes] = await db.batch([
    db.prepare('SELECT key, value FROM settings'),
    db.prepare('SELECT key, content FROM bot_templates'),
  ]);

  const settings = parseSettingsRows(
    (settingsRes.results || []) as Array<{ key: string; value: string }>,
    env
  );

  const templates = buildDefaultTemplateMap();
  for (const row of (tplRes.results || []) as Array<{ key: string; content: string }>) {
    if (row.content && row.content.trim() !== '') {
      templates[row.key] = row.content;
    }
  }

  return { settings, templates };
}

export async function ensureUser(
  db: D1Database,
  tgUser: { id: number; username?: string; first_name?: string; last_name?: string },
  payPrefix: string
): Promise<UserRow> {
  const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim() || null;
  const username = tgUser.username || null;

  const existing = await db
    .prepare('SELECT * FROM users WHERE telegram_id = ?1')
    .bind(tgUser.id)
    .first<UserRow>();

  if (existing) {
    if (existing.username !== username || existing.full_name !== fullName) {
      await db
        .prepare('UPDATE users SET username = ?1, full_name = ?2 WHERE telegram_id = ?3')
        .bind(username, fullName, tgUser.id)
        .run();
      existing.username = username;
      existing.full_name = fullName;
    }
    return existing;
  }

  const payCode = `${payPrefix}${tgUser.id}`;
  const now = Math.floor(Date.now() / 1000);
  const statDate = vnDateString();

  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO users (telegram_id, username, full_name, pay_code, balance, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5)`
      )
      .bind(tgUser.id, username, fullName, payCode, now),
    db
      .prepare(
        `INSERT INTO daily_stats (stat_date, new_users) VALUES (?1, 1)
         ON CONFLICT(stat_date) DO UPDATE SET new_users = new_users + 1`
      )
      .bind(statDate),
  ]);

  const created = await db
    .prepare('SELECT * FROM users WHERE telegram_id = ?1')
    .bind(tgUser.id)
    .first<UserRow>();

  if (!created) {
    throw new Error('Failed to create user record');
  }
  return created;
}

export async function setBotState(
  db: D1Database,
  telegramId: number,
  state: BotSessionState | null
): Promise<void> {
  await db
    .prepare('UPDATE users SET bot_state = ?1 WHERE telegram_id = ?2')
    .bind(state ? JSON.stringify(state) : null, telegramId)
    .run();
}

export function parseBotState(raw: string | null): BotSessionState | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BotSessionState;
  } catch {
    return null;
  }
}

export async function listActiveCategories(db: D1Database): Promise<CategoryRow[]> {
  const { results } = await db
    .prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
    .all<CategoryRow>();
  return results;
}

export async function listActiveProductsWithStock(
  db: D1Database,
  categoryId?: number | null
): Promise<ProductWithStock[]> {
  const query = categoryId
    ? `SELECT p.*,
        (SELECT COUNT(*) FROM product_items pi WHERE pi.product_id = p.id AND pi.status = 'available') AS stock
       FROM products p
       WHERE p.is_active = 1 AND p.category_id = ?1
       ORDER BY p.sort_order ASC, p.id ASC`
    : `SELECT p.*,
        (SELECT COUNT(*) FROM product_items pi WHERE pi.product_id = p.id AND pi.status = 'available') AS stock
       FROM products p
       WHERE p.is_active = 1
       ORDER BY p.sort_order ASC, p.id ASC`;

  const stmt = categoryId ? db.prepare(query).bind(categoryId) : db.prepare(query);
  const { results } = await stmt.all<ProductWithStock>();
  return results;
}

export async function getProductWithStock(
  db: D1Database,
  productId: number
): Promise<ProductWithStock | null> {
  return db
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM product_items pi WHERE pi.product_id = p.id AND pi.status = 'available') AS stock
       FROM products p
       WHERE p.id = ?1`
    )
    .bind(productId)
    .first<ProductWithStock>();
}

/**
 * Validates a discount coupon against subtotal and returns calculated discount in VND.
 */
export async function evaluateCoupon(
  db: D1Database,
  rawCode: string,
  subtotal: number
): Promise<{ ok: true; coupon: CouponRow; discount: number } | { ok: false; message: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, message: 'Mã giảm giá không hợp lệ.' };

  const coupon = await db
    .prepare('SELECT * FROM coupons WHERE UPPER(code) = ?1')
    .bind(code)
    .first<CouponRow>();

  const now = Math.floor(Date.now() / 1000);
  if (!coupon || !coupon.is_active) {
    return { ok: false, message: 'Mã giảm giá không tồn tại hoặc đã ngừng kích hoạt.' };
  }
  if (coupon.expires_at && coupon.expires_at <= now) {
    return { ok: false, message: 'Mã giảm giá đã hết hạn sử dụng.' };
  }
  if (coupon.used_count >= coupon.max_uses) {
    return { ok: false, message: 'Mã giảm giá đã hết lượt sử dụng.' };
  }
  if (subtotal < coupon.min_order_value) {
    return {
      ok: false,
      message: `Mã này yêu cầu đơn tối thiểu từ ${formatVnd(coupon.min_order_value)}.`,
    };
  }

  let discount =
    coupon.discount_type === 'percent'
      ? Math.floor((subtotal * coupon.discount_value) / 100)
      : coupon.discount_value;

  if (coupon.max_discount > 0 && discount > coupon.max_discount) {
    discount = coupon.max_discount;
  }
  if (discount > subtotal) {
    discount = subtotal;
  }

  return { ok: true, coupon, discount };
}

/**
 * Single-roundtrip ACID Purchase Transaction on Cloudflare D1.
 * Supports wholesale tier pricing AND atomic coupon usage limit enforcement.
 */
export async function purchaseProductAtomic(
  db: D1Database,
  params: {
    telegramId: number;
    productId: number;
    quantity: number;
    retentionDays: number;
    couponCode?: string | null;
    encryptionKey?: string;
  }
): Promise<PurchaseResult> {
  const { telegramId, productId, quantity, retentionDays, couponCode, encryptionKey } = params;

  const product = await db
    .prepare('SELECT * FROM products WHERE id = ?1 AND is_active = 1')
    .bind(productId)
    .first<ProductRow>();

  if (!product) {
    return {
      ok: false,
      code: 'PRODUCT_UNAVAILABLE',
      message: 'Sản phẩm không tồn tại hoặc đã ngừng bán.',
    };
  }

  if (!Number.isInteger(quantity) || quantity < product.min_qty || quantity > product.max_qty) {
    return {
      ok: false,
      code: 'INVALID_QUANTITY',
      message: `Số lượng mua hợp lệ từ ${product.min_qty} đến ${product.max_qty}.`,
    };
  }

  const unitPrice = resolveEffectiveUnitPrice(product.price, product.tier_prices, quantity);
  const subtotal = unitPrice * quantity;

  let discountAmount = 0;
  let normalizedCoupon: string | null = null;

  if (couponCode && couponCode.trim() !== '') {
    const cEval = await evaluateCoupon(db, couponCode, subtotal);
    if (!cEval.ok) {
      return { ok: false, code: 'INVALID_COUPON', message: cEval.message };
    }
    discountAmount = cEval.discount;
    normalizedCoupon = cEval.coupon.code;
  }

  const totalPrice = Math.max(0, subtotal - discountAmount);
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + retentionDays * 86400;
  const orderId = generateOrderId();
  const statDate = vnDateString();

  try {
    const statements: D1PreparedStatement[] = [
      // 1. Deduct balance (CHECK balance >= 0 prevents negative balance)
      db
        .prepare(
          `UPDATE users
           SET balance = balance - ?1,
               total_spent = total_spent + ?1,
               bot_state = NULL
           WHERE telegram_id = ?2 AND is_banned = 0
           RETURNING balance`
        )
        .bind(totalPrice, telegramId),

      // 2. Claim exact N available items
      db
        .prepare(
          `UPDATE product_items
           SET status = 'sold',
               order_id = ?1,
               sold_at = ?2
           WHERE id IN (
             SELECT id FROM product_items
             WHERE product_id = ?3 AND status = 'available'
             ORDER BY id ASC
             LIMIT ?4
           )
           RETURNING id, payload`
        )
        .bind(orderId, now, productId, quantity),

      // 3. Insert order (trg_orders_atomic_guard verifies user not banned & claimed items == quantity)
      db
        .prepare(
          `INSERT INTO orders
           (id, telegram_id, product_id, product_name, quantity, unit_price, discount_amount, coupon_code, total_price, expires_at, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
        )
        .bind(
          orderId,
          telegramId,
          productId,
          product.name,
          quantity,
          unitPrice,
          discountAmount,
          normalizedCoupon,
          totalPrice,
          expiresAt,
          now
        ),

      // 4. Balance audit log
      db
        .prepare(
          `INSERT INTO balance_logs (telegram_id, delta, balance_after, reason, ref_id, created_at)
           SELECT telegram_id, ?1, balance, ?2, ?3, ?4
           FROM users WHERE telegram_id = ?5`
        )
        .bind(-totalPrice, `Mua ${quantity}x ${product.name}`, orderId, now, telegramId),

      // 5. Permanent daily_stats
      db
        .prepare(
          `INSERT INTO daily_stats (stat_date, orders_count, items_sold, revenue_amount)
           VALUES (?1, 1, ?2, ?3)
           ON CONFLICT(stat_date) DO UPDATE SET
             orders_count = orders_count + 1,
             items_sold = items_sold + ?2,
             revenue_amount = revenue_amount + ?3`
        )
        .bind(statDate, quantity, totalPrice),
    ];

    if (normalizedCoupon) {
      // CHECK (used_count <= max_uses) rolls back entire batch if concurrent buyer exhausted last coupon use!
      statements.push(
        db
          .prepare('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?1')
          .bind(normalizedCoupon)
      );
    }

    const batchResults = await db.batch(statements);

    const userUpdateRows = (batchResults[0].results || []) as Array<{ balance: number }>;
    const claimedRows = (batchResults[1].results || []) as Array<{ id: number; payload: string }>;

    const decryptedItems = await Promise.all(
      claimedRows.map((r) => decryptPayload(r.payload, encryptionKey))
    );

    return {
      ok: true,
      orderId,
      productName: product.name,
      warrantyInfo: product.warranty_info,
      deliveryGuide: product.delivery_guide,
      quantity,
      unitPrice,
      discountAmount,
      couponCode: normalizedCoupon,
      totalPrice,
      newBalance: userUpdateRows[0]?.balance ?? 0,
      expiresAt,
      items: decryptedItems,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('used_count')) {
      return {
        ok: false,
        code: 'INVALID_COUPON',
        message: 'Mã giảm giá vừa hết lượt sử dụng.',
      };
    }
    if (msg.includes('CHECK constraint failed') || msg.includes('balance')) {
      return {
        ok: false,
        code: 'INSUFFICIENT_BALANCE',
        message: 'Số dư ví không đủ để thanh toán đơn hàng này.',
      };
    }
    if (msg.includes('ERR_OUT_OF_STOCK')) {
      return {
        ok: false,
        code: 'OUT_OF_STOCK',
        message: 'Kho hàng vừa hết hoặc không đủ số lượng yêu cầu.',
      };
    }
    if (msg.includes('ERR_USER_BANNED')) {
      return {
        ok: false,
        code: 'USER_BANNED',
        message: 'Tài khoản của bạn đã bị khóa giao dịch.',
      };
    }
    throw err;
  }
}

/**
 * Atomic Wallet Giftcode Redemption (1 claim per user + max_uses cap enforced by SQLite constraints).
 */
export async function redeemGiftcodeAtomic(
  db: D1Database,
  telegramId: number,
  rawCode: string
): Promise<
  | { ok: true; code: string; reward: number; newBalance: number }
  | { ok: false; message: string }
> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, message: 'Vui lòng nhập mã Giftcode.' };

  const gc = await db
    .prepare('SELECT * FROM giftcodes WHERE UPPER(code) = ?1')
    .bind(code)
    .first<GiftcodeRow>();

  const now = Math.floor(Date.now() / 1000);
  if (!gc || !gc.is_active) {
    return { ok: false, message: 'Mã Giftcode không tồn tại hoặc đã đóng.' };
  }
  if (gc.expires_at && gc.expires_at <= now) {
    return { ok: false, message: 'Mã Giftcode này đã hết hạn.' };
  }
  if (gc.used_count >= gc.max_uses) {
    return { ok: false, message: 'Mã Giftcode đã hết lượt nhận.' };
  }

  try {
    const batch = await db.batch([
      db
        .prepare('INSERT INTO giftcode_claims (code, telegram_id, claimed_at) VALUES (?1, ?2, ?3)')
        .bind(gc.code, telegramId, now),
      db.prepare('UPDATE giftcodes SET used_count = used_count + 1 WHERE code = ?1').bind(gc.code),
      db
        .prepare('UPDATE users SET balance = balance + ?1 WHERE telegram_id = ?2 RETURNING balance')
        .bind(gc.reward, telegramId),
      db
        .prepare(
          `INSERT INTO balance_logs (telegram_id, delta, balance_after, reason, ref_id, created_at)
           SELECT telegram_id, ?1, balance, ?2, ?3, ?4 FROM users WHERE telegram_id = ?5`
        )
        .bind(gc.reward, `Nhận Giftcode ${gc.code}`, `GC_${gc.code}`, now, telegramId),
    ]);

    const rows = (batch[2].results || []) as Array<{ balance: number }>;
    return {
      ok: true,
      code: gc.code,
      reward: gc.reward,
      newBalance: rows[0]?.balance ?? gc.reward,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE constraint failed')) {
      return { ok: false, message: 'Bạn đã sử dụng mã Giftcode này trước đó rồi!' };
    }
    if (msg.includes('CHECK constraint failed')) {
      return { ok: false, message: 'Mã Giftcode vừa hết lượt nhận!' };
    }
    throw err;
  }
}

/**
 * Credits verified on-chain USDT deposit atomically with anti-replay UNIQUE(bank_tx_id).
 */
export async function creditVerifiedCryptoDeposit(
  db: D1Database,
  params: {
    telegramId: number;
    payCode: string;
    network: 'bep20' | 'trc20';
    txHash: string;
    usdtAmount: number;
    usdtRate: number;
  }
): Promise<
  | { ok: true; vndAmount: number; newBalance: number; refId: string }
  | { ok: false; message: string }
> {
  const refId = `${params.network.toUpperCase()}_${params.txHash.toLowerCase()}`;
  const vndAmount = Math.max(1, Math.round(params.usdtAmount * params.usdtRate));
  const now = Math.floor(Date.now() / 1000);
  const statDate = vnDateString();

  try {
    const batch = await db.batch([
      db
        .prepare(
          `INSERT INTO deposits (bank_tx_id, telegram_id, pay_code_matched, amount, gateway, raw_content, status, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'matched', ?7)`
        )
        .bind(
          refId,
          params.telegramId,
          params.payCode,
          vndAmount,
          `usdt_${params.network}`,
          `${params.usdtAmount} USDT (rate ${params.usdtRate})`,
          now
        ),
      db
        .prepare(
          `UPDATE users
           SET balance = balance + ?1, total_deposited = total_deposited + ?1
           WHERE telegram_id = ?2
           RETURNING balance`
        )
        .bind(vndAmount, params.telegramId),
      db
        .prepare(
          `INSERT INTO balance_logs (telegram_id, delta, balance_after, reason, ref_id, created_at)
           SELECT telegram_id, ?1, balance, ?2, ?3, ?4 FROM users WHERE telegram_id = ?5`
        )
        .bind(
          vndAmount,
          `Nạp Auto ${params.usdtAmount} USDT (${params.network.toUpperCase()})`,
          refId,
          now,
          params.telegramId
        ),
      db
        .prepare(
          `INSERT INTO daily_stats (stat_date, deposit_amount)
           VALUES (?1, ?2)
           ON CONFLICT(stat_date) DO UPDATE SET deposit_amount = deposit_amount + ?2`
        )
        .bind(statDate, vndAmount),
    ]);

    const rows = (batch[1].results || []) as Array<{ balance: number }>;
    return {
      ok: true,
      vndAmount,
      newBalance: rows[0]?.balance ?? vndAmount,
      refId,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE constraint failed')) {
      return { ok: false, message: 'Mã giao dịch TXID này đã được cộng tiền trước đó rồi!' };
    }
    throw err;
  }
}

export async function createSupportTicket(
  db: D1Database,
  telegramId: number,
  message: string,
  orderId?: string | null,
  initialSender: 'customer' | 'admin' = 'customer'
): Promise<number> {
  const now = Math.floor(Date.now() / 1000);
  const trimmed = message.trim();
  const status = initialSender === 'admin' ? 'replied' : 'open';
  const res = await db
    .prepare(
      `INSERT INTO tickets (telegram_id, order_id, message, admin_reply, status, created_at, replied_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
    .bind(
      telegramId,
      orderId || null,
      trimmed,
      initialSender === 'admin' ? trimmed : null,
      status,
      now,
      now
    )
    .run();

  const ticketId = Number(res.meta?.last_row_id ?? 0);
  if (ticketId > 0) {
    await db
      .prepare(
        `INSERT INTO ticket_messages (ticket_id, sender, body, created_at)
         VALUES (?1, ?2, ?3, ?4)`
      )
      .bind(ticketId, initialSender, trimmed, now)
      .run();
  }
  return ticketId;
}

export async function appendTicketMessage(
  db: D1Database,
  ticketId: number,
  sender: 'customer' | 'admin' | 'system',
  body: string
): Promise<{ id: number; ticket_id: number; sender: 'customer' | 'admin' | 'system'; body: string; created_at: number }> {
  const now = Math.floor(Date.now() / 1000);
  const trimmed = body.trim();
  const ins = await db
    .prepare(
      `INSERT INTO ticket_messages (ticket_id, sender, body, created_at)
       VALUES (?1, ?2, ?3, ?4)`
    )
    .bind(ticketId, sender, trimmed, now)
    .run();

  if (sender === 'customer') {
    await db
      .prepare("UPDATE tickets SET status = 'open', replied_at = ?1 WHERE id = ?2")
      .bind(now, ticketId)
      .run();
  } else if (sender === 'admin') {
    await db
      .prepare("UPDATE tickets SET admin_reply = ?1, status = 'replied', replied_at = ?2 WHERE id = ?3")
      .bind(trimmed, now, ticketId)
      .run();
  } else {
    await db.prepare('UPDATE tickets SET replied_at = ?1 WHERE id = ?2').bind(now, ticketId).run();
  }

  return {
    id: Number(ins.meta?.last_row_id ?? 0),
    ticket_id: ticketId,
    sender,
    body: trimmed,
    created_at: now,
  };
}

export async function claimDailyCheckin(
  db: D1Database,
  telegramId: number,
  reward: number
): Promise<{ ok: boolean; newBalance?: number }> {
  const today = vnDateString();
  const now = Math.floor(Date.now() / 1000);

  const res = await db
    .prepare(
      `UPDATE users
       SET balance = balance + ?1,
           last_checkin_day = ?2
       WHERE telegram_id = ?3
         AND is_banned = 0
         AND (last_checkin_day IS NULL OR last_checkin_day != ?2)
       RETURNING balance`
    )
    .bind(reward, today, telegramId)
    .first<{ balance: number }>();

  if (!res) {
    return { ok: false };
  }

  if (reward > 0) {
    await db
      .prepare(
        `INSERT INTO balance_logs (telegram_id, delta, balance_after, reason, ref_id, created_at)
         VALUES (?1, ?2, ?3, 'Thưởng điểm danh hàng ngày', ?4, ?5)`
      )
      .bind(telegramId, reward, res.balance, `CHECKIN-${today}`, now)
      .run();
  }

  return { ok: true, newBalance: res.balance };
}

export async function getUserRecentOrders(
  db: D1Database,
  telegramId: number,
  limit = 10
): Promise<OrderRow[]> {
  const now = Math.floor(Date.now() / 1000);
  const { results } = await db
    .prepare(
      `SELECT * FROM orders
       WHERE telegram_id = ?1 AND expires_at > ?2
       ORDER BY created_at DESC
       LIMIT ?3`
    )
    .bind(telegramId, now, limit)
    .all<OrderRow>();
  return results;
}

export async function getOrderItemsDecrypted(
  db: D1Database,
  orderId: string,
  telegramId?: number,
  encryptionKey?: string
): Promise<{ order: OrderRow; items: string[] } | null> {
  const now = Math.floor(Date.now() / 1000);
  const order = telegramId
    ? await db
        .prepare('SELECT * FROM orders WHERE id = ?1 AND telegram_id = ?2 AND expires_at > ?3')
        .bind(orderId, telegramId, now)
        .first<OrderRow>()
    : await db.prepare('SELECT * FROM orders WHERE id = ?1').bind(orderId).first<OrderRow>();

  if (!order) return null;

  const { results } = await db
    .prepare('SELECT payload, is_warranty FROM product_items WHERE order_id = ?1 ORDER BY id ASC')
    .bind(orderId)
    .all<{ payload: string; is_warranty: number }>();

  const items = await Promise.all(
    results.map(async (r) => {
      const plain = await decryptPayload(r.payload, encryptionKey);
      return r.is_warranty ? `[BH] ${plain}` : plain;
    })
  );

  return { order, items };
}

export async function purgeExpiredData(
  db: D1Database,
  retentionDays = 7
): Promise<{ deletedItems: number; deletedOrders: number; deletedLogs: number }> {
  const now = Math.floor(Date.now() / 1000);
  const cutoffOrders = now - retentionDays * 86400;
  const cutoffLogs = now - 30 * 86400;

  const batch = await db.batch([
    db
      .prepare("DELETE FROM product_items WHERE status = 'sold' AND sold_at <= ?1")
      .bind(cutoffOrders),
    db.prepare('DELETE FROM orders WHERE expires_at <= ?1').bind(now),
    db.prepare('DELETE FROM balance_logs WHERE created_at <= ?1').bind(cutoffLogs),
  ]);

  return {
    deletedItems: batch[0].meta?.changes ?? 0,
    deletedOrders: batch[1].meta?.changes ?? 0,
    deletedLogs: batch[2].meta?.changes ?? 0,
  };
}
