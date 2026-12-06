import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { closeModal, confirmDialog, openModal, toast } from '../core/ui.js';
import { copyChip, esc, fmtDate, vnd } from '../core/utils.js';

export async function renderOrders(main, query = '') {
  const data = await api(`/orders?q=${encodeURIComponent(query)}`);
  const now = Math.floor(Date.now() / 1000);

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('orders')} Đơn hàng trong 7 ngày gần nhất (${data.orders.length})</h2>
      <div class="btn-row">
        <div class="search-box" style="width:270px">
          ${icon('search')}
          <input type="text" id="order-search" placeholder="Tìm mã đơn hoặc ID khách" value="${esc(query)}" />
        </div>
        <button class="btn btn-secondary" id="btn-search-ord" type="button">Tìm kiếm</button>
        <button class="btn btn-danger" id="btn-purge-now" type="button">${icon('broom')} Dọn đơn quá 7 ngày</button>
      </div>
    </div>

    <div class="panel table-wrap stagger-item">
      <table>
        <thead>
          <tr>
            <th>Mã đơn hàng</th>
            <th>Khách hàng</th>
            <th>Sản phẩm</th>
            <th>Số lượng</th>
            <th>Tổng tiền</th>
            <th>Tự xóa sau</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${
            data.orders.length === 0
              ? `<tr><td colspan="7"><div class="empty-state">${icon('orders')}<p>Chưa có đơn hàng nào trong 7 ngày gần nhất.</p></div></td></tr>`
              : data.orders
                  .map((o) => {
                    const leftH = Math.max(1, Math.floor((o.expires_at - now) / 3600));
                    return `<tr>
                      <td>${copyChip(o.id)}</td>
                      <td>${copyChip(String(o.telegram_id))} ${o.username ? `<span style="color:var(--text-muted)">(@${esc(o.username)})</span>` : ''}</td>
                      <td style="font-weight:500">${esc(o.product_name)}</td>
                      <td class="tabular">${o.quantity}</td>
                      <td class="tabular"><strong>${vnd(o.total_price)}</strong>${
                        o.coupon_code ? ` <span class="badge badge-ok">${esc(o.coupon_code)}</span>` : ''
                      }</td>
                      <td><span class="badge badge-warn tabular">Còn ${Math.floor(leftH / 24)} ngày ${leftH % 24} giờ</span></td>
                      <td>
                        <div class="btn-row">
                          <button class="btn btn-secondary btn-sm" data-view-ord="${esc(o.id)}" type="button">${icon('eye')} Xem hàng</button>
                          <button class="btn btn-primary btn-sm" data-warranty="${esc(o.id)}" type="button">${icon('shield-plus')} Đổi bảo hành</button>
                        </div>
                      </td>
                    </tr>`;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-search-ord').onclick = () =>
    renderOrders(main, document.getElementById('order-search').value);

  document.getElementById('btn-purge-now').onclick = async () => {
    const res = await api('/orders/purge', { method: 'POST' });
    toast(`Đã dọn sạch ${res.deletedOrders} đơn hàng và ${res.deletedItems} mục quá hạn 7 ngày`);
    renderOrders(main, query);
  };

  main.querySelectorAll('[data-view-ord]').forEach((b) => {
    b.onclick = async () => {
      const detail = await api(`/orders/${b.dataset.viewOrd}`);
      openModal(`
        <div class="modal-header">
          <h3>${icon('orders')} Nội dung đã giao — Đơn ${esc(detail.order.id)}</h3>
          <button class="icon-btn" id="ord-x" type="button">${icon('close')}</button>
        </div>
        <p style="color:var(--text-secondary);font-size:14.5px;margin-bottom:14px">
          Khách hàng: <strong>${detail.order.telegram_id}</strong> &middot; Mua lúc: ${fmtDate(
            detail.order.created_at
          )} &middot; Tự xóa lúc: ${fmtDate(detail.order.expires_at)}
        </p>
        <textarea style="min-height:190px" readonly>${esc(detail.items.join('\n'))}</textarea>
      `);
      document.getElementById('ord-x').onclick = closeModal;
    };
  });

  main.querySelectorAll('[data-warranty]').forEach((b) => {
    b.onclick = async () => {
      const ordId = b.dataset.warranty;
      const ok = await confirmDialog({
        title: 'Gửi sản phẩm bảo hành mới',
        message: `Hệ thống sẽ tự động lấy 1 sản phẩm mới trong kho gửi thẳng về Telegram khách hàng cho đơn ${ordId}.`,
        confirmLabel: 'Gửi bảo hành ngay',
      });
      if (!ok) return;
      try {
        await api(`/orders/${ordId}/warranty`, { method: 'POST' });
        toast('Đã gửi sản phẩm bảo hành mới trực tiếp tới Telegram khách hàng');
      } catch (err) {
        toast(err.message, true);
      }
    };
  });
}
