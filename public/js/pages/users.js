import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { closeModal, openModal, promptDialog, toast } from '../core/ui.js';
import { copyChip, esc, fmtDate, vnd } from '../core/utils.js';

export async function renderUsers(main, query = '') {
  const data = await api(`/users?q=${encodeURIComponent(query)}`);

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('users')} Danh sách khách hàng (${data.users.length})</h2>
      <div class="btn-row">
        <div class="search-box" style="width:280px">
          ${icon('search')}
          <input type="text" id="user-q" placeholder="Tìm ID, tên hoặc mã nạp tiền..." value="${esc(query)}" />
        </div>
        <button class="btn btn-secondary" id="btn-user-q" type="button">Tìm kiếm</button>
      </div>
    </div>

    <div class="panel table-wrap stagger-item">
      <table>
        <thead>
          <tr><th>ID Telegram</th><th>Tên khách hàng</th><th>Mã nạp tiền</th><th>Số dư ví</th><th>Tổng đã nạp</th><th>Trạng thái</th><th>Thao tác</th></tr>
        </thead>
        <tbody>
          ${
            data.users.length === 0
              ? `<tr><td colspan="7"><div class="empty-state">${icon('users')}<p>Chưa có khách hàng nào bắt đầu sử dụng Bot.</p></div></td></tr>`
              : data.users
                  .map(
                    (u) => `<tr>
                    <td>${copyChip(String(u.telegram_id))}</td>
                    <td style="font-weight:500">${esc(u.full_name || '-')} ${u.username ? `<span style="color:var(--text-muted)">(@${esc(u.username)})</span>` : ''}</td>
                    <td>${copyChip(u.pay_code)}</td>
                    <td style="color:var(--accent-bright);font-weight:700;font-size:16px" class="tabular">${vnd(u.balance)}</td>
                    <td class="tabular">${vnd(u.total_deposited)}</td>
                    <td>${u.is_banned ? '<span class="badge badge-err">Đang khóa</span>' : '<span class="badge badge-ok">Hoạt động</span>'}</td>
                    <td>
                      <div class="btn-row">
                        <button class="btn btn-primary btn-sm" data-bal="${u.telegram_id}" type="button">${icon('wallet')} Cộng/Trừ ví</button>
                        <button class="btn btn-secondary btn-sm" data-logs="${u.telegram_id}" type="button">${icon('history')} Lịch sử</button>
                        <button class="btn btn-danger btn-sm" data-ban="${u.telegram_id}" data-cur="${u.is_banned}" type="button">${u.is_banned ? 'Mở khóa' : 'Khóa'}</button>
                      </div>
                    </td>
                  </tr>`
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-user-q').onclick = () =>
    renderUsers(main, document.getElementById('user-q').value);

  main.querySelectorAll('[data-bal]').forEach((b) => {
    b.onclick = async () => {
      const uid = b.dataset.bal;
      const vals = await promptDialog({
        title: `Điều chỉnh số dư ví khách ${uid}`,
        fields: [
          { name: 'delta', label: 'Số tiền cộng hoặc trừ (VD: 50000 hoặc -20000)', type: 'number', required: true },
          { name: 'reason', label: 'Lý do điều chỉnh', defaultValue: 'Admin hỗ trợ cập nhật số dư', required: true },
        ],
        submitLabel: 'Cập nhật ví',
      });
      if (!vals) return;
      try {
        const res = await api(`/users/${uid}/balance`, {
          method: 'POST',
          body: JSON.stringify({ delta: Number(vals.delta), reason: vals.reason, notify: true }),
        });
        toast(`Đã cập nhật ví. Số dư mới: ${vnd(res.newBalance)}`);
        renderUsers(main, query);
      } catch (err) {
        toast(err.message, true);
      }
    };
  });

  main.querySelectorAll('[data-logs]').forEach((b) => {
    b.onclick = async () => {
      const uid = b.dataset.logs;
      const res = await api(`/users/${uid}/logs`);
      openModal(`
        <div class="modal-header">
          <h3>${icon('history')} Lịch sử ví khách hàng ${esc(uid)}</h3>
          <button class="icon-btn" id="log-x" type="button">${icon('close')}</button>
        </div>
        <div class="table-wrap" style="max-height:380px;overflow-y:auto">
          <table>
            <thead><tr><th>Thời gian</th><th>Biến động</th><th>Số dư sau</th><th>Lý do</th></tr></thead>
            <tbody>
              ${
                res.logs.length === 0
                  ? '<tr><td colspan="4" style="color:var(--text-muted)">Chưa có lịch sử giao dịch.</td></tr>'
                  : res.logs
                      .map(
                        (l) => `<tr>
                        <td>${fmtDate(l.created_at)}</td>
                        <td class="tabular" style="font-weight:700;color:${l.delta >= 0 ? 'var(--accent-bright)' : 'var(--danger-text)'}">${
                          l.delta >= 0 ? '+' : ''
                        }${vnd(l.delta)}</td>
                        <td class="tabular">${vnd(l.balance_after)}</td>
                        <td>${esc(l.reason)}</td>
                      </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      `);
      document.getElementById('log-x').onclick = closeModal;
    };
  });

  main.querySelectorAll('[data-ban]').forEach((b) => {
    b.onclick = async () => {
      const uid = b.dataset.ban;
      const nextBan = Number(b.dataset.cur) === 0;
      await api(`/users/${uid}/ban`, { method: 'POST', body: JSON.stringify({ is_banned: nextBan }) });
      toast(nextBan ? 'Đã khóa tài khoản khách hàng' : 'Đã mở khóa tài khoản');
      renderUsers(main, query);
    };
  });
}
