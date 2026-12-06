export interface WaitUntilCtx {
  waitUntil(promise: Promise<unknown>): void;
}

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_JWT_SECRET?: string;
  DATA_ENCRYPTION_KEY?: string;
  BANK_WEBHOOK_SECRET?: string;
  ADMIN_TELEGRAM_ID?: string;
  ORDER_RETENTION_DAYS?: string;
}

export type BotMenuAction =
  | 'home'
  | 'categories'
  | 'wallet'
  | 'dep_bank'
  | 'crypto_bep20'
  | 'crypto_trc20'
  | 'crypto_binance'
  | 'orders'
  | 'giftcode'
  | 'ticket'
  | 'checkin'
  | 'lang'
  | 'contact_admin'
  | 'notify_channel';

export interface BotMenuButton {
  id: string;
  label: string;
  type: 'action' | 'url' | 'reply';
  value: string;
  enabled: boolean;
}

export interface BotReplyMenuButton {
  id: string;
  label: string;
  type: 'action' | 'reply';
  value: string;
}

export interface BotCommandItem {
  command: string;
  description: string;
  type: 'action' | 'reply';
  value: string;
}

export interface BotMenuConfig {
  inlineRows: BotMenuButton[][];
  replyMenuEnabled: boolean;
  replyRows: BotReplyMenuButton[][];
  commands: BotCommandItem[];
}

export interface ShopSettings {
  shop_name: string;
  bot_username: string;
  telegram_bot_token: string;
  telegram_webhook_secret: string;
  admin_telegram_id: string;
  bank_webhook_secret: string;
  bank_bin: string;
  bank_name: string;
  bank_account_no: string;
  bank_account_name: string;
  pay_prefix: string;
  min_deposit: number;
  admin_contact_url: string;
  notify_channel_url: string;
  checkin_enabled: boolean;
  checkin_reward: number;
  crypto_enabled: boolean;
  usdt_bep20_address: string;
  usdt_trc20_address: string;
  binance_pay_id: string;
  usdt_rate: number;
  order_retention_days: number;
  maintenance_mode: boolean;
  btn_wallet: string;
  btn_deposit_vn: string;
  btn_orders: string;
  btn_lang: string;
  btn_contact_admin: string;
  btn_checkin: string;
  btn_channel: string;
  btn_back: string;
  menu_config: BotMenuConfig;
}

export interface UserRow {
  telegram_id: number;
  username: string | null;
  full_name: string | null;
  pay_code: string;
  balance: number;
  total_deposited: number;
  total_spent: number;
  lang: 'vi' | 'en';
  bot_state: string | null;
  last_checkin_day: string | null;
  is_banned: number;
  created_at: number;
}

export interface BotSessionState {
  mode:
    | 'await_custom_qty'
    | 'await_custom_deposit'
    | 'await_coupon_code'
    | 'await_giftcode'
    | 'await_crypto_txid'
    | 'await_ticket_msg'
    | 'await_ticket_reply';
  productId?: number;
  quantity?: number;
  couponCode?: string;
  cryptoNetwork?: 'bep20' | 'trc20';
  orderId?: string;
  ticketId?: number;
}

export interface CategoryRow {
  id: number;
  name: string;
  description: string | null;
  icon_emoji: string;
  sort_order: number;
  is_active: number;
  created_at: number;
}

export interface PriceTier {
  minQty: number;
  unitPrice: number;
}

export interface ProductRow {
  id: number;
  category_id: number | null;
  name: string;
  button_label: string | null;
  icon_emoji: string;
  custom_emoji_id: string | null;
  price: number;
  tier_prices: string | null;
  description: string | null;
  warranty_info: string | null;
  delivery_guide: string | null;
  min_qty: number;
  max_qty: number;
  sort_order: number;
  is_active: number;
  created_at: number;
}

export interface ProductWithStock extends ProductRow {
  stock: number;
  sold_count?: number;
}

export interface CouponRow {
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order_value: number;
  max_discount: number;
  max_uses: number;
  used_count: number;
  expires_at: number | null;
  is_active: number;
  created_at: number;
}

export interface GiftcodeRow {
  code: string;
  reward: number;
  max_uses: number;
  used_count: number;
  expires_at: number | null;
  is_active: number;
  created_at: number;
}

export interface TicketRow {
  id: number;
  telegram_id: number;
  order_id: string | null;
  message: string;
  admin_reply: string | null;
  status: 'open' | 'replied' | 'closed';
  created_at: number;
  replied_at: number | null;
  username?: string | null;
  full_name?: string | null;
  balance?: number;
  last_message?: string | null;
  last_sender?: string | null;
  last_at?: number | null;
  message_count?: number;
}

export interface TicketMessageRow {
  id: number;
  ticket_id: number;
  sender: 'customer' | 'admin' | 'system';
  body: string;
  created_at: number;
}

export interface OrderRow {
  id: string;
  telegram_id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  coupon_code: string | null;
  total_price: number;
  expires_at: number;
  created_at: number;
}

export interface DepositRow {
  id: number;
  bank_tx_id: string;
  telegram_id: number | null;
  pay_code_matched: string | null;
  amount: number;
  gateway: string;
  raw_content: string | null;
  status: 'matched' | 'unmatched' | 'manual_assigned';
  created_at: number;
}

export type PurchaseResult =
  | {
      ok: true;
      orderId: string;
      productName: string;
      warrantyInfo: string | null;
      deliveryGuide: string | null;
      quantity: number;
      unitPrice: number;
      discountAmount: number;
      couponCode: string | null;
      totalPrice: number;
      newBalance: number;
      expiresAt: number;
      items: string[];
    }
  | {
      ok: false;
      code:
        | 'PRODUCT_UNAVAILABLE'
        | 'INVALID_QUANTITY'
        | 'INVALID_COUPON'
        | 'INSUFFICIENT_BALANCE'
        | 'OUT_OF_STOCK'
        | 'USER_BANNED';
      message: string;
    };
