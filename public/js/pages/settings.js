import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { VN_BANKS } from '../core/state.js';
import { confirmDialog, toast } from '../core/ui.js';
import { esc } from '../core/utils.js';

export async function renderSettings(main) {
  const data = await api('/settings');
  const s = data.settings;
  const w = data.webhooks;

  const shopTitleEl = document.getElementById('sidebar-shop-name');
  if (shopTitleEl) shopTitleEl.textContent = s.shop_name;

  const bankOptions = VN_BANKS.map(
    (b) =>
      `<option value="${b.bin}" data-name="${b.name}" ${s.bank_bin === b.bin ? 'selected' : ''}>${b.name}</option>`
  ).join('');

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('settings')} Cài đặt Bot Telegram, Ngân hàng &amp; Hệ thống</h2>
    </div>

    <div class="grid-2">
      <div class="panel stagger-item">
        <div class="panel-title"><span class="panel-title-left">${icon('telegram')} Kết nối Bot Telegram</span></div>
        <div class="field">
          <label>Đường dẫn nhận tin nhắn Bot tự động</label>
          <div style="display:flex;gap:8px">
            <input type="text" id="input-tg-url" value="${esc(w.telegramUrl)}" readonly />
            <button class="btn btn-secondary btn-sm" id="btn-copy-tg-url" type="button">${icon('copy')} Sao chép</button>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="btn-set-tg-webhook" type="button">${icon('plug')} Kết nối Bot tự động</button>
          <button class="btn btn-secondary" id="btn-check-tg-webhook" type="button">${icon('activity')} Kiểm tra kết nối</button>
        </div>
        <div id="tg-webhook-status"></div>
      </div>

      <div class="panel stagger-item">
        <div class="panel-title"><span class="panel-title-left">${icon('bank')} Kết nối quét tiền Ngân hàng tự động</span></div>
        <div class="field">
          <label>Đường dẫn nhận biến động số dư (dán vào SePay hoặc Casso)</label>
          <div style="display:flex;gap:8px">
            <input type="text" id="input-bank-url" value="${esc(w.bankUrl)}" readonly />
            <button class="btn btn-secondary btn-sm" id="btn-copy-bank-url" type="button">${icon('copy')} Sao chép</button>
          </div>
        </div>
        <p style="font-size:14.5px;color:var(--text-secondary)">
          Hệ thống hỗ trợ tự động nhận biến động số dư từ SePay, Casso và ứng dụng chuyển tiếp thông báo ngân hàng, cộng tiền cho khách trong 1–3 giây.
        </p>
      </div>
    </div>

    <form id="settings-form" class="panel stagger-item">
      <div class="panel-title"><span class="panel-title-left">${icon('settings')} Thông tin cửa hàng, Bot và tài khoản nhận tiền</span></div>

      <div class="form-grid">
        <div class="field"><label>Tên cửa hàng hiển thị trên Bot</label><input type="text" name="shop_name" value="${esc(s.shop_name)}" /></div>
        <div class="field"><label>Mã Token Bot Telegram (từ BotFather)</label><input type="password" name="telegram_bot_token" value="${esc(s.telegram_bot_token)}" placeholder="Dán mã Token Bot vào đây..." /></div>
        <div class="field"><label>Mã khóa bảo mật Bot</label><input type="text" name="telegram_webhook_secret" value="${esc(s.telegram_webhook_secret)}" /></div>
        <div class="field"><label>ID Telegram của Admin (nhận báo đơn mới &amp; lỗi)</label><input type="text" name="admin_telegram_id" value="${esc(s.admin_telegram_id)}" placeholder="Ví dụ: 6182930412" /></div>
      </div>

      <div class="form-grid">
        <div class="field">
          <label>Ngân hàng nhận chuyển khoản VietQR</label>
          <select id="bank-select" name="bank_bin">${bankOptions}</select>
          <input type="hidden" id="bank-name-hidden" name="bank_name" value="${esc(s.bank_name)}" />
        </div>
        <div class="field"><label>Số tài khoản ngân hàng</label><input type="text" name="bank_account_no" value="${esc(s.bank_account_no)}" /></div>
        <div class="field"><label>Tên chủ tài khoản (viết không dấu)</label><input type="text" name="bank_account_name" value="${esc(s.bank_account_name)}" /></div>
        <div class="field"><label>Mã khóa bảo mật Ngân hàng (SePay / Casso)</label><input type="password" name="bank_webhook_secret" value="${esc(s.bank_webhook_secret)}" /></div>
      </div>

      <div class="form-grid">
        <div class="field"><label>Chữ cái đầu mã nạp tiền (VD: MMO)</label><input type="text" name="pay_prefix" value="${esc(s.pay_prefix)}" /></div>
        <div class="field"><label>Số tiền nạp tối thiểu (VNĐ)</label><input type="number" name="min_deposit" value="${s.min_deposit}" /></div>
        <div class="field"><label>Thời gian lưu đơn hàng (ngày)</label><input type="number" name="order_retention_days" value="${s.order_retention_days}" min="1" max="90" /></div>
        <div class="field"><label>Tiền thưởng Điểm danh mỗi ngày (VNĐ)</label><input type="number" name="checkin_reward" value="${s.checkin_reward}" min="0" /></div>
      </div>

      <div class="form-grid">
        <div class="field"><label>Đường dẫn liên hệ Admin hỗ trợ</label><input type="text" name="admin_contact_url" value="${esc(s.admin_contact_url)}" /></div>
        <div class="field"><label>Đường dẫn kênh thông báo hàng mới</label><input type="text" name="notify_channel_url" value="${esc(s.notify_channel_url)}" /></div>
      </div>

      <div class="form-grid">
        <div class="field"><label>Địa chỉ ví USDT mạng BEP20 (tùy chọn)</label><input type="text" name="usdt_bep20_address" value="${esc(s.usdt_bep20_address)}" placeholder="Bỏ trống nếu không dùng" /></div>
        <div class="field"><label>Địa chỉ ví USDT mạng TRC20 (tùy chọn)</label><input type="text" name="usdt_trc20_address" value="${esc(s.usdt_trc20_address)}" placeholder="Bỏ trống nếu không dùng" /></div>
        <div class="field"><label>ID Binance Pay (tùy chọn)</label><input type="text" name="binance_pay_id" value="${esc(s.binance_pay_id)}" /></div>
        <div class="field"><label>Tỷ giá quy đổi 1 USDT (VNĐ)</label><input type="number" name="usdt_rate" value="${s.usdt_rate}" /></div>
      </div>

      <div class="btn-row" style="margin:14px 0 22px;gap:24px">
        <label style="display:flex;align-items:center;gap:9px;cursor:pointer;font-size:15px"><input type="checkbox" name="crypto_enabled" style="width:18px;height:18px" ${s.crypto_enabled ? 'checked' : ''} /> Hiển thị cổng nạp USDT trên Bot</label>
        <label style="display:flex;align-items:center;gap:9px;cursor:pointer;font-size:15px"><input type="checkbox" name="checkin_enabled" style="width:18px;height:18px" ${s.checkin_enabled ? 'checked' : ''} /> Bật tính năng Điểm danh nhận thưởng</label>
        <label style="display:flex;align-items:center;gap:9px;cursor:pointer;font-size:15px;color:var(--warning-text)"><input type="checkbox" name="maintenance_mode" style="width:18px;height:18px" ${s.maintenance_mode ? 'checked' : ''} /> Bật chế độ Bảo trì tạm dừng Bot</label>
      </div>

      <button type="submit" class="btn btn-primary btn-lg">${icon('save')} Lưu toàn bộ cài đặt</button>
    </form>

    <div class="grid-2">
      <div class="panel stagger-item">
        <div class="panel-title"><span class="panel-title-left">${icon('megaphone')} Gửi thông báo hàng loạt tới khách hàng</span></div>
        <div class="field">
          <textarea id="broadcast-msg" placeholder="Nhập thông báo hàng mới về hoặc khuyến mãi gửi tới toàn bộ khách trên Bot..."></textarea>
        </div>
        <button class="btn btn-primary" id="btn-send-broadcast" type="button">${icon('send')} Gửi thông báo ngay</button>
      </div>

      <div class="panel stagger-item">
        <div class="panel-title"><span class="panel-title-left">${icon('lock')} Đổi mật khẩu đăng nhập quản trị</span></div>
        <div class="field">
          <label>Mật khẩu quản trị mới (tối thiểu 6 ký tự)</label>
          <input type="password" id="new-admin-pass" autocomplete="new-password" placeholder="Nhập mật khẩu mới..." />
        </div>
        <button class="btn btn-secondary" id="btn-change-pass" type="button">${icon('key')} Cập nhật mật khẩu</button>
      </div>
    </div>
  `;

  document.getElementById('bank-select').onchange = (e) => {
    const opt = e.target.selectedOptions[0];
    if (opt?.dataset.name) document.getElementById('bank-name-hidden').value = opt.dataset.name;
  };

  document.getElementById('btn-copy-tg-url').onclick = () => {
    navigator.clipboard?.writeText(document.getElementById('input-tg-url').value);
    toast('Đã sao chép đường dẫn kết nối Bot');
  };
  document.getElementById('btn-copy-bank-url').onclick = () => {
    navigator.clipboard?.writeText(document.getElementById('input-bank-url').value);
    toast('Đã sao chép đường dẫn nhận tiền ngân hàng');
  };

  function renderWebhookCard(statusOk, title, details) {
    document.getElementById('tg-webhook-status').innerHTML = `
      <div class="status-kv-card">
        <div class="status-kv-row">
          <strong>${esc(title)}</strong>
          <span class="badge ${statusOk ? 'badge-ok' : 'badge-warn'}">${statusOk ? 'Đang hoạt động' : 'Lưu ý'}</span>
        </div>
        ${details
          .map(
            ([k, v]) =>
              `<div class="status-kv-row"><span style="color:var(--text-muted)">${esc(k)}</span><span>${esc(
                v
              )}</span></div>`
          )
          .join('')}
      </div>
    `;
  }

  document.getElementById('btn-set-tg-webhook').onclick = async () => {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      renderWebhookCard(true, 'Đang chạy trên máy Localhost', [
        ['Hướng dẫn', 'Chỉ cần điền Mã Token Bot bên dưới rồi bấm Lưu cài đặt'],
        ['Trạng thái', 'Hệ thống tự động kéo tin nhắn Telegram về máy chạy trực tiếp'],
      ]);
      toast('Trên Localhost chỉ cần điền Mã Token Bot bên dưới rồi Lưu');
      return;
    }
    try {
      const res = await api('/telegram/webhook', { method: 'POST', body: '{}' });
      renderWebhookCard(Boolean(res.ok), res.ok ? 'Đã kết nối Bot thành công' : 'Chưa kết nối được Bot', [
        ['Đường dẫn', res.webhookUrl || w.telegramUrl],
        ['Kết quả', res.description || 'Thành công'],
      ]);
      toast(res.ok ? 'Đã kết nối Bot Telegram thành công' : 'Không kết nối được Bot', !res.ok);
    } catch (err) {
      toast(err.message, true);
    }
  };

  document.getElementById('btn-check-tg-webhook').onclick = async () => {
    try {
      const res = await api('/telegram/webhook');
      const info = res.info?.result || {};
      renderWebhookCard(
        Boolean(info.url),
        info.url ? 'Bot đã kết nối trực tuyến' : 'Bot đang ở chế độ chạy máy Localhost',
        [
          ['Đường dẫn đang gắn', info.url || 'Chưa gắn đường dẫn công khai'],
          ['Tin nhắn chờ xử lý', String(info.pending_update_count ?? 0)],
          ...(info.last_error_message ? [['Thông báo gần nhất', info.last_error_message]] : []),
        ]
      );
    } catch (err) {
      toast(err.message, true);
    }
  };

  document.getElementById('settings-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    payload.crypto_enabled = fd.get('crypto_enabled') === 'on';
    payload.checkin_enabled = fd.get('checkin_enabled') === 'on';
    payload.maintenance_mode = fd.get('maintenance_mode') === 'on';
    await api('/settings', { method: 'PUT', body: JSON.stringify(payload) });
    toast('Đã lưu toàn bộ cài đặt hệ thống');
    renderSettings(main);
  };

  document.getElementById('btn-send-broadcast').onclick = async () => {
    const message = document.getElementById('broadcast-msg').value.trim();
    if (!message) return toast('Vui lòng nhập nội dung thông báo', true);
    const ok = await confirmDialog({
      title: 'Xác nhận gửi thông báo hàng loạt',
      message: 'Tin nhắn này sẽ được gửi tới toàn bộ khách hàng đang hoạt động trên Bot Telegram.',
      confirmLabel: 'Gửi thông báo',
    });
    if (!ok) return;
    const res = await api('/broadcast', { method: 'POST', body: JSON.stringify({ message }) });
    toast(`Đang gửi tới ${res.targetCount} khách hàng`);
    document.getElementById('broadcast-msg').value = '';
  };

  document.getElementById('btn-change-pass').onclick = async () => {
    const newPassword = document.getElementById('new-admin-pass').value;
    try {
      await api('/password', { method: 'PUT', body: JSON.stringify({ newPassword }) });
      document.getElementById('new-admin-pass').value = '';
      toast('Đã đổi mật khẩu đăng nhập thành công');
    } catch (err) {
      toast(err.message, true);
    }
  };
}
