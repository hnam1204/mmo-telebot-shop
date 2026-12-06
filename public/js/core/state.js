export const state = {
  tab: 'dashboard',
  token: localStorage.getItem('mmo_admin_jwt') || '',
  products: [],
  categories: [],
  templates: [],
  selectedTemplateKey: 'tpl_catalog',
  realtimeTimer: null,
};

export const TAB_TITLES = {
  dashboard: 'Tổng quan trực tiếp',
  products: 'Sản phẩm & Kho hàng',
  promos: 'Khuyến mãi & Quà tặng',
  menu: 'Menu Bot Telegram',
  templates: 'Nội dung trả lời Bot',
  orders: 'Đơn hàng (7 ngày)',
  tickets: 'Hỗ trợ & Bảo hành',
  deposits: 'Nạp tiền tự động',
  users: 'Khách hàng',
  settings: 'Cài đặt hệ thống',
};

export const VN_BANKS = [
  { bin: '970422', name: 'MBBank' },
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970448', name: 'OCB' },
  { bin: '546034', name: 'Cake by VPBank' },
  { bin: '963388', name: 'Timo' },
];

export const STATUS_LABELS = {
  open: { label: 'Chờ xử lý', cls: 'badge-err' },
  replied: { label: 'Đã trả lời', cls: 'badge-ok' },
  closed: { label: 'Đã đóng', cls: 'badge-warn' },
  matched: { label: 'Cộng tự động', cls: 'badge-ok' },
  unmatched: { label: 'Chờ gán khách', cls: 'badge-warn' },
  manual_assigned: { label: 'Admin đã duyệt', cls: 'badge-ok' },
};

export const GATEWAY_LABELS = {
  sepay: 'SePay',
  casso: 'Casso',
  admin_test: 'Kiểm thử',
  custom_bank: 'Ngân hàng',
  bank: 'Ngân hàng',
  usdt_bep20: 'USDT BEP20',
  usdt_trc20: 'USDT TRC20',
};
