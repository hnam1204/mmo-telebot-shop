import { icon } from './icons.js';
import { esc } from './utils.js';

export async function loadHtmlPartial(url, mountId) {
  const res = await fetch(url);
  const html = await res.text();
  const target = document.getElementById(mountId);
  if (target) target.innerHTML = html;
}

export function toast(msg, isErr = false) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const item = document.createElement('div');
  item.className = `toast-item ${isErr ? 'toast-err' : ''}`;
  item.innerHTML = `
    ${icon(isErr ? 'warning' : 'check-circle')}
    <span>${esc(msg)}</span>
    <span class="toast-progress"></span>
  `;
  container.appendChild(item);
  setTimeout(() => {
    item.style.opacity = '0';
    item.style.transform = 'translateX(18px)';
    item.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    setTimeout(() => item.remove(), 260);
  }, 3200);
}

export function openModal(html, compact = false) {
  const box = document.getElementById('modal-box');
  box.className = `modal-box ${compact ? 'compact' : ''}`;
  box.innerHTML = html;
  document.getElementById('modal-backdrop').classList.remove('hidden');
}

export function closeModal() {
  document.getElementById('modal-backdrop')?.classList.add('hidden');
}

export function initModalListeners() {
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

export function confirmDialog({ title, message, confirmLabel = 'Xác nhận', danger = false }) {
  return new Promise((resolve) => {
    openModal(
      `
      <div class="modal-header">
        <h3>${icon(danger ? 'warning' : 'question')} ${esc(title)}</h3>
        <button class="icon-btn" id="dlg-x" type="button">${icon('close')}</button>
      </div>
      <p style="color:var(--text-secondary);margin-bottom:22px;font-size:15.5px">${esc(message)}</p>
      <div class="btn-row" style="justify-content:flex-end">
        <button class="btn btn-secondary" id="dlg-cancel" type="button">Hủy bỏ</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="dlg-ok" type="button">${esc(
          confirmLabel
        )}</button>
      </div>
    `,
      true
    );
    const done = (val) => {
      closeModal();
      resolve(val);
    };
    document.getElementById('dlg-x').onclick = () => done(false);
    document.getElementById('dlg-cancel').onclick = () => done(false);
    document.getElementById('dlg-ok').onclick = () => done(true);
  });
}

export function promptDialog({ title, fields, submitLabel = 'Xác nhận' }) {
  return new Promise((resolve) => {
    openModal(
      `
      <div class="modal-header">
        <h3>${icon('edit')} ${esc(title)}</h3>
        <button class="icon-btn" id="pdlg-x" type="button">${icon('close')}</button>
      </div>
      <form id="pdlg-form">
        ${fields
          .map(
            (f) => `<div class="field">
            <label>${esc(f.label)}</label>
            ${
              f.type === 'textarea'
                ? `<textarea name="${esc(f.name)}" placeholder="${esc(f.placeholder || '')}" ${
                    f.required ? 'required' : ''
                  }>${esc(f.defaultValue || '')}</textarea>`
                : `<input type="${esc(f.type || 'text')}" name="${esc(f.name)}" value="${esc(
                    f.defaultValue || ''
                  )}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} />`
            }
          </div>`
          )
          .join('')}
        <div class="btn-row" style="justify-content:flex-end;margin-top:18px">
          <button class="btn btn-secondary" id="pdlg-cancel" type="button">Hủy</button>
          <button class="btn btn-primary" type="submit">${esc(submitLabel)}</button>
        </div>
      </form>
    `,
      true
    );
    document.getElementById('pdlg-x').onclick = () => {
      closeModal();
      resolve(null);
    };
    document.getElementById('pdlg-cancel').onclick = () => {
      closeModal();
      resolve(null);
    };
    document.getElementById('pdlg-form').onsubmit = (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(e.target).entries());
      closeModal();
      resolve(values);
    };
  });
}

export function renderSkeleton(type = 'table') {
  if (type === 'dashboard') {
    return `
      <div class="kpi-grid">
        ${Array(4)
          .fill(0)
          .map(() => '<div class="kpi-card"><div class="skeleton" style="height:92px"></div></div>')
          .join('')}
      </div>
      <div class="grid-2">
        <div class="panel"><div class="skeleton" style="height:220px"></div></div>
        <div class="panel"><div class="skeleton" style="height:220px"></div></div>
      </div>
    `;
  }
  return `
    <div class="panel">
      <div class="skeleton" style="height:40px;width:280px;margin-bottom:18px"></div>
      <div class="skeleton" style="height:50px;margin-bottom:12px"></div>
      <div class="skeleton" style="height:50px;margin-bottom:12px"></div>
      <div class="skeleton" style="height:50px"></div>
    </div>
  `;
}

export function syncBadges(totals) {
  const depBadge = document.getElementById('badge-unmatched');
  if (depBadge) {
    if ((totals?.unmatched_deposits || 0) > 0) {
      depBadge.textContent = totals.unmatched_deposits;
      depBadge.classList.remove('hidden');
    } else {
      depBadge.classList.add('hidden');
    }
  }

  const tkBadge = document.getElementById('badge-tickets');
  if (tkBadge) {
    if ((totals?.open_tickets || 0) > 0) {
      tkBadge.textContent = totals.open_tickets;
      tkBadge.classList.remove('hidden');
    } else {
      tkBadge.classList.add('hidden');
    }
  }
}
