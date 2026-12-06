import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { toast } from '../core/ui.js';
import { copyChip, esc, vnd } from '../core/utils.js';

export async function renderPromos(main) {
  const [cpRes, gcRes] = await Promise.all([api('/coupons'), api('/giftcodes')]);

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('promo')} Mã giảm giá &amp; Quà tặng cộng ví</h2>
    </div>

    <div class="grid-2">
      <div class="panel stagger-item">
        <div class="panel-title"><span class="panel-title-left">${icon('tag')} Tạo mã giảm giá đơn hàng</span></div>
        <form id="cp-form">
          <div class="form-grid">
            <div class="field"><label>Mã ưu đãi</label><input type="text" name="code" placeholder="Ví dụ: GIAM10" required /></div>
            <div class="field">
              <label>Hình thức giảm</label>
              <select name="discount_type">
                <option value="percent">Giảm theo phần trăm (%)</option>
                <option value="fixed">Giảm số tiền cố định (VNĐ)</option>
              </select>
            </div>
          </div>
          <div class="form-grid">
            <div class="field"><label>Mức giảm</label><input type="number" name="discount_value" value="10" required /></div>
            <div class="field"><label>Đơn tối thiểu (VNĐ)</label><input type="number" name="min_order_value" value="0" /></div>
            <div class="field"><label>Tổng lượt sử dụng</label><input type="number" name="max_uses" value="50" /></div>
          </div>
          <button type="submit" class="btn btn-primary">${icon('plus')} Tạo mã giảm giá</button>
        </form>

        <div class="table-wrap" style="margin-top:18px">
          <table>
            <thead><tr><th>Mã ưu đãi</th><th>Mức giảm</th><th>Đã dùng</th><th></th></tr></thead>
            <tbody>
              ${
                cpRes.coupons.length === 0
                  ? '<tr><td colspan="4" style="color:var(--text-muted)">Chưa có mã giảm giá nào.</td></tr>'
                  : cpRes.coupons
                      .map(
                        (c) => `<tr>
                        <td>${copyChip(c.code)}</td>
                        <td class="tabular">${c.discount_type === 'percent' ? `${c.discount_value}%` : vnd(c.discount_value)}</td>
                        <td class="tabular">${c.used_count} / ${c.max_uses}</td>
                        <td><button class="btn btn-danger btn-sm" data-del-cp="${esc(c.code)}" type="button">${icon('trash')}</button></td>
                      </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel stagger-item">
        <div class="panel-title"><span class="panel-title-left">${icon('gift')} Tạo mã quà tặng cộng tiền ví</span></div>
        <form id="gc-form">
          <div class="form-grid">
            <div class="field"><label>Mã quà tặng</label><input type="text" name="code" placeholder="Ví dụ: QUATANG2026" required /></div>
            <div class="field"><label>Số tiền cộng thưởng (VNĐ)</label><input type="number" name="reward" value="10000" required /></div>
            <div class="field"><label>Số khách nhận tối đa</label><input type="number" name="max_uses" value="20" required /></div>
          </div>
          <button type="submit" class="btn btn-primary">${icon('plus')} Tạo mã quà tặng</button>
        </form>

        <div class="table-wrap" style="margin-top:18px">
          <table>
            <thead><tr><th>Mã quà tặng</th><th>Tiền cộng</th><th>Đã nhận</th><th></th></tr></thead>
            <tbody>
              ${
                gcRes.giftcodes.length === 0
                  ? '<tr><td colspan="4" style="color:var(--text-muted)">Chưa có mã quà tặng nào.</td></tr>'
                  : gcRes.giftcodes
                      .map(
                        (g) => `<tr>
                        <td>${copyChip(g.code)}</td>
                        <td style="color:var(--accent-bright);font-weight:700" class="tabular">+${vnd(g.reward)}</td>
                        <td class="tabular">${g.used_count} / ${g.max_uses}</td>
                        <td><button class="btn btn-danger btn-sm" data-del-gc="${esc(g.code)}" type="button">${icon('trash')}</button></td>
                      </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById('cp-form').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    await api('/coupons', { method: 'POST', body: JSON.stringify(body) });
    toast('Đã tạo mã giảm giá');
    renderPromos(main);
  };

  document.getElementById('gc-form').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    await api('/giftcodes', { method: 'POST', body: JSON.stringify(body) });
    toast('Đã tạo mã quà tặng');
    renderPromos(main);
  };

  main.querySelectorAll('[data-del-cp]').forEach((b) => {
    b.onclick = async () => {
      await api(`/coupons/${b.dataset.delCp}`, { method: 'DELETE' });
      renderPromos(main);
    };
  });

  main.querySelectorAll('[data-del-gc]').forEach((b) => {
    b.onclick = async () => {
      await api(`/giftcodes/${b.dataset.delGc}`, { method: 'DELETE' });
      renderPromos(main);
    };
  });
}
