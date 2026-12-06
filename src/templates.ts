export interface TemplateVariableMeta {
  key: string; // internal variable key e.g. 'product_name'
  label: string; // human Vietnamese label e.g. 'Tên sản phẩm'
  token: string; // inserted friendly token e.g. '{{Tên sản phẩm}}'
  sample: string; // realistic sample for Live Telegram Preview
}

export interface TemplateMeta {
  key: string;
  group: 'shop' | 'wallet' | 'support' | 'system';
  title: string;
  description: string;
  variables: TemplateVariableMeta[];
  defaultContent: string;
}

const VARS: Record<string, TemplateVariableMeta> = {
  category_title: {
    key: 'category_title',
    label: 'Tên danh mục',
    token: '{{Tên danh mục}}',
    sample: 'DANH MỤC SẢN PHẨM',
  },
  product_list: {
    key: 'product_list',
    label: 'Danh sách sản phẩm',
    token: '{{Danh sách sản phẩm}}',
    sample:
      '• api sài codex astra,sol 6. 6.1 max vô hạn 1 tháng — 1.100.000đ (còn 5)\n• slot bussiness gpt kbh siêu trâu 30 day — 70.000đ (còn 12)',
  },
  shop_name: {
    key: 'shop_name',
    label: 'Tên shop',
    token: '{{Tên shop}}',
    sample: 'MMO AUTO SHOP',
  },
  product_name: {
    key: 'product_name',
    label: 'Tên sản phẩm',
    token: '{{Tên sản phẩm}}',
    sample: 'slot bussiness gpt kbh siêu trâu 30 day',
  },
  price: {
    key: 'price',
    label: 'Giá bán lẻ',
    token: '{{Giá bán lẻ}}',
    sample: '70.000đ',
  },
  tier_info: {
    key: 'tier_info',
    label: 'Bảng giá sỉ',
    token: '{{Bảng giá sỉ}}',
    sample: '\nGiá sỉ: từ 5 sp = 65.000đ | từ 10 sp = 60.000đ',
  },
  stock: {
    key: 'stock',
    label: 'Số lượng tồn kho',
    token: '{{Số lượng tồn kho}}',
    sample: '12',
  },
  description: {
    key: 'description',
    label: 'Mô tả sản phẩm',
    token: '{{Mô tả sản phẩm}}',
    sample: 'Slot ChatGPT Business riêng tư, sử dụng ổn định 30 ngày.',
  },
  warranty: {
    key: 'warranty',
    label: 'Chính sách bảo hành',
    token: '{{Chính sách bảo hành}}',
    sample: 'Bảo hành đăng nhập 24h, lỗi 1 đổi 1',
  },
  delivery_guide: {
    key: 'delivery_guide',
    label: 'Hướng dẫn sử dụng',
    token: '{{Hướng dẫn sử dụng}}',
    sample: 'Đăng nhập tại chatgpt.com theo định dạng email|mật khẩu|2FA.',
  },
  balance: {
    key: 'balance',
    label: 'Số dư ví',
    token: '{{Số dư ví}}',
    sample: '250.000đ',
  },
  new_balance: {
    key: 'new_balance',
    label: 'Số dư mới',
    token: '{{Số dư mới}}',
    sample: '180.000đ',
  },
  quantity: {
    key: 'quantity',
    label: 'Số lượng mua',
    token: '{{Số lượng mua}}',
    sample: '1',
  },
  unit_price: {
    key: 'unit_price',
    label: 'Đơn giá',
    token: '{{Đơn giá}}',
    sample: '70.000đ',
  },
  discount_line: {
    key: 'discount_line',
    label: 'Thông tin giảm giá',
    token: '{{Thông tin giảm giá}}',
    sample: '\nMã giảm giá (SALE10): -7.000đ',
  },
  total_price: {
    key: 'total_price',
    label: 'Tổng thanh toán',
    token: '{{Tổng thanh toán}}',
    sample: '63.000đ',
  },
  balance_status: {
    key: 'balance_status',
    label: 'Trạng thái số dư',
    token: '{{Trạng thái số dư}}',
    sample: 'Số dư sau khi mua: 187.000đ',
  },
  order_id: {
    key: 'order_id',
    label: 'Mã đơn hàng',
    token: '{{Mã đơn hàng}}',
    sample: 'ORD-8F3K92A',
  },
  retention_days: {
    key: 'retention_days',
    label: 'Số ngày lưu đơn',
    token: '{{Số ngày lưu đơn}}',
    sample: '7',
  },
  expires_at: {
    key: 'expires_at',
    label: 'Thời điểm tự xóa',
    token: '{{Thời điểm tự xóa}}',
    sample: '14:30 13/12/2026',
  },
  items: {
    key: 'items',
    label: 'Danh sách tài khoản / Key',
    token: '{{Danh sách tài khoản / Key}}',
    sample: '1. user01@domain.com|Pass#2026|2FASECRET',
  },
  item: {
    key: 'item',
    label: 'Tài khoản / Key bảo hành',
    token: '{{Tài khoản / Key bảo hành}}',
    sample: 'user_new@domain.com|PassNew#2026|2FANEW',
  },
  admin_url: {
    key: 'admin_url',
    label: 'Link liên hệ Admin',
    token: '{{Link liên hệ Admin}}',
    sample: 'https://t.me/admin',
  },
  error_reason: {
    key: 'error_reason',
    label: 'Lý do lỗi',
    token: '{{Lý do lỗi}}',
    sample: 'Số dư ví không đủ để thanh toán đơn hàng này.',
  },
  error_code: {
    key: 'error_code',
    label: 'Mã sự cố',
    token: '{{Mã sự cố}}',
    sample: 'ERR-A92K1',
  },
  user_id: {
    key: 'user_id',
    label: 'ID Telegram khách',
    token: '{{ID Telegram khách}}',
    sample: '6182930412',
  },
  full_name: {
    key: 'full_name',
    label: 'Tên khách hàng',
    token: '{{Tên khách hàng}}',
    sample: 'Nguyễn Hải Nam',
  },
  pay_code: {
    key: 'pay_code',
    label: 'Mã nạp định danh',
    token: '{{Mã nạp định danh}}',
    sample: 'MMO6182930412',
  },
  total_deposited: {
    key: 'total_deposited',
    label: 'Tổng đã nạp',
    token: '{{Tổng đã nạp}}',
    sample: '1.500.000đ',
  },
  total_spent: {
    key: 'total_spent',
    label: 'Tổng đã chi tiêu',
    token: '{{Tổng đã chi tiêu}}',
    sample: '1.250.000đ',
  },
  bank_name: {
    key: 'bank_name',
    label: 'Tên ngân hàng',
    token: '{{Tên ngân hàng}}',
    sample: 'MBBank',
  },
  bank_account_no: {
    key: 'bank_account_no',
    label: 'Số tài khoản',
    token: '{{Số tài khoản}}',
    sample: '0123456789',
  },
  bank_account_name: {
    key: 'bank_account_name',
    label: 'Tên chủ tài khoản',
    token: '{{Tên chủ tài khoản}}',
    sample: 'NGUYEN VAN A',
  },
  amount_label: {
    key: 'amount_label',
    label: 'Số tiền cần chuyển',
    token: '{{Số tiền cần chuyển}}',
    sample: '100.000đ',
  },
  amount: {
    key: 'amount',
    label: 'Số tiền đã nhận',
    token: '{{Số tiền đã nhận}}',
    sample: '100.000đ',
  },
  tx_id: {
    key: 'tx_id',
    label: 'Mã giao dịch',
    token: '{{Mã giao dịch}}',
    sample: 'SEPAY_928311',
  },
  network_name: {
    key: 'network_name',
    label: 'Mạng lưới Crypto',
    token: '{{Mạng lưới Crypto}}',
    sample: 'USDT (BEP20 - BSC)',
  },
  wallet_address: {
    key: 'wallet_address',
    label: 'Địa chỉ ví nhận',
    token: '{{Địa chỉ ví nhận}}',
    sample: '0x71C...9A21',
  },
  usdt_rate: {
    key: 'usdt_rate',
    label: 'Tỷ giá USDT',
    token: '{{Tỷ giá USDT}}',
    sample: '25.500đ',
  },
  code: {
    key: 'code',
    label: 'Mã Giftcode',
    token: '{{Mã Giftcode}}',
    sample: 'EVENT2026',
  },
  reward: {
    key: 'reward',
    label: 'Số tiền thưởng',
    token: '{{Số tiền thưởng}}',
    sample: '10.000đ',
  },
  ticket_id: {
    key: 'ticket_id',
    label: 'Mã phiếu hỗ trợ',
    token: '{{Mã phiếu hỗ trợ}}',
    sample: '18',
  },
  order_line: {
    key: 'order_line',
    label: 'Dòng mã đơn hàng',
    token: '{{Dòng mã đơn hàng}}',
    sample: '\nĐơn hàng: ORD-8F3K92A',
  },
  reply: {
    key: 'reply',
    label: 'Nội dung trả lời',
    token: '{{Nội dung trả lời}}',
    sample: 'Shop đã kiểm tra và cấp tài khoản mới cho bạn rồi nhé.',
  },
};

function pick(...keys: string[]): TemplateVariableMeta[] {
  return keys.map((k) => VARS[k]).filter(Boolean);
}

export const DEFAULT_TEMPLATES: TemplateMeta[] = [
  {
    key: 'tpl_catalog',
    group: 'shop',
    title: 'Màn hình Danh mục sản phẩm chính',
    description: 'Hiển thị khi khách bắt đầu nhắn /start hoặc bấm quay về trang chủ.',
    variables: pick('category_title', 'product_list', 'shop_name'),
    defaultContent: [
      '**{{Tên danh mục}}**',
      '────────────────────',
      'Vui lòng chọn sản phẩm bên dưới:',
      '',
      '**SẢN PHẨM**',
      '{{Danh sách sản phẩm}}',
    ].join('\n'),
  },
  {
    key: 'tpl_product_detail',
    group: 'shop',
    title: 'Chi tiết sản phẩm & chọn số lượng',
    description: 'Hiển thị khi khách bấm chọn một mặt hàng còn tồn kho.',
    variables: pick('product_name', 'price', 'tier_info', 'stock', 'description', 'warranty', 'balance'),
    defaultContent: [
      '**{{Tên sản phẩm}}**',
      '────────────────────',
      'Giá bán lẻ: **{{Giá bán lẻ}}** / 1 sản phẩm{{Bảng giá sỉ}}',
      'Tồn kho hiện tại: **còn {{Số lượng tồn kho}}**',
      'Mô tả: {{Mô tả sản phẩm}}',
      'Bảo hành: {{Chính sách bảo hành}}',
      '────────────────────',
      'Số dư ví của bạn: **{{Số dư ví}}**',
      'Chọn số lượng muốn mua bên dưới:',
    ].join('\n'),
  },
  {
    key: 'tpl_confirm_buy',
    group: 'shop',
    title: 'Xác nhận thanh toán đơn hàng',
    description: 'Hiển thị sau khi khách chọn số lượng (và áp mã giảm giá nếu có).',
    variables: pick('product_name', 'quantity', 'unit_price', 'discount_line', 'total_price', 'balance', 'balance_status'),
    defaultContent: [
      '**XÁC NHẬN THANH TOÁN**',
      '────────────────────',
      'Sản phẩm: **{{Tên sản phẩm}}**',
      'Số lượng: **{{Số lượng mua}}** (Đơn giá: {{Đơn giá}}){{Thông tin giảm giá}}',
      'Tổng thanh toán: **{{Tổng thanh toán}}**',
      '────────────────────',
      'Số dư ví: **{{Số dư ví}}**',
      '{{Trạng thái số dư}}',
    ].join('\n'),
  },
  {
    key: 'tpl_order_receipt',
    group: 'shop',
    title: 'Biên lai thanh toán thành công',
    description: 'Cập nhật ngay trên màn hình sau khi trừ tiền và xuất kho xong.',
    variables: pick('order_id', 'product_name', 'quantity', 'total_price', 'new_balance', 'retention_days', 'expires_at'),
    defaultContent: [
      '**THANH TOÁN ĐƠN HÀNG THÀNH CÔNG**',
      '────────────────────',
      'Mã đơn: `{{Mã đơn hàng}}`',
      'Sản phẩm: **{{Tên sản phẩm}}**',
      'Số lượng: **{{Số lượng mua}}**',
      'Tổng thanh toán: **{{Tổng thanh toán}}**',
      'Số dư còn lại: **{{Số dư mới}}**',
      'Lưu trữ đơn: **{{Số ngày lưu đơn}} ngày** (tự xóa lúc {{Thời điểm tự xóa}})',
      '',
      'Thông tin tài khoản / API key đã được gửi ở tin nhắn bên dưới.',
    ].join('\n'),
  },
  {
    key: 'tpl_order_delivery',
    group: 'shop',
    title: 'Tin nhắn giao hàng (Tài khoản / Key)',
    description: 'Tin nhắn chứa trực tiếp key / tài khoản và hướng dẫn sử dụng gửi cho khách.',
    variables: pick('order_id', 'product_name', 'quantity', 'warranty', 'delivery_guide', 'items', 'retention_days'),
    defaultContent: [
      '**GIAO HÀNG ĐƠN #{{Mã đơn hàng}}**',
      'Sản phẩm: **{{Tên sản phẩm}}** (x{{Số lượng mua}})',
      'Bảo hành: {{Chính sách bảo hành}}',
      'Hướng dẫn: {{Hướng dẫn sử dụng}}',
      '────────────────────',
      '{{Danh sách tài khoản / Key}}',
      '────────────────────',
      'Lưu ý: Đơn hàng tự động xóa khỏi hệ thống sau {{Số ngày lưu đơn}} ngày. Vui lòng lưu lại ngay.',
    ].join('\n'),
  },
  {
    key: 'tpl_out_of_stock',
    group: 'shop',
    title: 'Thông báo sản phẩm tạm hết hàng',
    description: 'Hiển thị khi khách bấm vào mặt hàng có số lượng tồn bằng 0.',
    variables: pick('product_name', 'admin_url'),
    defaultContent:
      'Sản phẩm "{{Tên sản phẩm}}" hiện tạm hết hàng (còn 0). Vui lòng theo dõi kênh thông báo hoặc liên hệ Admin.',
  },
  {
    key: 'tpl_order_failed',
    group: 'shop',
    title: 'Thông báo không thể thanh toán',
    description: 'Hiển thị khi khách thiếu số dư hoặc kho vừa hết hàng.',
    variables: pick('error_reason', 'balance', 'admin_url'),
    defaultContent: [
      '**KHÔNG THỂ HOÀN TẤT ĐƠN HÀNG**',
      '────────────────────',
      '{{Lý do lỗi}}',
      '',
      'Số dư hiện tại: **{{Số dư ví}}**',
    ].join('\n'),
  },
  {
    key: 'tpl_wallet',
    group: 'wallet',
    title: 'Màn hình Ví của tôi',
    description: 'Hiển thị số dư ví, mã nạp định danh và tổng chi tiêu của khách.',
    variables: pick('user_id', 'full_name', 'pay_code', 'balance', 'total_deposited', 'total_spent'),
    defaultContent: [
      '**THÔNG TIN VÍ CỦA TÔI**',
      '────────────────────',
      'ID Telegram: `{{ID Telegram khách}}`',
      'Khách hàng: **{{Tên khách hàng}}**',
      'Mã nạp tiền: `{{Mã nạp định danh}}`',
      '────────────────────',
      'Số dư khả dụng: **{{Số dư ví}}**',
      'Tổng đã nạp: **{{Tổng đã nạp}}**',
      'Tổng đã chi tiêu: **{{Tổng đã chi tiêu}}**',
    ].join('\n'),
  },
  {
    key: 'tpl_deposit_qr',
    group: 'wallet',
    title: 'Hướng dẫn nạp tiền ngân hàng (VietQR)',
    description: 'Nội dung hướng dẫn hiển thị ngay bên dưới hình ảnh mã QR chuyển khoản.',
    variables: pick('bank_name', 'bank_account_no', 'bank_account_name', 'amount_label', 'pay_code'),
    defaultContent: [
      '**NẠP TIỀN NGÂN HÀNG TỰ ĐỘNG (VIETQR)**',
      '────────────────────',
      'Ngân hàng: **{{Tên ngân hàng}}**',
      'Số tài khoản: `{{Số tài khoản}}`',
      'Chủ tài khoản: **{{Tên chủ tài khoản}}**',
      'Số tiền: **{{Số tiền cần chuyển}}**',
      'Nội dung CK (bắt buộc): `{{Mã nạp định danh}}`',
      '────────────────────',
      'Quét mã QR bên trên bằng App Ngân hàng. Tiền sẽ tự động cộng vào ví sau 1–5 giây.',
    ].join('\n'),
  },
  {
    key: 'tpl_deposit_success',
    group: 'wallet',
    title: 'Báo nạp tiền tự động thành công',
    description: 'Tin nhắn gửi realtime ngay khi hệ thống nhận tiền từ ngân hàng hoặc USDT.',
    variables: pick('amount', 'new_balance', 'tx_id'),
    defaultContent: [
      '**NẠP TIỀN THÀNH CÔNG**',
      '────────────────────',
      'Số tiền nhận: **+{{Số tiền đã nhận}}**',
      'Số dư mới: **{{Số dư mới}}**',
      'Mã giao dịch: `{{Mã giao dịch}}`',
    ].join('\n'),
  },
  {
    key: 'tpl_crypto_info',
    group: 'wallet',
    title: 'Hướng dẫn nạp USDT / Binance Pay',
    description: 'Hiển thị khi khách chọn nạp qua USDT BEP20, TRC20 hoặc Binance Pay.',
    variables: pick('network_name', 'wallet_address', 'usdt_rate', 'pay_code', 'admin_url'),
    defaultContent: [
      '**NẠP CRYPTO TỰ ĐỘNG — {{Mạng lưới Crypto}}**',
      '────────────────────',
      'Địa chỉ nhận: `{{Địa chỉ ví nhận}}`',
      'Tỷ giá quy đổi: **1 USDT = {{Tỷ giá USDT}}**',
      'Ghi chú: `{{Mã nạp định danh}}`',
      '────────────────────',
      'Sau khi chuyển USDT xong, bấm nút nhập TXID bên dưới để hệ thống kiểm tra tự động và cộng tiền ngay.',
    ].join('\n'),
  },
  {
    key: 'tpl_giftcode_ok',
    group: 'wallet',
    title: 'Thông báo nhận Giftcode thành công',
    description: 'Phản hồi khi khách nhập đúng mã thưởng ví.',
    variables: pick('code', 'reward', 'new_balance'),
    defaultContent: [
      '**NHẬN GIFTCODE THÀNH CÔNG**',
      'Mã thưởng: `{{Mã Giftcode}}`',
      'Số tiền cộng: **+{{Số tiền thưởng}}**',
      'Số dư mới: **{{Số dư mới}}**',
    ].join('\n'),
  },
  {
    key: 'tpl_checkin_ok',
    group: 'wallet',
    title: 'Thông báo Điểm danh thành công',
    description: 'Thông báo khi khách nhận thưởng điểm danh hàng ngày.',
    variables: pick('reward', 'new_balance'),
    defaultContent:
      'Điểm danh thành công! Đã cộng +{{Số tiền thưởng}} vào ví (Số dư mới: {{Số dư mới}}).',
  },
  {
    key: 'tpl_checkin_done',
    group: 'wallet',
    title: 'Thông báo đã Điểm danh hôm nay',
    description: 'Hiển thị khi khách bấm điểm danh lần thứ 2 trong cùng ngày.',
    variables: [],
    defaultContent: 'Hôm nay bạn đã điểm danh rồi. Vui lòng quay lại vào ngày mai.',
  },
  {
    key: 'tpl_orders_empty',
    group: 'support',
    title: 'Khi khách chưa có đơn hàng gần đây',
    description: 'Hiển thị ở mục Đơn hàng gần đây nếu chưa có đơn trong 7 ngày.',
    variables: pick('retention_days'),
    defaultContent: [
      '**ĐƠN HÀNG GẦN ĐÂY ({{Số ngày lưu đơn}} NGÀY)**',
      '────────────────────',
      'Bạn chưa có đơn hàng nào trong {{Số ngày lưu đơn}} ngày qua (đơn cũ hơn đã tự động xóa).',
    ].join('\n'),
  },
  {
    key: 'tpl_warranty_delivery',
    group: 'support',
    title: 'Tin nhắn đổi bảo hành cho khách',
    description: 'Tự động gửi sang Telegram khách khi Admin bấm Đổi bảo hành 1 chạm.',
    variables: pick('order_id', 'product_name', 'item'),
    defaultContent: [
      '**ĐỔI BẢO HÀNH ĐƠN HÀNG #{{Mã đơn hàng}}**',
      'Sản phẩm: **{{Tên sản phẩm}}**',
      '────────────────────',
      '`{{Tài khoản / Key bảo hành}}`',
      '────────────────────',
      'Admin đã cấp sản phẩm thay thế mới cho đơn hàng của bạn.',
    ].join('\n'),
  },
  {
    key: 'tpl_ticket_received',
    group: 'support',
    title: 'Xác nhận đã nhận phiếu hỗ trợ / bảo hành',
    description: 'Gửi khi khách báo lỗi đơn hàng hoặc gửi yêu cầu hỗ trợ.',
    variables: pick('ticket_id', 'admin_url'),
    defaultContent:
      'Đã tiếp nhận yêu cầu hỗ trợ #{{Mã phiếu hỗ trợ}}. Admin sẽ phản hồi trực tiếp qua Bot sớm nhất (hoặc nhắn nhanh tại {{Link liên hệ Admin}}).',
  },
  {
    key: 'tpl_ticket_reply',
    group: 'support',
    title: 'Phản hồi của Admin gửi tới khách',
    description: 'Gửi khi Admin trả lời yêu cầu hỗ trợ từ Web Dashboard.',
    variables: pick('ticket_id', 'order_line', 'reply'),
    defaultContent: [
      '**PHẢN HỒI HỖ TRỢ TỪ ADMIN (#{{Mã phiếu hỗ trợ}})**{{Dòng mã đơn hàng}}',
      '────────────────────',
      '{{Nội dung trả lời}}',
    ].join('\n'),
  },
  {
    key: 'tpl_maintenance',
    group: 'system',
    title: 'Thông báo hệ thống đang bảo trì',
    description: 'Phản hồi dạng text khi Admin bật công tắc Bảo trì Bot.',
    variables: pick('admin_url'),
    defaultContent:
      'Hệ thống đang tạm bảo trì nâng cấp trong ít phút. Nếu cần hỗ trợ gấp vui lòng liên hệ Admin: {{Link liên hệ Admin}}',
  },
  {
    key: 'tpl_user_banned',
    group: 'system',
    title: 'Thông báo tài khoản bị tạm khóa',
    description: 'Gửi cho người dùng nằm trong danh sách khóa giao dịch.',
    variables: pick('admin_url'),
    defaultContent:
      'Tài khoản của bạn đang tạm khóa quyền giao dịch. Vui lòng liên hệ Admin: {{Link liên hệ Admin}}',
  },
  {
    key: 'tpl_system_error',
    group: 'system',
    title: 'Phản hồi Text khi hệ thống gặp sự cố (Fail-safe)',
    description:
      'Luôn gửi dạng chữ thuần cho khách khi phát sinh lỗi hệ thống, hướng dẫn khách liên hệ Admin ngay.',
    variables: pick('admin_url', 'error_code'),
    defaultContent:
      'Hệ thống đang bận hoặc gặp sự cố khi xử lý yêu cầu (Mã: {{Mã sự cố}}). Bạn vui lòng liên hệ trực tiếp Admin để được hỗ trợ ngay: {{Link liên hệ Admin}}',
  },
];

export type TemplateMap = Record<string, string>;

// Build reverse map from Vietnamese friendly token label -> internal variable key
const LABEL_TO_KEY = new Map<string, string>();
for (const meta of Object.values(VARS)) {
  LABEL_TO_KEY.set(meta.label.toLowerCase(), meta.key);
}

export function buildDefaultTemplateMap(): TemplateMap {
  const map: TemplateMap = {};
  for (const t of DEFAULT_TEMPLATES) {
    map[t.key] = t.defaultContent;
  }
  return map;
}

/**
 * Converts clean Admin-authored natural text (with **bold**, `copy box`, and {{Vietnamese}} placeholders)
 * safely into Telegram HTML. Also stays 100% backward-compatible with legacy {english} / HTML templates.
 */
function convertNaturalMarkdownToTelegramHtml(input: string): string {
  // If Admin already pasted legacy raw Telegram HTML tags (e.g. <b>, <code>), keep them as-is
  if (/<\/?(b|i|code|pre|a|u|s)\b/i.test(input)) {
    return input;
  }

  // Convert `copy text` -> <code>copy text</code> and **bold text** -> <b>bold text</b>
  return input
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
}

export function renderTemplate(
  templates: TemplateMap,
  key: string,
  vars: Record<string, string | number> = {}
): string {
  const raw = templates[key] ?? buildDefaultTemplateMap()[key] ?? '';

  // Convert Admin's natural formatting (**bold**, `copy box`) BEFORE injecting runtime values
  // so passwords/keys containing * or ` are never altered, and HTML inside vars never blocks formatting.
  let out = convertNaturalMarkdownToTelegramHtml(raw);

  // 1. Replace friendly Vietnamese tokens: {{Tên sản phẩm}}
  out = out.replace(/\{\{([^}]+)\}\}/g, (full, rawLabel: string) => {
    const mappedKey = LABEL_TO_KEY.get(rawLabel.trim().toLowerCase());
    if (mappedKey && Object.prototype.hasOwnProperty.call(vars, mappedKey)) {
      return String(vars[mappedKey]);
    }
    return full;
  });

  // 2. Also replace legacy technical tokens: {product_name}
  out = out.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, varName: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, varName)) {
      return String(vars[varName]);
    }
    return full;
  });

  return out;
}
