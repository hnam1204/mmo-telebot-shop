import { api } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { state } from '../core/state.js';
import { toast } from '../core/ui.js';
import { esc } from '../core/utils.js';

const TEMPLATE_GROUPS = [
  { id: 'shop', label: 'Cửa hàng & Mua hàng' },
  { id: 'wallet', label: 'Ví & Nạp tiền' },
  { id: 'support', label: 'Đơn hàng & Bảo hành' },
  { id: 'system', label: 'Hệ thống & Cảnh báo' },
];

function deserializeToVisualHtml(rawText) {
  let html = esc(rawText || '');
  html = html.replace(/\{\{([^}]+)\}\}/g, (_, label) => {
    const cleanLabel = label.trim();
    return `<span class="smart-tag" contenteditable="false" data-token="{{${cleanLabel}}}">${cleanLabel}</span>`;
  });
  html = html.replace(/`([^`\n]+)`/g, '<span class="copy-mark">$1</span>');
  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\n/g, '<br>');
  return html;
}

function serializeVisualEditor(rootEl) {
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').replace(/\u00a0/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';

    if (node.classList?.contains('smart-tag') && node.dataset?.token) {
      return node.dataset.token;
    }

    let inner = '';
    for (const child of node.childNodes) {
      inner += walk(child);
    }

    if (node.classList?.contains('copy-mark')) return inner ? `\`${inner}\`` : '';
    if (tag === 'strong' || tag === 'b') return inner ? `**${inner}**` : '';
    if (tag === 'div' || tag === 'p') return `\n${inner}`;
    return inner;
  }

  let out = '';
  for (const child of rootEl.childNodes) {
    out += walk(child);
  }
  return out.replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n').trim();
}

function renderTelegramPreviewHtml(serializedText, variables) {
  let text = esc(serializedText || '');
  for (const v of variables || []) {
    const escapedToken = esc(v.token).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(escapedToken, 'g'), esc(v.sample));
  }
  text = text
    .replace(/`([^`\n]+)`/g, '<span class="tg-copy-chip">$1</span>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  return text;
}

export async function renderTemplates(main) {
  const [tplRes, setRes] = await Promise.all([api('/templates'), api('/settings')]);
  state.templates = tplRes.templates;
  const s = setRes.settings;

  const activeTpl =
    state.templates.find((t) => t.key === state.selectedTemplateKey) || state.templates[0];
  state.selectedTemplateKey = activeTpl.key;

  const sidebarHtml = TEMPLATE_GROUPS.map((grp) => {
    const items = state.templates.filter((t) => t.group === grp.id);
    if (items.length === 0) return '';
    return `
      <div class="tpl-group-title">${esc(grp.label)}</div>
      ${items
        .map(
          (t) => `<button
            type="button"
            class="tpl-item-btn ${t.key === activeTpl.key ? 'active' : ''}"
            data-pick-tpl="${esc(t.key)}"
          >
            <span>${esc(t.title)}</span>
            ${t.isCustomized ? '<span class="tpl-dot" title="Đã chỉnh sửa"></span>' : ''}
          </button>`
        )
        .join('')}
    `;
  }).join('');

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('chat-template')} Nội dung trả lời khách &amp; Nút bấm Bot</h2>
      <div class="btn-row">
        <button class="btn btn-primary" id="btn-goto-menu-builder" type="button">
          ${icon('menu')}<span>Mở trình thiết kế Menu Bot</span>
        </button>
      </div>
    </div>

    <div class="panel stagger-item">
      <div class="panel-title">
        <span class="panel-title-left">${icon('keyboard')} Sửa nhanh tên các nút cơ bản</span>
      </div>
      <form id="btn-labels-form">
        <div class="form-grid">
          <div class="field"><label>Nút Ví của tôi</label><input type="text" name="btn_wallet" value="${esc(s.btn_wallet)}" /></div>
          <div class="field"><label>Nút Nạp tiền ngân hàng</label><input type="text" name="btn_deposit_vn" value="${esc(s.btn_deposit_vn)}" /></div>
          <div class="field"><label>Nút Đơn hàng gần đây</label><input type="text" name="btn_orders" value="${esc(s.btn_orders)}" /></div>
          <div class="field"><label>Nút Đổi ngôn ngữ</label><input type="text" name="btn_lang" value="${esc(s.btn_lang)}" /></div>
          <div class="field"><label>Nút Liên hệ Admin</label><input type="text" name="btn_contact_admin" value="${esc(s.btn_contact_admin)}" /></div>
          <div class="field"><label>Nút Điểm danh</label><input type="text" name="btn_checkin" value="${esc(s.btn_checkin)}" /></div>
          <div class="field"><label>Nút Kênh Thông báo</label><input type="text" name="btn_channel" value="${esc(s.btn_channel)}" /></div>
          <div class="field"><label>Nút Quay lại</label><input type="text" name="btn_back" value="${esc(s.btn_back)}" /></div>
        </div>
        <button type="submit" class="btn btn-primary">${icon('save')} Lưu tên các nút bấm</button>
      </form>
    </div>

    <div class="tpl-studio stagger-item">
      <div class="tpl-list-card">${sidebarHtml}</div>

      <div class="tpl-editor-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin-bottom:16px;flex-wrap:wrap">
          <div>
            <h3 style="font-size:19px;font-weight:700;margin-bottom:5px">${esc(activeTpl.title)}</h3>
            <p style="font-size:14.5px;color:var(--text-secondary)">${esc(activeTpl.description)}</p>
          </div>
          <div class="btn-row">
            <button class="btn btn-secondary btn-sm" id="btn-reset-active-tpl" type="button">
              ${icon('reset')} Về mặc định
            </button>
            <button class="btn btn-primary btn-sm" id="btn-save-active-tpl" type="button">
              ${icon('save')} Lưu nội dung này
            </button>
          </div>
        </div>

        <div class="tpl-toolbar">
          <button type="button" class="tpl-tool-btn" id="tool-bold">
            ${icon('bold')} In đậm chữ đang chọn
          </button>
          <button type="button" class="tpl-tool-btn" id="tool-copy">
            ${icon('copy')} Tạo khung chạm copy
          </button>
          <button type="button" class="tpl-tool-btn" id="tool-hr">
            ${icon('minus')} Thêm đường kẻ
          </button>
        </div>

        <div id="visual-tpl-editor" class="visual-editor" contenteditable="true" spellcheck="false"></div>

        ${
          activeTpl.variables.length > 0
            ? `<div class="tpl-vars-box">
                <div class="tpl-vars-label">
                  ${icon('wand')}
                  <span>Bấm vào thẻ bên dưới để chèn thông tin tự động (Bot tự điền số liệu thật của khách):</span>
                </div>
                <div>
                  ${activeTpl.variables
                    .map(
                      (v) => `<button type="button" class="var-pill-btn" data-pill-label="${esc(v.label)}" data-pill-token="${esc(
                        v.token
                      )}">
                        ${icon('plus')} ${esc(v.label)}
                      </button>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }

        <div class="tg-preview-shell">
          <div class="tg-preview-head">
            <span>${icon('telegram')} Xem trước tin nhắn khách hàng nhận trên Telegram</span>
            <span>Cập nhật trực tiếp</span>
          </div>
          <div class="tg-bubble">
            <div id="tg-live-preview"></div>
            <div class="tg-bubble-time">14:05</div>
          </div>
        </div>
      </div>
    </div>
  `;

  const editor = document.getElementById('visual-tpl-editor');
  const previewEl = document.getElementById('tg-live-preview');

  editor.innerHTML = deserializeToVisualHtml(activeTpl.content);

  function updatePreview() {
    const serialized = serializeVisualEditor(editor);
    previewEl.innerHTML = renderTelegramPreviewHtml(serialized, activeTpl.variables);
  }
  updatePreview();
  editor.addEventListener('input', updatePreview);

  function insertNodeAtCaret(node) {
    editor.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editor.contains(sel.anchorNode)) {
      editor.appendChild(node);
      editor.appendChild(document.createTextNode(' '));
    } else {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(node);
      const space = document.createTextNode(' ');
      node.after(space);
      range.setStartAfter(space);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    updatePreview();
  }

  document.getElementById('tool-bold').onclick = () => {
    editor.focus();
    document.execCommand('bold');
    updatePreview();
  };

  document.getElementById('tool-copy').onclick = () => {
    editor.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && editor.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      const span = document.createElement('span');
      span.className = 'copy-mark';
      span.appendChild(range.extractContents());
      range.insertNode(span);
      range.setStartAfter(span);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      updatePreview();
    } else {
      toast('Hãy bôi đen đoạn chữ hoặc thẻ muốn khách chạm copy trước');
    }
  };

  document.getElementById('tool-hr').onclick = () => {
    const frag = document.createDocumentFragment();
    frag.appendChild(document.createElement('br'));
    frag.appendChild(document.createTextNode('────────────────────'));
    frag.appendChild(document.createElement('br'));
    insertNodeAtCaret(frag);
  };

  main.querySelectorAll('[data-pill-token]').forEach((btn) => {
    btn.onclick = () => {
      const pill = document.createElement('span');
      pill.className = 'smart-tag';
      pill.setAttribute('contenteditable', 'false');
      pill.dataset.token = btn.dataset.pillToken;
      pill.textContent = btn.dataset.pillLabel;
      insertNodeAtCaret(pill);
    };
  });

  main.querySelectorAll('[data-pick-tpl]').forEach((btn) => {
    btn.onclick = () => {
      state.selectedTemplateKey = btn.dataset.pickTpl;
      renderTemplates(main);
    };
  });

  document.getElementById('btn-goto-menu-builder').onclick = () => {
    document.querySelector('.sidebar-nav .nav-btn[data-tab="menu"]')?.click();
  };

  document.getElementById('btn-labels-form').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    await api('/settings', { method: 'PUT', body: JSON.stringify(body) });
    toast('Đã lưu tên các nút bấm lên Bot');
  };

  document.getElementById('btn-save-active-tpl').onclick = async () => {
    const serialized = serializeVisualEditor(editor);
    try {
      await api(`/templates/${activeTpl.key}`, {
        method: 'PUT',
        body: JSON.stringify({ content: serialized }),
      });
      toast(`Đã lưu nội dung "${activeTpl.title}"`);
      renderTemplates(main);
    } catch (err) {
      toast(err.message, true);
    }
  };

  document.getElementById('btn-reset-active-tpl').onclick = async () => {
    await api(`/templates/${activeTpl.key}/reset`, { method: 'POST' });
    toast('Đã khôi phục nội dung mặc định');
    renderTemplates(main);
  };
}
