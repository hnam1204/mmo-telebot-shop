import { api, downloadProtectedFile } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { state } from '../core/state.js';
import { closeModal, confirmDialog, openModal, toast } from '../core/ui.js';
import { esc, parseTiersArray, vnd } from '../core/utils.js';

export async function renderProducts(main) {
  const [prodRes, catRes] = await Promise.all([api('/products'), api('/categories')]);
  state.products = prodRes.products;
  state.categories = catRes.categories;

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('package')} Quản lý Sản phẩm &amp; Kho hàng</h2>
      <div class="btn-row">
        <button class="btn btn-secondary" id="btn-manage-cats" type="button">
          ${icon('folder')}<span>Danh mục (${state.categories.length})</span>
        </button>
        <button class="btn btn-primary" id="btn-add-prod" type="button">
          ${icon('plus')}<span>Thêm sản phẩm mới</span>
        </button>
      </div>
    </div>

    <div class="panel table-wrap stagger-item">
      <table>
        <thead>
          <tr>
            <th>Thứ tự</th>
            <th>Tên sản phẩm mở bán trên Bot</th>
            <th>Giá bán lẻ / Giá sỉ</th>
            <th>Tồn kho</th>
            <th>Đã bán (7 ngày)</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${state.products
            .map((p) => {
              const tiers = parseTiersArray(p.tier_prices);
              const tierSummary = tiers.map((t) => `Từ ${t.minQty}: ${vnd(t.unitPrice)}`).join(' · ');
              return `<tr>
              <td class="tabular">${p.sort_order}</td>
              <td>
                <div style="font-weight:700;font-size:15.5px">${esc(p.name)}</div>
                <div style="font-size:13.5px;color:var(--text-muted);margin-top:2px">
                  Tên trên nút bấm: ${esc(p.button_label || 'Tự động rút gọn')}
                  ${p.delivery_guide ? ' &middot; Có hướng dẫn sử dụng riêng' : ''}
                </div>
              </td>
              <td class="tabular">
                <div style="font-weight:700;font-size:16px">${vnd(p.price)}</div>
                ${tierSummary ? `<div style="font-size:13px;color:var(--accent-bright)">${esc(tierSummary)}</div>` : ''}
              </td>
              <td><span class="badge ${p.stock === 0 ? 'badge-err' : 'badge-ok'} tabular">Còn ${p.stock}</span></td>
              <td class="tabular">${p.sold_count || 0}</td>
              <td>${p.is_active ? '<span class="badge badge-ok">Đang mở bán</span>' : '<span class="badge badge-warn">Tạm ẩn</span>'}</td>
              <td>
                <div class="btn-row">
                  <button class="btn btn-primary btn-sm" data-stock="${p.id}" type="button">${icon('upload')} Nhập kho</button>
                  <button class="btn btn-secondary btn-sm" data-edit="${p.id}" type="button">${icon('edit')} Sửa</button>
                  <button class="btn btn-danger btn-sm" data-del="${p.id}" type="button">${icon('trash')}</button>
                </div>
              </td>
            </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('btn-add-prod').onclick = () => openProductModal(null, main);
  document.getElementById('btn-manage-cats').onclick = () => openCategoriesModal(main);

  main.querySelectorAll('[data-edit]').forEach((b) => {
    b.onclick = () => {
      const p = state.products.find((x) => x.id === Number(b.dataset.edit));
      if (p) openProductModal(p, main);
    };
  });

  main.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => {
      const id = Number(b.dataset.del);
      const ok = await confirmDialog({
        title: 'Xác nhận xóa sản phẩm',
        message: 'Sản phẩm và toàn bộ tài khoản / key chưa bán trong kho của sản phẩm này sẽ bị xóa.',
        confirmLabel: 'Xóa sản phẩm',
        danger: true,
      });
      if (!ok) return;
      await api(`/products/${id}`, { method: 'DELETE' });
      toast('Đã xóa sản phẩm');
      renderProducts(main);
    };
  });

  main.querySelectorAll('[data-stock]').forEach((b) => {
    b.onclick = () => {
      const p = state.products.find((x) => x.id === Number(b.dataset.stock));
      if (p) openStockModal(p, main);
    };
  });
}

function bindStockFileLoader(textareaId, fileInputId, countBadgeId) {
  const ta = document.getElementById(textareaId);
  const fileIn = document.getElementById(fileInputId);
  const badge = document.getElementById(countBadgeId);
  if (!ta) return;

  const updateCount = () => {
    if (!badge) return;
    const count = ta.value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean).length;
    badge.textContent = count > 0 ? `+${count} sản phẩm sẵn sàng nạp` : 'Chưa dán hàng mới';
    badge.className = `badge ${count > 0 ? 'badge-ok' : 'badge-warn'} tabular`;
  };

  ta.addEventListener('input', updateCount);
  updateCount();

  if (fileIn) {
    fileIn.addEventListener('change', async () => {
      const file = fileIn.files?.[0];
      if (!file) return;
      const text = await file.text();
      ta.value = ta.value.trim() ? `${ta.value.trim()}\n${text.trim()}` : text.trim();
      fileIn.value = '';
      updateCount();
      toast(`Đã nạp danh sách từ tệp ${file.name}`);
    });
  }
}

function openProductModal(prod, main) {
  const isEdit = Boolean(prod);
  const catOptions = state.categories
    .map(
      (c) =>
        `<option value="${c.id}" ${prod?.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`
    )
    .join('');
  const existingTiers = parseTiersArray(prod?.tier_prices);

  openModal(`
    <div class="modal-header">
      <h3>${icon(isEdit ? 'edit' : 'plus-circle')} ${
        isEdit ? 'Chỉnh sửa thông tin sản phẩm' : 'Thêm sản phẩm mới lên Bot'
      }</h3>
      <button class="icon-btn" id="modal-x" type="button">${icon('close')}</button>
    </div>
    <form id="prod-form">
      <div class="field">
        <label>Tên sản phẩm đầy đủ</label>
        <input type="text" name="name" value="${esc(prod?.name || '')}" placeholder="Ví dụ: Gói ChatGPT Plus 1 tháng bảo hành đăng nhập" required />
      </div>
      <div class="form-grid">
        <div class="field">
          <label>Tên ngắn gọn trên nút bấm (để trống tự rút gọn)</label>
          <input type="text" name="button_label" value="${esc(prod?.button_label || '')}" placeholder="Ví dụ: ChatGPT Plus 1 tháng..." />
        </div>
        <div class="field">
          <label>Giá bán lẻ 1 sản phẩm (VNĐ)</label>
          <input type="number" name="price" value="${prod?.price ?? 50000}" min="0" required />
        </div>
      </div>

      <div class="field" style="padding:14px;border-radius:10px;background:var(--bg-input);border:1px solid var(--border-subtle)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <label style="margin:0;color:var(--text-primary)">Chính sách giá sỉ theo số lượng (không bắt buộc)</label>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-add-tier">${icon('plus')} Thêm mức sỉ</button>
        </div>
        <div id="tier-rows-wrap"></div>
      </div>

      <div class="form-grid">
        <div class="field"><label>Thuộc danh mục</label><select name="category_id">${catOptions}</select></div>
        <div class="field"><label>Số lượng mua tối thiểu</label><input type="number" name="min_qty" value="${prod?.min_qty ?? 1}" min="1" /></div>
        <div class="field"><label>Mua tối đa mỗi đơn</label><input type="number" name="max_qty" value="${prod?.max_qty ?? 50}" min="1" /></div>
        <div class="field"><label>Thứ tự hiển thị</label><input type="number" name="sort_order" value="${prod?.sort_order ?? 1}" /></div>
      </div>

      <div class="field">
        <label>Mô tả giới thiệu sản phẩm cho khách hàng</label>
        <textarea name="description" style="min-height:78px">${esc(prod?.description || '')}</textarea>
      </div>
      <div class="field">
        <label>Chính sách bảo hành</label>
        <input type="text" name="warranty_info" value="${esc(prod?.warranty_info || '')}" placeholder="Ví dụ: Bảo hành 30 ngày 1 đổi 1 nếu lỗi" />
      </div>
      <div class="field">
        <label>Hướng dẫn sử dụng gửi kèm ngay khi khách mua xong</label>
        <textarea name="delivery_guide" style="min-height:78px" placeholder="Nhập hướng dẫn đăng nhập hoặc cách sử dụng cho mặt hàng này...">${esc(
          prod?.delivery_guide || ''
        )}</textarea>
      </div>
      <div class="field">
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;color:var(--text-primary)">
          <input type="checkbox" name="is_active" style="width:18px;height:18px" ${prod?.is_active !== 0 ? 'checked' : ''} />
          <span>Hiển thị mở bán công khai trên Bot Telegram</span>
        </label>
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:18px">
        <button type="button" class="btn btn-secondary" id="modal-cancel">Đóng</button>
        <button type="submit" class="btn btn-primary">${icon('save')} Lưu sản phẩm</button>
      </div>
    </form>
  `);

  const tierWrap = document.getElementById('tier-rows-wrap');
  function appendTierRow(minQty = '', unitPrice = '') {
    const row = document.createElement('div');
    row.className = 'tier-row';
    row.innerHTML = `
      <input type="number" class="tier-qty" min="2" placeholder="Mua từ số lượng (VD: 5)" value="${esc(minQty)}" />
      <input type="number" class="tier-price" min="0" placeholder="Đơn giá sỉ VNĐ (VD: 65000)" value="${esc(unitPrice)}" />
      <button type="button" class="btn btn-danger btn-sm tier-rm">${icon('close')}</button>
    `;
    row.querySelector('.tier-rm').onclick = () => row.remove();
    tierWrap.appendChild(row);
  }
  existingTiers.forEach((t) => appendTierRow(t.minQty, t.unitPrice));
  document.getElementById('btn-add-tier').onclick = () => appendTierRow();

  document.getElementById('modal-x').onclick = closeModal;
  document.getElementById('modal-cancel').onclick = closeModal;
  document.getElementById('prod-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const tierPairs = [];
    tierWrap.querySelectorAll('.tier-row').forEach((row) => {
      const q = Number(row.querySelector('.tier-qty').value);
      const p = Number(row.querySelector('.tier-price').value);
      if (q > 1 && p >= 0) tierPairs.push(`${q}:${p}`);
    });
    const payload = {
      name: fd.get('name'),
      button_label: fd.get('button_label'),
      price: Number(fd.get('price')),
      tier_prices: tierPairs.join(', '),
      category_id: Number(fd.get('category_id')),
      icon_emoji: prod?.icon_emoji || '',
      custom_emoji_id: prod?.custom_emoji_id || '',
      min_qty: Number(fd.get('min_qty')),
      max_qty: Number(fd.get('max_qty')),
      sort_order: Number(fd.get('sort_order')),
      description: fd.get('description'),
      warranty_info: fd.get('warranty_info'),
      delivery_guide: fd.get('delivery_guide'),
      is_active: fd.get('is_active') === 'on' ? 1 : 0,
    };
    try {
      await api(isEdit ? `/products/${prod.id}` : '/products', {
        method: isEdit ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      closeModal();
      toast('Đã lưu sản phẩm và đồng bộ tức thì lên Bot');
      renderProducts(main);
    } catch (err) {
      toast(err.message, true);
    }
  };
}

async function openStockModal(prod, main) {
  const stockData = await api(`/products/${prod.id}/stock`);

  openModal(`
    <div class="modal-header">
      <h3>${icon('database')} Kho hàng: ${esc(prod.name)}</h3>
      <button class="icon-btn" id="stock-x" type="button">${icon('close')}</button>
    </div>
    <p style="color:var(--text-secondary);font-size:14.5px;margin-bottom:14px">
      Dán mỗi dòng tương ứng 1 tài khoản hoặc 1 key sản phẩm. Hệ thống tự lọc dòng trùng lặp và bảo mật dữ liệu trước khi lưu.
    </p>

    <div class="field">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
        <label style="margin:0">Danh sách sản phẩm cần nhập kho</label>
        <div class="btn-row">
          <span id="bulk-stock-count" class="badge badge-warn tabular">Chưa dán hàng mới</span>
          <label class="btn btn-secondary btn-sm" style="margin:0;cursor:pointer">
            ${icon('file-up')} Tải tệp văn bản
            <input type="file" id="bulk-stock-file" accept=".txt,.csv" style="display:none" />
          </label>
        </div>
      </div>
      <textarea id="bulk-stock-input" style="min-height:145px" placeholder="Nhập mỗi dòng 1 tài khoản hoặc key cần mở bán..."></textarea>
    </div>

    <div class="btn-row" style="margin-bottom:20px">
      <button class="btn btn-primary" id="btn-upload-stock" type="button">${icon('upload')} Đẩy lên kho ngay</button>
      <button class="btn btn-secondary" id="btn-export-stock" type="button">${icon('download')} Tải danh sách kho</button>
      <button class="btn btn-danger" id="btn-clear-stock" type="button">${icon('trash')} Xóa toàn bộ tồn (${stockData.items.length})</button>
    </div>

    <div style="border-top:1px solid var(--border-subtle);padding-top:16px">
      <div style="font-weight:700;margin-bottom:10px;font-size:15px">Hàng đang có sẵn trong kho (${stockData.items.length})</div>
      <div style="max-height:240px;overflow-y:auto;background:var(--bg-input);border:1px solid var(--border-subtle);border-radius:10px">
        ${
          stockData.items.length === 0
            ? '<p style="color:var(--text-muted);font-size:14.5px;padding:16px;text-align:center">Kho hiện đang trống.</p>'
            : stockData.items
                .map(
                  (item) => `<div class="stock-item-row">
                  <span style="word-break:break-all">${esc(item.payload)}</span>
                  <button class="btn btn-danger btn-sm" data-del-item="${item.id}" type="button">${icon('close')}</button>
                </div>`
                )
                .join('')
        }
      </div>
    </div>
  `);

  document.getElementById('stock-x').onclick = closeModal;
  bindStockFileLoader('bulk-stock-input', 'bulk-stock-file', 'bulk-stock-count');

  document.getElementById('btn-upload-stock').onclick = async () => {
    const lines = document.getElementById('bulk-stock-input').value;
    try {
      const res = await api(`/products/${prod.id}/stock`, {
        method: 'POST',
        body: JSON.stringify({ lines }),
      });
      toast(`Đã thêm +${res.added} mục mới (bỏ qua ${res.skippedDuplicates} dòng trùng). Tổng tồn: ${res.newStock}`);
      await renderProducts(main);
      openStockModal(prod, main);
    } catch (err) {
      toast(err.message, true);
    }
  };

  document.getElementById('btn-export-stock').onclick = () =>
    downloadProtectedFile(`/products/${prod.id}/stock?export=txt`, `kho_hang_${prod.id}.txt`);

  document.getElementById('btn-clear-stock').onclick = async () => {
    const ok = await confirmDialog({
      title: 'Xóa sạch tồn kho',
      message: `Bạn có chắc muốn xóa toàn bộ ${stockData.items.length} mặt hàng chưa bán của "${prod.name}"?`,
      confirmLabel: 'Xóa toàn bộ',
      danger: true,
    });
    if (!ok) return;
    await api(`/products/${prod.id}/stock`, { method: 'DELETE' });
    toast('Đã xóa sạch kho chưa bán');
    await renderProducts(main);
    openStockModal(prod, main);
  };

  document.querySelectorAll('[data-del-item]').forEach((b) => {
    b.onclick = async () => {
      await api(`/stock/${b.dataset.delItem}`, { method: 'DELETE' });
      await renderProducts(main);
      openStockModal(prod, main);
    };
  });
}

function openCategoriesModal(main) {
  openModal(
    `
    <div class="modal-header">
      <h3>${icon('folder')} Quản lý Danh mục</h3>
      <button class="icon-btn" id="cat-x" type="button">${icon('close')}</button>
    </div>
    <div style="margin-bottom:18px">
      ${state.categories
        .map(
          (c) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:1px solid var(--border-subtle);font-size:15px">
          <span><strong>${esc(c.name)}</strong> <span style="color:var(--text-muted);font-size:13.5px">(Thứ tự: ${c.sort_order})</span></span>
          ${c.id === 1 ? '<span class="badge badge-ok">Mặc định</span>' : `<button class="btn btn-danger btn-sm" data-del-cat="${c.id}" type="button">${icon('trash')}</button>`}
        </div>`
        )
        .join('')}
    </div>
    <form id="cat-form" style="display:flex;gap:10px">
      <input type="text" name="name" placeholder="Nhập tên danh mục mới..." required />
      <button type="submit" class="btn btn-primary">${icon('plus')} Thêm</button>
    </form>
  `,
    true
  );

  document.getElementById('cat-x').onclick = closeModal;
  document.getElementById('cat-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await api('/categories', {
      method: 'POST',
      body: JSON.stringify({ name: fd.get('name'), icon_emoji: '' }),
    });
    toast('Đã thêm danh mục mới');
    closeModal();
    renderProducts(main);
  };

  document.querySelectorAll('[data-del-cat]').forEach((b) => {
    b.onclick = async () => {
      await api(`/categories/${b.dataset.delCat}`, { method: 'DELETE' });
      closeModal();
      renderProducts(main);
    };
  });
}
