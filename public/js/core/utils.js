export function vnd(n) {
  return `${Math.trunc(Number(n || 0)).toLocaleString('vi-VN')}đ`;
}

export function fmtDate(sec) {
  if (!sec) return '-';
  return new Date(sec * 1000).toLocaleString('vi-VN');
}

export function fmtAgo(sec) {
  if (!sec) return '';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - sec);
  if (diff < 60) return `${diff} giây trước`;
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  return `${Math.floor(diff / 86400)} ngày trước`;
}

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function copyChip(val) {
  const safe = esc(val);
  return `<span class="info-chip clickable" data-copy-val="${safe}" title="Bấm để sao chép">${safe}</span>`;
}

export function parseTiersArray(raw) {
  if (!raw || !String(raw).trim()) return [];
  const trimmed = String(raw).trim();
  try {
    if (trimmed.startsWith('[')) return JSON.parse(trimmed);
  } catch {
    // fallback shorthand
  }
  const out = [];
  for (const part of trimmed.split(/[,\n]+/)) {
    const [q, p] = part.split(':').map((x) => x.trim());
    if (Number(q) > 1 && Number(p) >= 0) out.push({ minQty: Number(q), unitPrice: Number(p) });
  }
  return out;
}

export function animateCounter(el, target, formatter = (v) => v.toLocaleString('vi-VN')) {
  if (!el) return;
  const end = Number(target || 0);
  if (end === 0) {
    el.textContent = formatter(0);
    return;
  }
  const duration = 240;
  const startTime = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatter(Math.round(end * eased));
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

export function initGlobalInteractions(onCopyToast) {
  document.addEventListener('click', (e) => {
    const chip = e.target.closest?.('[data-copy-val]');
    if (!chip) return;
    navigator.clipboard?.writeText(chip.dataset.copyVal);
    onCopyToast(`Đã sao chép: ${chip.dataset.copyVal}`);
  });
}
