import { formatVnd } from '../db';
import { renderTemplate, type TemplateMap } from '../templates';
import type { BotMenuButton, CategoryRow, ProductWithStock, ShopSettings } from '../types';
import {
  escapeHtml,
  type InlineKeyboardButton,
  type InlineKeyboardMarkup,
  type ReplyKeyboardMarkup,
} from './api';

function truncateLabel(text: string, maxChars = 28): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars).trimEnd()}...`;
}

const EN_ACTION_LABELS: Record<string, string> = {
  home: '📋 All Products',
  categories: '🔙 Categories / Refresh',
  wallet: '👛 My Wallet',
  dep_bank: '💰 VietQR Bank',
  crypto_bep20: '🟢 USDT BEP20',
  crypto_trc20: '🟢 USDT TRC20',
  crypto_binance: '🟡 Binance Pay',
  orders: '📋 Recent Orders',
  giftcode: '🎁 Giftcode',
  ticket: '🛠 Support',
  checkin: '✅ Check-in',
  lang: '🌐 Tiếng Việt',
  contact_admin: '💬 Contact Admin',
  notify_channel: '🔔 Channel',
};

function isSafeTelegramUrl(url: string): boolean {
  return /^(https?:\/\/|tg:\/\/)/i.test(url.trim());
}

function buildInlineButtonFromConfig(
  btn: BotMenuButton,
  settings: ShopSettings,
  isEn: boolean
): InlineKeyboardButton | null {
  if (!btn.enabled) return null;

  if (btn.type === 'url') {
    const url = btn.value.trim();
    if (!isSafeTelegramUrl(url)) return null;
    return { text: btn.label, url };
  }

  if (btn.type === 'reply') {
    return { text: btn.label, callback_data: `cm:${btn.id}` };
  }

  // Built-in action
  const action = btn.value;
  const label = isEn && EN_ACTION_LABELS[action] ? EN_ACTION_LABELS[action] : btn.label;

  switch (action) {
    case 'home':
      return { text: label, callback_data: 'm:home' };
    case 'categories':
      return { text: label, callback_data: 'm:back_cats' };
    case 'wallet':
      return { text: label, callback_data: 'm:wallet' };
    case 'dep_bank':
      return { text: label, callback_data: 'm:dep_bank' };
    case 'crypto_bep20':
      return settings.crypto_enabled ? { text: label, callback_data: 'm:crypto:bep20' } : null;
    case 'crypto_trc20':
      return settings.crypto_enabled ? { text: label, callback_data: 'm:crypto:trc20' } : null;
    case 'crypto_binance':
      return settings.crypto_enabled ? { text: label, callback_data: 'm:crypto:binance' } : null;
    case 'orders':
      return { text: label, callback_data: 'm:orders' };
    case 'giftcode':
      return { text: label, callback_data: 'm:giftcode' };
    case 'ticket':
      return { text: label, callback_data: 'm:ticket' };
    case 'checkin':
      return settings.checkin_enabled ? { text: label, callback_data: 'a:checkin' } : null;
    case 'lang':
      return { text: label, callback_data: 'm:lang' };
    case 'contact_admin':
      return isSafeTelegramUrl(settings.admin_contact_url)
        ? { text: label, url: settings.admin_contact_url }
        : null;
    case 'notify_channel':
      return isSafeTelegramUrl(settings.notify_channel_url)
        ? { text: label, url: settings.notify_channel_url }
        : null;
    default:
      return { text: label, callback_data: 'm:home' };
  }
}

export function buildReplyMenuMarkup(settings: ShopSettings): ReplyKeyboardMarkup | null {
  const menu = settings.menu_config;
  if (!menu?.replyMenuEnabled || !menu.replyRows || menu.replyRows.length === 0) {
    return null;
  }
  const keyboard = menu.replyRows
    .map((row) => row.filter((b) => b.label.trim() !== '').map((b) => ({ text: b.label.trim() })))
    .filter((row) => row.length > 0);

  if (keyboard.length === 0) return null;
  return {
    keyboard,
    resize_keyboard: true,
    is_persistent: true,
  };
}

export function renderCatalogMessage(
  products: ProductWithStock[],
  settings: ShopSettings,
  templates: TemplateMap,
  lang: 'vi' | 'en',
  categoryName?: string
): { text: string; replyMarkup: InlineKeyboardMarkup } {
  const isEn = lang === 'en';
  const categoryTitle = categoryName
    ? escapeHtml(categoryName.toUpperCase())
    : isEn
      ? 'PRODUCT CATALOG'
      : 'DANH MỤC SẢN PHẨM';

  const productListLines: string[] = [];
  if (products.length === 0) {
    productListLines.push(
      isEn ? '• <i>No active products right now.</i>' : '• <i>Hiện chưa có sản phẩm nào đang mở bán.</i>'
    );
  } else {
    for (const p of products) {
      const stockLabel = isEn ? `left ${p.stock}` : `còn ${p.stock}`;
      productListLines.push(`• ${escapeHtml(p.name)} — <i>${formatVnd(p.price)}</i> (${stockLabel})`);
    }
  }

  const text = renderTemplate(templates, 'tpl_catalog', {
    category_title: categoryTitle,
    product_list: productListLines.join('\n'),
    shop_name: escapeHtml(settings.shop_name),
  });

  const rows: InlineKeyboardButton[][] = [];

  for (const p of products) {
    const shortName = p.button_label?.trim() || truncateLabel(p.name, 28);
    const stockLabel = isEn ? `left ${p.stock}` : `còn ${p.stock}`;
    const prefix = p.icon_emoji && !p.custom_emoji_id ? `${p.icon_emoji} ` : '';
    const btn: InlineKeyboardButton = {
      text: `${prefix}${shortName} — ${formatVnd(p.price)} (${stockLabel})`,
      callback_data: `p:${p.id}`,
    };
    if (p.custom_emoji_id && p.custom_emoji_id.trim() !== '') {
      btn.icon_custom_emoji_id = p.custom_emoji_id.trim();
    }
    rows.push([btn]);
  }

  // Dynamic Admin-Configured Menu Rows
  for (const cfgRow of settings.menu_config.inlineRows) {
    const builtRow: InlineKeyboardButton[] = [];
    for (const cfgBtn of cfgRow) {
      const built = buildInlineButtonFromConfig(cfgBtn, settings, isEn);
      if (built) builtRow.push(built);
    }
    if (builtRow.length > 0) {
      rows.push(builtRow);
    }
  }

  return {
    text,
    replyMarkup: { inline_keyboard: rows },
  };
}

export function renderCategoryList(
  categories: CategoryRow[],
  settings: ShopSettings,
  lang: 'vi' | 'en'
): { text: string; replyMarkup: InlineKeyboardMarkup } {
  const isEn = lang === 'en';
  const lines = [
    `📂 <b>${escapeHtml(settings.shop_name)}</b>`,
    '────────────────────',
    isEn ? '👇 Select a product category:' : '👇 Vui lòng chọn chuyên mục sản phẩm:',
  ];

  const rows: InlineKeyboardButton[][] = categories.map((c) => [
    {
      text: `${c.icon_emoji || '📂'} ${c.name}`,
      callback_data: `cat:${c.id}`,
    },
  ]);

  rows.push([
    { text: isEn ? '📋 All Products' : '📋 Xem tất cả sản phẩm', callback_data: 'm:home' },
  ]);
  rows.push([
    { text: isEn ? '👛 My Wallet' : settings.btn_wallet, callback_data: 'm:wallet' },
    { text: isEn ? '💰 VietQR Bank' : settings.btn_deposit_vn, callback_data: 'm:dep_bank' },
  ]);

  return {
    text: lines.join('\n'),
    replyMarkup: { inline_keyboard: rows },
  };
}
