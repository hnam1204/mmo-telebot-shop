import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { GATEWAY_LABELS, STATUS_LABELS } from '../core/state.js';
import { promptDialog, toast } from '../core/ui.js';
import { copyChip, esc, fmtDate, vnd } from '../core/utils.js';

export async function renderDeposits(main, filterStatus = 'all') {
  const data = await api(`/deposits?status=${filterStatus}`);

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('bank')} Lịch sử nạp tiền Ngân hàng &amp; Crypto</h2>
      <div class="btn-row">
        <select id="dep-filter" style="width:240px">
          <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>Tất cả giao dịch</option>
          <option value="unmatched" ${filterStatus === 'unmatched' ? 'selected' : ''}>Chưa khớp nội dung (Chờ gán)</option>
          <option value="matched" ${filterStatus === 'matched' ? 'selected' : ''}>Đã cộng tự động</option>
        </select>
        <button class="btn btn-primary" id="btn-sim-bank" type="button">
          ${icon('bolt')}<span>Kiểm thử cộng tiền Bank</span>
        </button>
      </div>
    </div>

    <div class="panel table-wrap stagger-item">
      <table>
        <thead>
          <tr><th>Thời gian</th><th>Kênh nạp</th><th>Số tiền</th><th>Nội dung chuyển khoản</th><th>Khách hàng</th><th>Trạng thái</th></tr>
        </thead>
        <tbody>
          ${
            data.deposits.length === 0
              ? `<tr><td colspan="6"><div class="empty-state">${icon('bank')}<p>Chưa có giao dịch nạp tiền nào được ghi nhận.</p></div></td></tr>`
              : data.deposits
                  .map((d) => {
                    const st = STATUS_LABELS[d.status] || { label: d.status, cls: 'badge-ok' };
                    const gw = GATEWAY_LABELS[d.gateway] || d.gateway;
                    return `<tr>
                    <td>${fmtDate(d.created_at)}</td>
                    <td><span class="badge badge-ok">${esc(gw)}</span> <span style="color:var(--text-muted);font-size:13.5px">${esc(
                      d.bank_tx_id
                    )}</span></td>
                    <td style="color:var(--accent-bright);font-weight:700;font-size:16px" class="tabular">+${vnd(d.amount)}</td>
                    <td>${esc(d.raw_content || '-')}</td>
                    <td>${d.telegram_id ? copyChip(String(d.telegram_id)) : '-'}</td>
                    <td>
                      ${
                        d.status === 'unmatched'
                          ? `<button class="btn btn-primary btn-sm" data-assign="${d.id}" type="button">${icon('plus')} Cộng cho khách</button>`
                          : `<span class="badge ${st.cls}">${esc(st.label)}</span>`
                      }
                    </td>
                  </tr>`;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('dep-filter').onchange = (e) => renderDeposits(main, e.target.value);

  document.getElementById('btn-sim-bank').onclick = async () => {
    const vals = await promptDialog({
      title: 'Kiểm thử luồng cộng tiền tự động',
      fields: [
        { name: 'amount', label: 'Số tiền chuyển khoản (VNĐ)', type: 'number', defaultValue: '100000', required: true },
        {
          name: 'content',
          label: 'Nội dung chuyển khoản (nhập mã nạp tiền của khách)',
          placeholder: 'Ví dụ: MMO123456789 chuyen khoan',
          required: true,
        },
      ],
      submitLabel: 'Gửi kiểm thử',
    });
    if (!vals) return;
    const res = await api('/deposits/simulate', {
      method: 'POST',
      body: JSON.stringify({ amount: Number(vals.amount), content: vals.content }),
    });
    toast(`Hoàn tất: Khớp tự động ${res.matched} · Chờ gán tay ${res.unmatched}`);
    renderDeposits(main, filterStatus);
  };

  main.querySelectorAll('[data-assign]').forEach((b) => {
    b.onclick = async () => {
      const vals = await promptDialog({
        title: 'Gán giao dịch cộng tiền cho khách',
        fields: [
          {
            name: 'target',
            label: 'Nhập ID Telegram hoặc Mã nạp tiền của khách hàng',
            placeholder: 'Ví dụ: 6182930412 hoặc MMO6182930412',
            required: true,
          },
        ],
        submitLabel: 'Cộng tiền ngay',
      });
      if (!vals?.target) return;
      try {
        const res = await api(`/deposits/${b.dataset.assign}/assign`, {
          method: 'POST',
          body: JSON.stringify({ target: vals.target }),
        });
        toast(`Đã cộng tiền thành công. Số dư mới: ${vnd(res.newBalance)}`);
        renderDeposits(main, filterStatus);
      } catch (err) {
        toast(err.message, true);
      }
    };
  });
}
