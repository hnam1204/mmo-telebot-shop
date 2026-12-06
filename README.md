# MMO TeleBot Shop — Hệ Thống Bán Hàng MMO Hoàn Chỉnh Trên Cloudflare

Hệ thống Bot Telegram bán tài khoản / API key MMO tự động thời gian thực, siêu nhẹ (`~48 KiB` nén), 100% sản phẩm, kho phôi, giá sỉ, mã giảm giá, phiếu bảo hành và toàn bộ mẫu câu phản hồi khách hàng đều do Admin quản trị trực tiếp trên Web Cloudflare.

## Tính năng thương mại hoàn chỉnh
1. **1 Cloudflare Worker duy nhất (`Hono` + Static Assets + D1 SQLite)**:
   - Đồng bộ tức thì `0ms` giữa Web Admin và Telegram Bot trên cùng một cơ sở dữ liệu D1.
2. **Chốt đơn nguyên tử & Giá sỉ theo bậc (`db.batch` + SQLite Trigger)**:
   - Chống tuyệt đối lỗi 2 khách mua trùng 1 phôi cuối cùng (`trg_orders_atomic_guard` + `CHECK (balance >= 0)`).
   - Hỗ trợ **bậc giá sỉ tự động** (`5:65000, 10:60000`), **Mã giảm giá (`Coupons`)**, **Giftcode cộng ví**, và **Hướng dẫn sử dụng riêng (`delivery_guide`)** cho từng sản phẩm.
   - Kho phôi tự động lọc trùng bằng `SHA-256` và mã hóa `AES-256-GCM` trước khi ghi xuống D1; khách mua lẻ trả thẻ `<code>` 1 chạm copy, mua sỉ $>10$ dòng tự đóng gói trả file `.txt`.
3. **Nạp tiền tự động đa kênh (VietQR Ngân hàng + Auto Blockchain USDT)**:
   - **Ngân hàng Việt Nam**: Sinh ảnh VietQR động điền sẵn số tiền & nội dung mã nạp định danh (`MMO<ID>`). Endpoint `POST /webhook/bank` tương thích sẵn cả **SePay**, **Casso v2**, và **Android Forwarder**, chặn cộng đúp bằng `UNIQUE(bank_tx_id)` + hàng đợi gán tay cho giao dịch quên ghi nội dung.
   - **Auto USDT BEP20 & TRC20**: Khách dán TXID vào Bot -> Worker quét trực tiếp receipt/event trên BSC & TRON Blockchain, kiểm tra đúng hợp đồng USDT, đúng ví nhận, đủ xác nhận và tự quy đổi cộng VNĐ vào ví trong vài giây.
4. **100% Phản hồi khách hàng do Admin quản lý + Fail-Safe Text**:
   - Toàn bộ 21 mẫu câu phản hồi & nhãn nút bấm chỉnh trực tiếp tại tab **💬 Mẫu phản hồi Bot**.
   - Nếu mẫu HTML sai cú pháp hoặc bất kỳ đoạn code/DB nào gặp sự cố, hệ thống tự bắt lỗi và gửi **tin nhắn dạng text thuần** yêu cầu khách liên hệ Admin kèm mã lỗi, đồng thời bắn cảnh báo về Telegram Admin.
5. **Tự xóa đơn hàng sau 7 ngày + Bảo hành 1 chạm & Ticket Hỗ trợ**:
   - Cron Trigger (`0 * * * *`) tự xóa đơn & phôi đã bán quá 7 ngày nhưng giữ lại bảng `daily_stats` (1 dòng/ngày) để Admin theo dõi doanh thu dài hạn.
   - Khách báo lỗi đơn ngay trong Bot -> Admin trả lời trực tiếp từ Web sang Telegram hoặc bấm **🛡 Đổi BH** rút phôi mới gửi thẳng cho khách.

---

## Lệnh chạy Local & Deploy Cloudflare

```powershell
# 1. Cài đặt & kiểm thử tự động End-to-End
npm install
npm run typecheck
npm test

# 2. Chạy thử dưới máy Local (mật khẩu Admin mặc định trong .dev.vars: admin123456)
npm run db:migrate:local
npm run dev

# 3. Triển khai lên Cloudflare Production
npx wrangler login
npx wrangler d1 create mmo-shop-db
# -> Dán database_id vừa nhận được vào file wrangler.toml, sau đó chạy:
npm run db:migrate:remote
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put DATA_ENCRYPTION_KEY
npm run deploy
```

Sau khi deploy: truy cập URL Worker trên trình duyệt -> đăng nhập bằng `ADMIN_PASSWORD` -> vào **⚙️ Cấu hình & Webhook** điền `Telegram Bot Token`, số tài khoản VietQR, link Admin -> bấm **⚡ Kích hoạt Webhook Telegram 1-Click** để vận hành ngay.
