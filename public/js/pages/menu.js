import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { closeModal, confirmDialog, openModal, toast } from '../core/ui.js';
import { esc, vnd } from '../core/utils.js';

let activeSubTab = 'inline';

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function getActionLabel(actions, actionId) {
  const found = actions.find((a) => a.id === actionId);
  return found ? found.label : 'Mở danh mục sản phẩm';
}

function renderInlinePreview(draft, data) {
  const prodRows = (data.sampleProducts || [])
    .slice(0, 4)
    .map((p) => {
      const shortName = p.button_label || (p.name.length > 26 ? `${p.name.slice(0, 26)}...` : p.name);
      return `<div class="tg-inline-row"><div class="tg-inline-btn is-product">${esc(shortName)} — ${vnd(
        p.price
      )} (còn ${p.stock})</div></div>`;
    })
    .join('');

  const menuRows = (draft.inlineRows || [])
    .map((row) => {
      const visible = row.filter((b) => b.enabled !== false);
      if (visible.length === 0) return '';
      return `<div class="tg-inline-row">${visible
        .map((b) => {
          const isUrl = b.type === 'url' || b.value === 'contact_admin' || b.value === 'notify_channel';
          return `<div class="tg-inline-btn ${isUrl ? 'is-url' : ''}">${esc(b.label)}</div>`;
        })
        .join('')}</div>`;
    })
    .join('');

  return `
    <div class="panel tg-phone-panel">
      <div class="panel-title">
        <span class="panel-title-left">${icon('telegram')} Xem trước Menu trên Telegram</span>
        <span class="badge badge-ok">Trực tiếp</span>
      </div>
      <div class="tg-chat-frame">
        <div class="tg-bubble" style="max-width:100%">
          <div style="font-weight:700;margin-bottom:4px">${esc(data.shopName)}</div>
          <div style="font-size:14px;color:var(--text-secondary)">Danh sách sản phẩm &amp; Menu bấm nhanh:</div>
          <div class="tg-bubble-time">14:05</div>
        </div>
        <div class="tg-inline-grid">
          ${prodRows}
          ${menuRows || '<div class="empty-state" style="padding:18px">Chưa có nút Menu nào đang bật.</div>'}
        </div>
      </div>
    </div>
  `;
}

function renderReplyPreview(draft) {
  const rowsHtml = (draft.replyRows || [])
    .filter((row) => row.length > 0)
    .map(
      (row) =>
        `<div class="tg-inline-row">${row
          .map((b) => `<div class="tg-reply-btn">${esc(b.label)}</div>`)
          .join('')}</div>`
    )
    .join('');

  return `
    <div class="panel tg-phone-panel">
      <div class="panel-title">
        <span class="panel-title-left">${icon('keyboard')} Xem trước bàn phím ghim</span>
        <span class="badge ${draft.replyMenuEnabled ? 'badge-ok' : 'badge-warn'}">${
          draft.replyMenuEnabled ? 'Đang bật' : 'Đang tắt'
        }</span>
      </div>
      <div class="tg-chat-frame">
        <div style="font-size:14px;color:var(--text-secondary);margin-bottom:10px">
          Khách mở Bot sẽ thấy các phím tắt này ghim cố định ngay dưới ô nhập tin nhắn.
        </div>
        <div class="tg-reply-kbd-preview" style="${draft.replyMenuEnabled ? '' : 'opacity:0.45'}">
          <div class="tg-reply-kbd-head">
            <span>Bàn phím nhanh của khách hàng</span>
            ${icon('grid')}
          </div>
          <div class="tg-inline-grid" style="margin-top:0">
            ${rowsHtml || '<div class="empty-state" style="padding:14px">Chưa có phím nào.</div>'}
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function renderMenu(main) {
  const data = await api('/menu');
  let draft = structuredClone(data.menu);
  let dirty = false;

  function markDirty() {
    dirty = true;
    const badge = document.getElementById('menu-dirty-badge');
    if (badge) badge.classList.remove('hidden');
  }

  async function saveMenu(showToast = true) {
    const res = await api('/menu', {
      method: 'PUT',
      body: JSON.stringify({ menu: draft }),
    });
    draft = structuredClone(res.menu);
    dirty = false;
    if (showToast) toast('Đã lưu cấu hình Menu và áp dụng tức thì lên Bot Telegram');
    paint();
  }

  function openInlineBtnModal(rowIdx, btnIdx) {
    const isNewRow = rowIdx === null;
    const isEdit = !isNewRow && btnIdx !== null;
    const current = isEdit
      ? draft.inlineRows[rowIdx][btnIdx]
      : { id: uid('btn'), label: '', type: 'action', value: 'wallet', enabled: true };

    const actionOptions = data.actions
      .map(
        (a) =>
          `<option value="${esc(a.id)}" ${
            current.type === 'action' && current.value === a.id ? 'selected' : ''
          }>${esc(a.label)} — ${esc(a.description)}</option>`
      )
      .join('');

    openModal(
      `
      <div class="modal-header">
        <h3>${icon('grid')} ${isEdit ? 'Chỉnh sửa nút Menu' : 'Thêm nút mới vào Menu'}</h3>
        <button class="icon-btn" id="mb-x" type="button">${icon('close')}</button>
      </div>
      <form id="mb-form">
        <div class="field">
          <label>Tên chữ hiển thị trên nút bấm</label>
          <input type="text" name="label" value="${esc(current.label)}" placeholder="Ví dụ: Chính sách bảo hành hoặc Ví của tôi" required />
        </div>

        <div class="field">
          <label>Khi khách bấm vào nút này sẽ làm gì?</label>
          <select name="type" id="mb-type">
            <option value="action" ${current.type === 'action' ? 'selected' : ''}>Mở tính năng có sẵn của Bot (Ví, Nạp tiền, Đơn hàng...)</option>
            <option value="url" ${current.type === 'url' ? 'selected' : ''}>Mở đường dẫn trang web / Nhóm / Kênh Telegram</option>
            <option value="reply" ${current.type === 'reply' ? 'selected' : ''}>Bot tự động gửi một đoạn tin nhắn văn bản</option>
          </select>
        </div>

        <div class="field ${current.type === 'action' ? '' : 'hidden'}" id="mb-box-action">
          <label>Chọn tính năng của Bot</label>
          <select name="action_val">${actionOptions}</select>
        </div>

        <div class="field ${current.type === 'url' ? '' : 'hidden'}" id="mb-box-url">
          <label>Đường dẫn liên kết (bắt đầu bằng https://)</label>
          <input type="text" name="url_val" value="${
            current.type === 'url' ? esc(current.value) : ''
          }" placeholder="https://t.me/kenh_cua_ban" />
        </div>

        <div class="field ${current.type === 'reply' ? '' : 'hidden'}" id="mb-box-reply">
          <label>Nội dung Bot sẽ trả lời khách hàng</label>
          <textarea name="reply_val" style="min-height:130px" placeholder="Ví dụ: Cam kết bảo hành 1 đổi 1 trong suốt thời gian sử dụng...">${
            current.type === 'reply' ? esc(current.value) : ''
          }</textarea>
        </div>

        <div class="field">
          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;color:var(--text-primary)">
            <input type="checkbox" name="enabled" style="width:18px;height:18px" ${
              current.enabled !== false ? 'checked' : ''
            } />
            <span>Hiển thị nút này trên Bot Telegram</span>
          </label>
        </div>

        <div class="btn-row" style="justify-content:flex-end;margin-top:16px">
          <button type="button" class="btn btn-secondary" id="mb-cancel">Hủy</button>
          <button type="submit" class="btn btn-primary">${icon('check')} ${
            isEdit ? 'Cập nhật nút' : 'Thêm vào hàng'
          }</button>
        </div>
      </form>
    `,
      true
    );

    const typeSel = document.getElementById('mb-type');
    typeSel.onchange = () => {
      document.getElementById('mb-box-action').classList.toggle('hidden', typeSel.value !== 'action');
      document.getElementById('mb-box-url').classList.toggle('hidden', typeSel.value !== 'url');
      document.getElementById('mb-box-reply').classList.toggle('hidden', typeSel.value !== 'reply');
    };

    document.getElementById('mb-x').onclick = closeModal;
    document.getElementById('mb-cancel').onclick = closeModal;
    document.getElementById('mb-form').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const type = String(fd.get('type'));
      const label = String(fd.get('label') || '').trim();
      let value = '';
      if (type === 'action') value = String(fd.get('action_val') || 'home');
      else if (type === 'url') {
        value = String(fd.get('url_val') || '').trim();
        if (!/^https?:\/\/|^tg:\/\//i.test(value)) {
          toast('Đường dẫn liên kết cần bắt đầu bằng https:// hoặc tg://', true);
          return;
        }
      } else {
        value = String(fd.get('reply_val') || '').trim();
        if (!value) {
          toast('Vui lòng nhập nội dung tin nhắn Bot sẽ trả lời', true);
          return;
        }
      }

      const nextBtn = {
        id: current.id || uid('btn'),
        label,
        type,
        value,
        enabled: fd.get('enabled') === 'on',
      };

      if (isEdit) {
        draft.inlineRows[rowIdx][btnIdx] = nextBtn;
      } else if (isNewRow) {
        draft.inlineRows.push([nextBtn]);
      } else {
        draft.inlineRows[rowIdx].push(nextBtn);
      }
      closeModal();
      markDirty();
      paint();
    };
  }

  function openReplyBtnModal(rowIdx, btnIdx) {
    const isNewRow = rowIdx === null;
    const isEdit = !isNewRow && btnIdx !== null;
    const current = isEdit
      ? draft.replyRows[rowIdx][btnIdx]
      : { id: uid('r'), label: '', type: 'action', value: 'home' };

    const actionOptions = data.actions
      .map(
        (a) =>
          `<option value="${esc(a.id)}" ${
            current.type === 'action' && current.value === a.id ? 'selected' : ''
          }>${esc(a.label)}</option>`
      )
      .join('');

    openModal(
      `
      <div class="modal-header">
        <h3>${icon('keyboard')} ${isEdit ? 'Sửa phím Menu ghim' : 'Thêm phím Menu ghim'}</h3>
        <button class="icon-btn" id="rb-x" type="button">${icon('close')}</button>
      </div>
      <form id="rb-form">
        <div class="field">
          <label>Chữ hiển thị trên phím</label>
          <input type="text" name="label" value="${esc(current.label)}" placeholder="Ví dụ: Mua hàng, Nạp tiền, Hỗ trợ..." required />
        </div>
        <div class="field">
          <label>Hành động khi khách bấm phím này</label>
          <select name="type" id="rb-type">
            <option value="action" ${current.type === 'action' ? 'selected' : ''}>Mở tính năng có sẵn của Bot</option>
            <option value="reply" ${current.type === 'reply' ? 'selected' : ''}>Bot gửi tin nhắn trả lời tùy chỉnh</option>
          </select>
        </div>
        <div class="field ${current.type === 'action' ? '' : 'hidden'}" id="rb-box-action">
          <label>Chọn tính năng</label>
          <select name="action_val">${actionOptions}</select>
        </div>
        <div class="field ${current.type === 'reply' ? '' : 'hidden'}" id="rb-box-reply">
          <label>Nội dung Bot trả lời</label>
          <textarea name="reply_val" style="min-height:110px" placeholder="Nhập nội dung tin nhắn Bot sẽ gửi...">${
            current.type === 'reply' ? esc(current.value) : ''
          }</textarea>
        </div>
        <div class="btn-row" style="justify-content:flex-end;margin-top:16px">
          <button type="button" class="btn btn-secondary" id="rb-cancel">Hủy</button>
          <button type="submit" class="btn btn-primary">${icon('check')} Xác nhận</button>
        </div>
      </form>
    `,
      true
    );

    const typeSel = document.getElementById('rb-type');
    typeSel.onchange = () => {
      document.getElementById('rb-box-action').classList.toggle('hidden', typeSel.value !== 'action');
      document.getElementById('rb-box-reply').classList.toggle('hidden', typeSel.value !== 'reply');
    };
    document.getElementById('rb-x').onclick = closeModal;
    document.getElementById('rb-cancel').onclick = closeModal;
    document.getElementById('rb-form').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const type = String(fd.get('type'));
      const label = String(fd.get('label') || '').trim();
      const value = type === 'action' ? String(fd.get('action_val') || 'home') : String(fd.get('reply_val') || '').trim();
      if (type === 'reply' && !value) {
        toast('Vui lòng nhập nội dung Bot trả lời', true);
        return;
      }
      const nextBtn = { id: current.id || uid('r'), label, type, value };
      if (isEdit) draft.replyRows[rowIdx][btnIdx] = nextBtn;
      else if (isNewRow) draft.replyRows.push([nextBtn]);
      else draft.replyRows[rowIdx].push(nextBtn);
      closeModal();
      markDirty();
      paint();
    };
  }

  function openCommandModal(cmdIdx) {
    const isEdit = cmdIdx !== null;
    const current = isEdit
      ? draft.commands[cmdIdx]
      : { command: '', description: '', type: 'action', value: 'home' };

    const actionOptions = data.actions
      .map(
        (a) =>
          `<option value="${esc(a.id)}" ${
            current.type === 'action' && current.value === a.id ? 'selected' : ''
          }>${esc(a.label)}</option>`
      )
      .join('');

    openModal(
      `
      <div class="modal-header">
        <h3>${icon('menu')} ${isEdit ? 'Chỉnh sửa mục Menu lệnh' : 'Thêm mục Menu lệnh mới'}</h3>
        <button class="icon-btn" id="cm-x" type="button">${icon('close')}</button>
      </div>
      <form id="cm-form">
        <div class="field">
          <label>Tên lệnh ngắn (viết liền không dấu, chữ thường)</label>
          <input type="text" name="command" value="${esc(current.command)}" placeholder="Ví dụ: baohanh hoặc huongdan" required />
        </div>
        <div class="field">
          <label>Mô tả hiển thị trong nút Menu của khách</label>
          <input type="text" name="description" value="${esc(current.description)}" placeholder="Ví dụ: Xem chính sách bảo hành & đổi trả" required />
        </div>
        <div class="field">
          <label>Khi khách chọn mục này sẽ làm gì?</label>
          <select name="type" id="cm-type">
            <option value="action" ${current.type === 'action' ? 'selected' : ''}>Mở tính năng có sẵn của Bot</option>
            <option value="reply" ${current.type === 'reply' ? 'selected' : ''}>Bot gửi tin nhắn trả lời tùy chỉnh</option>
          </select>
        </div>
        <div class="field ${current.type === 'action' ? '' : 'hidden'}" id="cm-box-action">
          <label>Chọn tính năng</label>
          <select name="action_val">${actionOptions}</select>
        </div>
        <div class="field ${current.type === 'reply' ? '' : 'hidden'}" id="cm-box-reply">
          <label>Nội dung Bot trả lời</label>
          <textarea name="reply_val" style="min-height:110px" placeholder="Nhập nội dung Bot sẽ trả lời khi khách bấm lệnh này...">${
            current.type === 'reply' ? esc(current.value) : ''
          }</textarea>
        </div>
        <div class="btn-row" style="justify-content:flex-end;margin-top:16px">
          <button type="button" class="btn btn-secondary" id="cm-cancel">Hủy</button>
          <button type="submit" class="btn btn-primary">${icon('check')} Lưu mục lệnh</button>
        </div>
      </form>
    `,
      true
    );

    const typeSel = document.getElementById('cm-type');
    typeSel.onchange = () => {
      document.getElementById('cm-box-action').classList.toggle('hidden', typeSel.value !== 'action');
      document.getElementById('cm-box-reply').classList.toggle('hidden', typeSel.value !== 'reply');
    };
    document.getElementById('cm-x').onclick = closeModal;
    document.getElementById('cm-cancel').onclick = closeModal;
    document.getElementById('cm-form').onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const command = String(fd.get('command') || '')
        .toLowerCase()
        .replace(/^\/+/, '')
        .replace(/[^a-z0-9_]/g, '');
      const description = String(fd.get('description') || '').trim();
      const type = String(fd.get('type'));
      const value = type === 'action' ? String(fd.get('action_val') || 'home') : String(fd.get('reply_val') || '').trim();

      if (!command) {
        toast('Tên lệnh chỉ gồm chữ thường không dấu, số hoặc dấu gạch dưới', true);
        return;
      }
      if (type === 'reply' && !value) {
        toast('Vui lòng nhập nội dung Bot sẽ trả lời', true);
        return;
      }

      const nextCmd = { command, description, type, value };
      if (isEdit) draft.commands[cmdIdx] = nextCmd;
      else draft.commands.push(nextCmd);
      closeModal();
      markDirty();
      paint();
    };
  }

  function renderInlineSection() {
    const rowsHtml = draft.inlineRows
      .map(
        (row, rIdx) => `
        <div class="menu-row-card">
          <div class="menu-row-head">
            <span class="menu-row-title">
              ${icon('rows')} Hàng ${rIdx + 1} (${row.length} nút)
            </span>
            <div class="btn-row">
              ${
                rIdx > 0
                  ? `<button type="button" class="mini-icon-btn" data-row-up="${rIdx}" title="Đưa hàng lên">${icon('arrow-up')}</button>`
                  : ''
              }
              ${
                rIdx < draft.inlineRows.length - 1
                  ? `<button type="button" class="mini-icon-btn" data-row-down="${rIdx}" title="Đưa hàng xuống">${icon('arrow-down')}</button>`
                  : ''
              }
              ${
                row.length < 4
                  ? `<button type="button" class="mini-icon-btn" data-row-add="${rIdx}">${icon('plus')} Thêm nút</button>`
                  : ''
              }
              <button type="button" class="mini-icon-btn danger" data-row-del="${rIdx}" title="Xóa cả hàng">${icon('trash')}</button>
            </div>
          </div>

          <div class="menu-row-buttons">
            ${row
              .map((btn, bIdx) => {
                const metaText =
                  btn.type === 'action'
                    ? getActionLabel(data.actions, btn.value)
                    : btn.type === 'url'
                      ? 'Mở liên kết ngoài'
                      : 'Gửi tin nhắn riêng';
                const metaIcon =
                  btn.type === 'action'
                    ? 'bolt'
                    : btn.type === 'url'
                      ? 'link-out'
                      : 'chat-template';
                return `
                  <div class="menu-btn-tile ${btn.enabled === false ? 'is-disabled' : ''}">
                    <div class="menu-btn-tile-top">
                      <span class="menu-btn-label">${esc(btn.label)}</span>
                      <span class="badge ${btn.enabled === false ? 'badge-warn' : 'badge-ok'}" style="font-size:12px;padding:2px 8px">
                        ${btn.enabled === false ? 'Đang ẩn' : 'Hiện'}
                      </span>
                    </div>
                    <div class="menu-btn-meta">${icon(metaIcon)}<span>${esc(metaText)}</span></div>
                    <div class="menu-btn-actions">
                      <button type="button" class="mini-icon-btn" data-btn-edit="${rIdx}:${bIdx}">${icon('edit')} Sửa</button>
                      <button type="button" class="mini-icon-btn" data-btn-toggle="${rIdx}:${bIdx}" title="${
                        btn.enabled === false ? 'Bật hiển thị' : 'Tạm ẩn nút'
                      }">${icon(btn.enabled === false ? 'eye' : 'eye-off')}</button>
                      ${
                        bIdx > 0
                          ? `<button type="button" class="mini-icon-btn" data-btn-left="${rIdx}:${bIdx}" title="Sang trái">${icon('caret-left')}</button>`
                          : ''
                      }
                      ${
                        bIdx < row.length - 1
                          ? `<button type="button" class="mini-icon-btn" data-btn-right="${rIdx}:${bIdx}" title="Sang phải">${icon('caret-right')}</button>`
                          : ''
                      }
                      <button type="button" class="mini-icon-btn danger" data-btn-del="${rIdx}:${bIdx}" title="Xóa nút">${icon('close')}</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      )
      .join('');

    return `
      <div class="menu-builder-grid">
        <div class="panel">
          <div class="panel-title">
            <span class="panel-title-left">${icon('grid')} Bố cục các nút Menu dưới danh mục sản phẩm</span>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-inline-row">
              ${icon('plus')} Thêm hàng nút mới
            </button>
          </div>
          <p style="font-size:14.5px;color:var(--text-secondary);margin-bottom:16px">
            Sắp xếp, bật tắt hoặc tự thêm nút mở trang web, kênh nhóm và tin nhắn giới thiệu ngay dưới danh sách sản phẩm của Bot.
          </p>
          ${rowsHtml || `<div class="empty-state">${icon('grid')}<p>Chưa có hàng nút nào. Bấm "Thêm hàng nút mới" để bắt đầu.</p></div>`}
        </div>

        ${renderInlinePreview(draft, data)}
      </div>
    `;
  }

  function renderReplySection() {
    const rowsHtml = draft.replyRows
      .map(
        (row, rIdx) => `
        <div class="menu-row-card">
          <div class="menu-row-head">
            <span class="menu-row-title">${icon('rows')} Hàng phím ${rIdx + 1}</span>
            <div class="btn-row">
              ${
                row.length < 4
                  ? `<button type="button" class="mini-icon-btn" data-rrow-add="${rIdx}">${icon('plus')} Thêm phím</button>`
                  : ''
              }
              <button type="button" class="mini-icon-btn danger" data-rrow-del="${rIdx}" title="Xóa hàng">${icon('trash')}</button>
            </div>
          </div>
          <div class="menu-row-buttons">
            ${row
              .map(
                (btn, bIdx) => `
                <div class="menu-btn-tile">
                  <div class="menu-btn-label">${esc(btn.label)}</div>
                  <div class="menu-btn-meta">
                    ${icon(btn.type === 'action' ? 'bolt' : 'chat-template')}
                    <span>${esc(
                      btn.type === 'action' ? getActionLabel(data.actions, btn.value) : 'Gửi tin nhắn riêng'
                    )}</span>
                  </div>
                  <div class="menu-btn-actions">
                    <button type="button" class="mini-icon-btn" data-rbtn-edit="${rIdx}:${bIdx}">${icon('edit')} Sửa</button>
                    <button type="button" class="mini-icon-btn danger" data-rbtn-del="${rIdx}:${bIdx}" title="Xóa phím">${icon('close')}</button>
                  </div>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      `
      )
      .join('');

    return `
      <div class="menu-builder-grid">
        <div class="panel">
          <div class="panel-title">
            <span class="panel-title-left">${icon('keyboard')} Bàn phím Menu ghim dưới khung chat</span>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-reply-row">
              ${icon('plus')} Thêm hàng phím
            </button>
          </div>
          <div class="field" style="padding:14px 16px;border-radius:11px;background:var(--accent-soft);border:1px solid var(--accent-border)">
            <label style="display:flex;align-items:center;gap:12px;margin:0;cursor:pointer;color:var(--text-primary);font-size:15.5px">
              <input type="checkbox" id="toggle-reply-menu" style="width:20px;height:20px" ${
                draft.replyMenuEnabled ? 'checked' : ''
              } />
              <span>Bật bàn phím Menu ghim sẵn khi khách hàng mở Bot</span>
            </label>
          </div>
          ${rowsHtml || '<div class="empty-state"><p>Chưa có hàng phím nào.</p></div>'}
        </div>

        ${renderReplyPreview(draft)}
      </div>
    `;
  }

  function renderCommandsSection() {
    const listHtml = draft.commands
      .map(
        (cmd, idx) => `
        <div class="cmd-row-card">
          <div><span class="info-chip">/${esc(cmd.command)}</span></div>
          <div style="font-size:15px;font-weight:500">${esc(cmd.description)}</div>
          <div style="font-size:14px;color:var(--text-secondary)">
            ${
              cmd.type === 'action'
                ? `<span class="badge badge-ok">${esc(getActionLabel(data.actions, cmd.value))}</span>`
                : '<span class="badge badge-warn">Trả lời tin nhắn riêng</span>'
            }
          </div>
          <div class="btn-row">
            <button type="button" class="mini-icon-btn" data-cmd-edit="${idx}">${icon('edit')} Sửa</button>
            <button type="button" class="mini-icon-btn danger" data-cmd-del="${idx}" title="Xóa lệnh">${icon('trash')}</button>
          </div>
        </div>
      `
      )
      .join('');

    return `
      <div class="panel">
        <div class="panel-title">
          <span class="panel-title-left">${icon('menu')} Danh sách nút Menu góc trái Telegram</span>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-cmd">
              ${icon('plus')} Thêm mục Menu mới
            </button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-sync-commands">
              ${icon('send')} Lưu &amp; Đồng bộ lên Telegram ngay
            </button>
          </div>
        </div>
        <p style="font-size:14.5px;color:var(--text-secondary);margin-bottom:18px">
          Các mục bên dưới sẽ xuất hiện khi khách bấm vào nút <strong>Menu</strong> ở góc dưới bên trái khung chat Telegram. Sau khi chỉnh sửa, bấm <strong>Lưu &amp; Đồng bộ lên Telegram ngay</strong> để Bot cập nhật.
        </p>
        ${listHtml || '<div class="empty-state"><p>Chưa có lệnh Menu nào.</p></div>'}
      </div>
    `;
  }

  function paint() {
    main.innerHTML = `
      <div class="page-header">
        <h2>${pageIcon('menu')} Thiết kế Menu Bot Telegram</h2>
        <div class="btn-row">
          <span id="menu-dirty-badge" class="badge badge-warn ${dirty ? '' : 'hidden'}">Có thay đổi chưa lưu</span>
          <button type="button" class="btn btn-secondary" id="btn-reset-menu">
            ${icon('reset')} Khôi phục mặc định
          </button>
          <button type="button" class="btn btn-primary" id="btn-save-menu">
            ${icon('save')} Lưu Menu lên Bot
          </button>
        </div>
      </div>

      <div class="menu-tabs">
        <button type="button" class="menu-tab-btn ${activeSubTab === 'inline' ? 'active' : ''}" data-mtab="inline">
          ${icon('grid')}
          <span>Menu nút bấm chính</span>
        </button>
        <button type="button" class="menu-tab-btn ${activeSubTab === 'reply' ? 'active' : ''}" data-mtab="reply">
          ${icon('keyboard')}
          <span>Bàn phím Menu ghim</span>
        </button>
        <button type="button" class="menu-tab-btn ${activeSubTab === 'commands' ? 'active' : ''}" data-mtab="commands">
          ${icon('menu')}
          <span>Nút Menu lệnh góc trái (${draft.commands.length})</span>
        </button>
      </div>

      <div class="stagger-item">
        ${
          activeSubTab === 'inline'
            ? renderInlineSection()
            : activeSubTab === 'reply'
              ? renderReplySection()
              : renderCommandsSection()
        }
      </div>
    `;

    // Top bar bindings
    main.querySelectorAll('[data-mtab]').forEach((b) => {
      b.onclick = () => {
        activeSubTab = b.dataset.mtab;
        paint();
      };
    });

    document.getElementById('btn-save-menu').onclick = () =>
      saveMenu(true).catch((err) => toast(err.message, true));

    document.getElementById('btn-reset-menu').onclick = async () => {
      const ok = await confirmDialog({
        title: 'Khôi phục Menu mặc định',
        message: 'Toàn bộ bố cục nút bấm, bàn phím ghim và danh sách lệnh sẽ quay về cấu hình chuẩn ban đầu.',
        confirmLabel: 'Khôi phục ngay',
        danger: true,
      });
      if (!ok) return;
      const res = await api('/menu/reset', { method: 'POST' });
      draft = structuredClone(res.menu);
      dirty = false;
      toast('Đã khôi phục Menu mặc định');
      paint();
    };

    // Inline Menu bindings
    document.getElementById('btn-add-inline-row')?.addEventListener('click', () => {
      openInlineBtnModal(null, null);
    });

    main.querySelectorAll('[data-row-add]').forEach((b) => {
      b.onclick = () => openInlineBtnModal(Number(b.dataset.rowAdd), null);
    });

    main.querySelectorAll('[data-row-up]').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.rowUp);
        [draft.inlineRows[i - 1], draft.inlineRows[i]] = [draft.inlineRows[i], draft.inlineRows[i - 1]];
        markDirty();
        paint();
      };
    });

    main.querySelectorAll('[data-row-down]').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.rowDown);
        [draft.inlineRows[i], draft.inlineRows[i + 1]] = [draft.inlineRows[i + 1], draft.inlineRows[i]];
        markDirty();
        paint();
      };
    });

    main.querySelectorAll('[data-row-del]').forEach((b) => {
      b.onclick = () => {
        draft.inlineRows.splice(Number(b.dataset.rowDel), 1);
        markDirty();
        paint();
      };
    });

    main.querySelectorAll('[data-btn-edit]').forEach((b) => {
      b.onclick = () => {
        const [r, c] = b.dataset.btnEdit.split(':').map(Number);
        openInlineBtnModal(r, c);
      };
    });

    main.querySelectorAll('[data-btn-toggle]').forEach((b) => {
      b.onclick = () => {
        const [r, c] = b.dataset.btnToggle.split(':').map(Number);
        draft.inlineRows[r][c].enabled = draft.inlineRows[r][c].enabled === false;
        markDirty();
        paint();
      };
    });

    main.querySelectorAll('[data-btn-left]').forEach((b) => {
      b.onclick = () => {
        const [r, c] = b.dataset.btnLeft.split(':').map(Number);
        const row = draft.inlineRows[r];
        [row[c - 1], row[c]] = [row[c], row[c - 1]];
        markDirty();
        paint();
      };
    });

    main.querySelectorAll('[data-btn-right]').forEach((b) => {
      b.onclick = () => {
        const [r, c] = b.dataset.btnRight.split(':').map(Number);
        const row = draft.inlineRows[r];
        [row[c], row[c + 1]] = [row[c + 1], row[c]];
        markDirty();
        paint();
      };
    });

    main.querySelectorAll('[data-btn-del]').forEach((b) => {
      b.onclick = () => {
        const [r, c] = b.dataset.btnDel.split(':').map(Number);
        draft.inlineRows[r].splice(c, 1);
        if (draft.inlineRows[r].length === 0) draft.inlineRows.splice(r, 1);
        markDirty();
        paint();
      };
    });

    // Reply Keyboard bindings
    document.getElementById('toggle-reply-menu')?.addEventListener('change', (e) => {
      draft.replyMenuEnabled = e.target.checked;
      markDirty();
      paint();
    });

    document.getElementById('btn-add-reply-row')?.addEventListener('click', () => {
      openReplyBtnModal(null, null);
    });

    main.querySelectorAll('[data-rrow-add]').forEach((b) => {
      b.onclick = () => openReplyBtnModal(Number(b.dataset.rrowAdd), null);
    });

    main.querySelectorAll('[data-rrow-del]').forEach((b) => {
      b.onclick = () => {
        draft.replyRows.splice(Number(b.dataset.rrowDel), 1);
        markDirty();
        paint();
      };
    });

    main.querySelectorAll('[data-rbtn-edit]').forEach((b) => {
      b.onclick = () => {
        const [r, c] = b.dataset.rbtnEdit.split(':').map(Number);
        openReplyBtnModal(r, c);
      };
    });

    main.querySelectorAll('[data-rbtn-del]').forEach((b) => {
      b.onclick = () => {
        const [r, c] = b.dataset.rbtnDel.split(':').map(Number);
        draft.replyRows[r].splice(c, 1);
        if (draft.replyRows[r].length === 0) draft.replyRows.splice(r, 1);
        markDirty();
        paint();
      };
    });

    // Commands bindings
    document.getElementById('btn-add-cmd')?.addEventListener('click', () => openCommandModal(null));

    main.querySelectorAll('[data-cmd-edit]').forEach((b) => {
      b.onclick = () => openCommandModal(Number(b.dataset.cmdEdit));
    });

    main.querySelectorAll('[data-cmd-del]').forEach((b) => {
      b.onclick = () => {
        draft.commands.splice(Number(b.dataset.cmdDel), 1);
        markDirty();
        paint();
      };
    });

    document.getElementById('btn-sync-commands')?.addEventListener('click', async () => {
      try {
        await saveMenu(false);
        const res = await api('/menu/sync-commands', { method: 'POST' });
        toast(`Đã lưu và đồng bộ ${res.syncedCount} mục lên nút Menu góc trái Telegram`);
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  paint();
}
