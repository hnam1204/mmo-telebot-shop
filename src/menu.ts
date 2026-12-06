import type {
  BotCommandItem,
  BotMenuAction,
  BotMenuButton,
  BotMenuConfig,
  BotReplyMenuButton,
  ShopSettings,
} from './types';

export interface MenuActionMeta {
  id: BotMenuAction;
  label: string;
  description: string;
}

export const MENU_ACTIONS: MenuActionMeta[] = [
  { id: 'home', label: 'Mở danh mục sản phẩm', description: 'Hiển thị toàn bộ sản phẩm đang bán' },
  { id: 'categories', label: 'Chọn chuyên mục sản phẩm', description: 'Mở danh sách các danh mục' },
  { id: 'wallet', label: 'Ví của tôi', description: 'Xem số dư, mã nạp tiền & tổng chi tiêu' },
  { id: 'dep_bank', label: 'Nạp tiền Ngân hàng (VietQR)', description: 'Hiện mã QR chuyển khoản tự động' },
  { id: 'crypto_bep20', label: 'Nạp USDT (BEP20)', description: 'Hiện địa chỉ ví BSC & xác thực TXID' },
  { id: 'crypto_trc20', label: 'Nạp USDT (TRC20)', description: 'Hiện địa chỉ ví TRON & xác thực TXID' },
  { id: 'crypto_binance', label: 'Nạp Binance Pay', description: 'Hiện thông tin Binance Pay ID' },
  { id: 'orders', label: 'Đơn hàng gần đây (7 ngày)', description: 'Xem lịch sử đơn và tải lại tài khoản' },
  { id: 'giftcode', label: 'Nhập mã quà tặng (Giftcode)', description: 'Nhập mã nhận thưởng cộng ví ngay' },
  { id: 'ticket', label: 'Gửi phiếu Hỗ trợ / Bảo hành', description: 'Gửi yêu cầu trực tiếp về trang Admin' },
  { id: 'checkin', label: 'Điểm danh nhận thưởng', description: 'Điểm danh mỗi ngày nhận tiền vào ví' },
  { id: 'lang', label: 'Đổi ngôn ngữ Việt / Anh', description: 'Chuyển đổi giao diện Tiếng Việt / English' },
  { id: 'contact_admin', label: 'Liên hệ Admin (Mở link)', description: 'Tự lấy link Admin trong Cài đặt' },
  { id: 'notify_channel', label: 'Kênh Thông báo (Mở link)', description: 'Tự lấy link Kênh trong Cài đặt' },
];

const VALID_ACTIONS = new Set<string>(MENU_ACTIONS.map((a) => a.id));

export function buildDefaultMenuConfig(
  legacy?: Partial<
    Pick<
      ShopSettings,
      | 'btn_wallet'
      | 'btn_deposit_vn'
      | 'btn_orders'
      | 'btn_lang'
      | 'btn_contact_admin'
      | 'btn_checkin'
      | 'btn_channel'
      | 'btn_back'
      | 'crypto_enabled'
      | 'checkin_enabled'
    >
  >
): BotMenuConfig {
  return {
    inlineRows: [
      [
        {
          id: 'btn_wallet',
          label: legacy?.btn_wallet || '👛 Ví của tôi',
          type: 'action',
          value: 'wallet',
          enabled: true,
        },
        {
          id: 'btn_dep_bank',
          label: legacy?.btn_deposit_vn || '💰 Nạp tiền Việt Nam',
          type: 'action',
          value: 'dep_bank',
          enabled: true,
        },
      ],
      [
        {
          id: 'btn_bep20',
          label: '🟢 Nạp USDT BEP20',
          type: 'action',
          value: 'crypto_bep20',
          enabled: legacy?.crypto_enabled !== false,
        },
        {
          id: 'btn_trc20',
          label: '🟢 Nạp USDT TRC20',
          type: 'action',
          value: 'crypto_trc20',
          enabled: legacy?.crypto_enabled !== false,
        },
        {
          id: 'btn_binance',
          label: '🟡 Binance Pay',
          type: 'action',
          value: 'crypto_binance',
          enabled: legacy?.crypto_enabled !== false,
        },
      ],
      [
        {
          id: 'btn_orders',
          label: legacy?.btn_orders || '📋 Đơn hàng gần đây',
          type: 'action',
          value: 'orders',
          enabled: true,
        },
        {
          id: 'btn_lang',
          label: legacy?.btn_lang || '🌐 Ngôn ngữ',
          type: 'action',
          value: 'lang',
          enabled: true,
        },
      ],
      [
        {
          id: 'btn_admin',
          label: legacy?.btn_contact_admin || '💬 Liên hệ admin',
          type: 'action',
          value: 'contact_admin',
          enabled: true,
        },
        {
          id: 'btn_checkin',
          label: legacy?.btn_checkin || '✅ Điểm danh',
          type: 'action',
          value: 'checkin',
          enabled: legacy?.checkin_enabled !== false,
        },
        {
          id: 'btn_channel',
          label: legacy?.btn_channel || '🔔 Thông báo',
          type: 'action',
          value: 'notify_channel',
          enabled: true,
        },
      ],
      [
        {
          id: 'btn_cats',
          label: legacy?.btn_back || '🔙 Quay lại',
          type: 'action',
          value: 'categories',
          enabled: true,
        },
      ],
    ],
    replyMenuEnabled: true,
    replyRows: [
      [
        { id: 'r_shop', label: '🛒 Mua hàng', type: 'action', value: 'home' },
        { id: 'r_wallet', label: '👛 Ví của tôi', type: 'action', value: 'wallet' },
      ],
      [
        { id: 'r_dep', label: '💰 Nạp tiền', type: 'action', value: 'dep_bank' },
        { id: 'r_orders', label: '📋 Đơn hàng', type: 'action', value: 'orders' },
      ],
      [
        { id: 'r_gift', label: '🎁 Giftcode', type: 'action', value: 'giftcode' },
        { id: 'r_support', label: '🛠 Hỗ trợ', type: 'action', value: 'ticket' },
      ],
    ],
    commands: [
      { command: 'start', description: 'Mở cửa hàng & danh mục sản phẩm', type: 'action', value: 'home' },
      { command: 'menu', description: 'Hiển thị Menu chính', type: 'action', value: 'home' },
      { command: 'wallet', description: 'Xem số dư ví & mã nạp tiền', type: 'action', value: 'wallet' },
      { command: 'nap', description: 'Nạp tiền tự động qua VietQR', type: 'action', value: 'dep_bank' },
      { command: 'donhang', description: 'Xem đơn hàng gần đây (7 ngày)', type: 'action', value: 'orders' },
      { command: 'giftcode', description: 'Nhập mã quà tặng nhận tiền', type: 'action', value: 'giftcode' },
      { command: 'hotro', description: 'Gửi yêu cầu hỗ trợ / bảo hành', type: 'action', value: 'ticket' },
    ],
  };
}

function sanitizeId(raw: unknown, fallback: string): string {
  const s = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 24);
  return s || fallback;
}

function sanitizeInlineButton(raw: unknown, idx: string): BotMenuButton | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const label = String(obj.label || '').trim().slice(0, 64);
  if (!label) return null;

  const rawType = String(obj.type || 'action');
  const type: BotMenuButton['type'] =
    rawType === 'url' || rawType === 'reply' ? rawType : 'action';

  let value = String(obj.value || '').trim();
  if (type === 'action') {
    if (!VALID_ACTIONS.has(value)) value = 'home';
  } else if (type === 'url') {
    value = value.slice(0, 500);
  } else {
    value = value.slice(0, 3000);
  }

  return {
    id: sanitizeId(obj.id, `btn_${idx}`),
    label,
    type,
    value,
    enabled: obj.enabled !== false,
  };
}

function sanitizeReplyButton(raw: unknown, idx: string): BotReplyMenuButton | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const label = String(obj.label || '').trim().slice(0, 48);
  if (!label) return null;
  const type: BotReplyMenuButton['type'] = obj.type === 'reply' ? 'reply' : 'action';
  let value = String(obj.value ?? obj.action ?? 'home').trim();
  if (type === 'action' && !VALID_ACTIONS.has(value)) {
    value = 'home';
  }
  return {
    id: sanitizeId(obj.id, `r_${idx}`),
    label,
    type,
    value: value.slice(0, 3000),
  };
}

function sanitizeCommand(raw: unknown): BotCommandItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const command = String(obj.command || '')
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 32);
  const description = String(obj.description || '').trim().slice(0, 200);
  if (!command || !description) return null;

  const type: BotCommandItem['type'] = obj.type === 'reply' ? 'reply' : 'action';
  let value = String(obj.value || '').trim();
  if (type === 'action' && !VALID_ACTIONS.has(value)) {
    value = 'home';
  }
  return { command, description, type, value: value.slice(0, 3000) };
}

export function sanitizeMenuConfig(
  input: unknown,
  fallbackLegacy?: Parameters<typeof buildDefaultMenuConfig>[0]
): BotMenuConfig {
  const defaults = buildDefaultMenuConfig(fallbackLegacy);
  if (!input || typeof input !== 'object') return defaults;
  const obj = input as Record<string, unknown>;

  let inlineRows = defaults.inlineRows;
  if (Array.isArray(obj.inlineRows)) {
    const parsedRows: BotMenuButton[][] = [];
    obj.inlineRows.slice(0, 12).forEach((row, rIdx) => {
      if (!Array.isArray(row)) return;
      const btns = row
        .slice(0, 4)
        .map((b, cIdx) => sanitizeInlineButton(b, `${rIdx}_${cIdx}`))
        .filter((b): b is BotMenuButton => b !== null);
      if (btns.length > 0) parsedRows.push(btns);
    });
    inlineRows = parsedRows;
  }

  let replyRows = defaults.replyRows;
  if (Array.isArray(obj.replyRows)) {
    const parsedReply: BotReplyMenuButton[][] = [];
    obj.replyRows.slice(0, 6).forEach((row, rIdx) => {
      if (!Array.isArray(row)) return;
      const btns = row
        .slice(0, 4)
        .map((b, cIdx) => sanitizeReplyButton(b, `${rIdx}_${cIdx}`))
        .filter((b): b is BotReplyMenuButton => b !== null);
      if (btns.length > 0) parsedReply.push(btns);
    });
    replyRows = parsedReply;
  }

  let commands = defaults.commands;
  if (Array.isArray(obj.commands)) {
    const seen = new Set<string>();
    const parsedCmds: BotCommandItem[] = [];
    for (const item of obj.commands.slice(0, 25)) {
      const cmd = sanitizeCommand(item);
      if (cmd && !seen.has(cmd.command)) {
        seen.add(cmd.command);
        parsedCmds.push(cmd);
      }
    }
    if (parsedCmds.length > 0) commands = parsedCmds;
  }

  return {
    inlineRows,
    replyMenuEnabled: typeof obj.replyMenuEnabled === 'boolean' ? obj.replyMenuEnabled : defaults.replyMenuEnabled,
    replyRows,
    commands,
  };
}

export function parseMenuConfig(
  rawJson: string | undefined,
  fallbackLegacy?: Parameters<typeof buildDefaultMenuConfig>[0]
): BotMenuConfig {
  if (!rawJson || !rawJson.trim()) {
    return buildDefaultMenuConfig(fallbackLegacy);
  }
  try {
    return sanitizeMenuConfig(JSON.parse(rawJson), fallbackLegacy);
  } catch {
    return buildDefaultMenuConfig(fallbackLegacy);
  }
}

export function findCustomMenuButton(menu: BotMenuConfig, btnId: string): BotMenuButton | null {
  for (const row of menu.inlineRows) {
    for (const btn of row) {
      if (btn.id === btnId && btn.enabled) return btn;
    }
  }
  return null;
}

export function findReplyMenuMatch(menu: BotMenuConfig, text: string): BotReplyMenuButton | null {
  if (!menu.replyMenuEnabled) return null;
  const trimmed = text.trim();
  for (const row of menu.replyRows) {
    for (const btn of row) {
      if (btn.label.trim() === trimmed) return btn;
    }
  }
  return null;
}
