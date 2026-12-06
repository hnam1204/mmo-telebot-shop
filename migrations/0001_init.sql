-- ============================================================================
-- MMO TELEGRAM SHOP BOT - COMPLETE CLOUDFLARE D1 SCHEMA (SQLite)
-- 100% Admin-managed on Cloudflare + Atomic checkout + 7-day order auto-purge
-- Includes: Categories, Products (with tiered wholesale pricing & custom delivery),
-- Stock Items (AES-GCM), Coupons, Giftcodes, Support/Warranty Tickets, Auto Bank & Crypto
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Dynamic System Settings & Secrets (100% managed via Web Admin)
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- 1b. Admin-Customizable Bot Customer Responses (Templates)
CREATE TABLE IF NOT EXISTS bot_templates (
  key        TEXT PRIMARY KEY,
  content    TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- 2. Telegram Users & Wallets
CREATE TABLE IF NOT EXISTS users (
  telegram_id      INTEGER PRIMARY KEY,
  username         TEXT,
  full_name        TEXT,
  pay_code         TEXT UNIQUE NOT NULL,
  balance          INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  total_deposited  INTEGER NOT NULL DEFAULT 0,
  total_spent      INTEGER NOT NULL DEFAULT 0,
  lang             TEXT NOT NULL DEFAULT 'vi',
  bot_state        TEXT,
  last_checkin_day TEXT,
  is_banned        INTEGER NOT NULL DEFAULT 0,
  created_at       INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_users_pay_code ON users(pay_code);
CREATE INDEX IF NOT EXISTS idx_users_created ON users(created_at DESC);

-- 3. Product Categories
CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  description TEXT,
  icon_emoji  TEXT NOT NULL DEFAULT '📋',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

-- 4. MMO Products (Supports custom per-product delivery guide & wholesale tier JSON)
CREATE TABLE IF NOT EXISTS products (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id     INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  name            TEXT NOT NULL,
  button_label    TEXT,
  icon_emoji      TEXT NOT NULL DEFAULT '',
  custom_emoji_id TEXT,
  price           INTEGER NOT NULL CHECK (price >= 0),
  tier_prices     TEXT, -- Optional JSON array: [{"minQty":5,"unitPrice":65000},{"minQty":10,"unitPrice":60000}]
  description     TEXT,
  warranty_info   TEXT,
  delivery_guide  TEXT, -- Admin-uploaded usage instructions / API endpoint sent upon purchase of THIS product
  min_qty         INTEGER NOT NULL DEFAULT 1 CHECK (min_qty >= 1),
  max_qty         INTEGER NOT NULL DEFAULT 50 CHECK (max_qty >= 1),
  sort_order      INTEGER NOT NULL DEFAULT 0,
  is_active       INTEGER NOT NULL DEFAULT 1,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_products_active_sort ON products(is_active, sort_order ASC, id ASC);

-- 5. Stock Items (1 row = 1 credential / API key / account slot)
CREATE TABLE IF NOT EXISTS product_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  payload     TEXT NOT NULL,
  data_hash   TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'available', -- 'available' | 'sold'
  order_id    TEXT,
  is_warranty INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  sold_at     INTEGER
);
CREATE INDEX IF NOT EXISTS idx_items_avail ON product_items(product_id, status, id ASC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_items_dedup ON product_items(product_id, data_hash) WHERE status = 'available';
CREATE INDEX IF NOT EXISTS idx_items_order ON product_items(order_id);
CREATE INDEX IF NOT EXISTS idx_items_purge ON product_items(status, sold_at);

-- 6. Discount Coupons (Promo codes applied at checkout)
CREATE TABLE IF NOT EXISTS coupons (
  code            TEXT PRIMARY KEY,
  discount_type   TEXT NOT NULL DEFAULT 'percent', -- 'percent' | 'fixed'
  discount_value  INTEGER NOT NULL CHECK (discount_value > 0),
  min_order_value INTEGER NOT NULL DEFAULT 0,
  max_discount    INTEGER NOT NULL DEFAULT 0,      -- 0 = unlimited cap
  max_uses        INTEGER NOT NULL DEFAULT 100 CHECK (max_uses >= 1),
  used_count      INTEGER NOT NULL DEFAULT 0 CHECK (used_count <= max_uses),
  expires_at      INTEGER,                         -- NULL = no expiry
  is_active       INTEGER NOT NULL DEFAULT 1,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch())
);

-- 7. Wallet Giftcodes (Marketing drops in Telegram Channel; 1 claim per user)
CREATE TABLE IF NOT EXISTS giftcodes (
  code        TEXT PRIMARY KEY,
  reward      INTEGER NOT NULL CHECK (reward > 0),
  max_uses    INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  used_count  INTEGER NOT NULL DEFAULT 0 CHECK (used_count <= max_uses),
  expires_at  INTEGER,
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS giftcode_claims (
  code        TEXT NOT NULL REFERENCES giftcodes(code) ON DELETE CASCADE,
  telegram_id INTEGER NOT NULL,
  claimed_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (code, telegram_id)
);

-- 8. Customer Orders (Auto-purged after 7 days via Cron Trigger)
CREATE TABLE IF NOT EXISTS orders (
  id              TEXT PRIMARY KEY,
  telegram_id     INTEGER NOT NULL,
  product_id      INTEGER NOT NULL,
  product_name    TEXT NOT NULL,
  quantity        INTEGER NOT NULL CHECK (quantity > 0),
  unit_price      INTEGER NOT NULL CHECK (unit_price >= 0),
  discount_amount INTEGER NOT NULL DEFAULT 0,
  coupon_code     TEXT,
  total_price     INTEGER NOT NULL CHECK (total_price >= 0),
  expires_at      INTEGER NOT NULL,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(telegram_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_expires ON orders(expires_at);

-- Atomic Checkout Trigger: Aborts & rolls back entire D1 batch if user invalid/banned or stock claimed < quantity
CREATE TRIGGER IF NOT EXISTS trg_orders_atomic_guard
BEFORE INSERT ON orders
FOR EACH ROW
BEGIN
  SELECT CASE
    WHEN (SELECT is_banned FROM users WHERE telegram_id = NEW.telegram_id) IS NULL
      THEN RAISE(ABORT, 'ERR_USER_NOT_FOUND')
    WHEN (SELECT is_banned FROM users WHERE telegram_id = NEW.telegram_id) != 0
      THEN RAISE(ABORT, 'ERR_USER_BANNED')
    WHEN (SELECT COUNT(*) FROM product_items WHERE order_id = NEW.id AND status = 'sold') != NEW.quantity
      THEN RAISE(ABORT, 'ERR_OUT_OF_STOCK')
  END;
END;

-- 9. Bank & Crypto Deposits (Idempotent via UNIQUE bank_tx_id; supports unmatched TX queue)
CREATE TABLE IF NOT EXISTS deposits (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  bank_tx_id       TEXT UNIQUE NOT NULL,
  telegram_id      INTEGER,
  pay_code_matched TEXT,
  amount           INTEGER NOT NULL CHECK (amount > 0),
  gateway          TEXT NOT NULL DEFAULT 'bank', -- 'sepay' | 'casso' | 'usdt_bep20' | 'usdt_trc20' | ...
  raw_content      TEXT,
  status           TEXT NOT NULL DEFAULT 'matched', -- 'matched' | 'unmatched' | 'manual_assigned'
  created_at       INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_deposits_status ON deposits(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deposits_user ON deposits(telegram_id, created_at DESC);

-- 10. Customer Support & Warranty Tickets (2-way Live Chat Threads)
CREATE TABLE IF NOT EXISTS tickets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id INTEGER NOT NULL,
  order_id    TEXT,
  message     TEXT NOT NULL,
  admin_reply TEXT,
  status      TEXT NOT NULL DEFAULT 'open', -- 'open' | 'replied' | 'closed'
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  replied_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status, created_at DESC);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id  INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  sender     TEXT NOT NULL, -- 'customer' | 'admin' | 'system'
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ticket_msgs_tid ON ticket_messages(ticket_id, id ASC);

-- 11. Balance Audit Logs (Auto-purged after 30 days)
CREATE TABLE IF NOT EXISTS balance_logs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id   INTEGER NOT NULL,
  delta         INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reason        TEXT NOT NULL,
  ref_id        TEXT,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_balance_logs_user ON balance_logs(telegram_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_balance_logs_created ON balance_logs(created_at);

-- 12. Permanent Lightweight Daily Stats (1 row/day, survives 7-day order purge)
CREATE TABLE IF NOT EXISTS daily_stats (
  stat_date      TEXT PRIMARY KEY, -- YYYY-MM-DD (UTC+7)
  orders_count   INTEGER NOT NULL DEFAULT 0,
  items_sold     INTEGER NOT NULL DEFAULT 0,
  revenue_amount INTEGER NOT NULL DEFAULT 0,
  deposit_amount INTEGER NOT NULL DEFAULT 0,
  new_users      INTEGER NOT NULL DEFAULT 0
);

-- ============================================================================
-- DEFAULT SETTINGS & INITIAL MMO CATALOG SEED
-- ============================================================================

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('shop_name', 'MMO AUTO SHOP'),
  ('telegram_bot_token', ''),
  ('telegram_webhook_secret', 'mmo_tg_secret_auto'),
  ('admin_telegram_id', ''),
  ('bank_webhook_secret', 'mmo_bank_secret_auto'),
  ('bank_bin', '970422'),
  ('bank_name', 'MBBank'),
  ('bank_account_no', '0123456789'),
  ('bank_account_name', 'NGUYEN VAN A'),
  ('pay_prefix', 'MMO'),
  ('min_deposit', '10000'),
  ('admin_contact_url', 'https://t.me/admin'),
  ('notify_channel_url', 'https://t.me/telegram'),
  ('checkin_enabled', '1'),
  ('checkin_reward', '1000'),
  ('crypto_enabled', '1'),
  ('usdt_bep20_address', ''),
  ('usdt_trc20_address', ''),
  ('binance_pay_id', ''),
  ('usdt_rate', '25500'),
  ('order_retention_days', '7'),
  ('maintenance_mode', '0'),
  ('btn_wallet', '👛 Ví của tôi'),
  ('btn_deposit_vn', '💰 Nạp tiền Việt Nam'),
  ('btn_orders', '📋 Đơn hàng gần đây'),
  ('btn_lang', '🌐 Ngôn ngữ'),
  ('btn_contact_admin', '💬 Liên hệ admin'),
  ('btn_checkin', '✅ Điểm danh'),
  ('btn_channel', '🔔 Thông báo'),
  ('btn_back', '🔙 Quay lại');

INSERT OR IGNORE INTO categories (id, name, description, icon_emoji, sort_order, is_active) VALUES
  (1, 'DANH MỤC SẢN PHẨM', 'Hệ thống giao tài khoản & API key tự động 24/7', '📋', 1, 1);

INSERT OR IGNORE INTO products (id, category_id, name, button_label, icon_emoji, price, description, warranty_info, delivery_guide, min_qty, max_qty, sort_order, is_active) VALUES
  (1, 1, 'api sài codex astra,sol 6. 6.1 max vô hạn 1 tháng', 'api sài codex astra,sol 6. 6.1 m...', '🤖', 1100000, 'API key tốc độ cao dùng cho Codex / Astra / Sol 6 - 6.1 Max không giới hạn request trong 30 ngày.', 'Bảo hành full 30 ngày 1 đổi 1 nếu lỗi hệ thống.', 'Dán API Key vào cấu hình Base URL theo hướng dẫn kênh thông báo.', 1, 10, 1, 1),
  (2, 1, 'slot bussiness gpt kbh siêu trâu 30 day', 'slot bussiness gpt kbh siêu trâu...', '🤖', 70000, 'Slot ChatGPT Team/Business dùng riêng workspace ổn định 30 ngày.', 'Hàng KBH (không bảo hành sau khi login thành công).', 'Đăng nhập tại chatgpt.com theo định dạng mail|pass|2fa.', 1, 20, 2, 1),
  (3, 1, 'gpt 1 tháng hàng google pay bh login', 'gpt 1 tháng hàng google pay bh l...', '🟢', 85000, 'Tài khoản ChatGPT Plus 1 tháng thanh toán chính chủ Google Pay.', 'Bảo hành login lần đầu trong 24h.', 'Đăng nhập chatgpt.com, không tự ý đổi gói thanh toán.', 1, 20, 3, 1),
  (4, 1, 'api sài codex astra,sol 6. 6.1 max vô hạn 1 tuần', 'api sài codex astra,sol 6. 6.1 m...', '', 300000, 'API key dùng Codex / Astra / Sol 6 - 6.1 Max không giới hạn request trong 7 ngày.', 'Bảo hành full 7 ngày.', 'Sử dụng trực tiếp API key cho mọi client tương thích OpenAI.', 1, 20, 4, 1),
  (5, 1, 'api sài codex astra,sol 6. 6.1 max vô hạn 1 ngày', 'api sài codex astra,sol 6. 6.1 m...', '', 50000, 'Gói trải nghiệm 24h API Codex / Astra / Sol 6 - 6.1 Max vô hạn.', 'Bảo hành full 24h.', 'Hiệu lực 24h tính từ thời điểm mua.', 1, 50, 5, 1);
