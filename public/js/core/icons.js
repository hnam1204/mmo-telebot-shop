/* ============================================================================
   COMMERCIAL DUAL-TONE SVG ICON REGISTRY (ZERO EXTERNAL CDN, 0MS RENDER)
   ============================================================================ */
const ICON_PATHS = {
  brand:
    '<rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" opacity="0.18"/><path d="M7.5 16V8.5l4.5 4 4.5-4V16" stroke="currentColor" stroke-width="2.1"/><circle cx="12" cy="17.5" r="1.2" fill="currentColor"/>',
  dashboard:
    '<rect x="3" y="3" width="8" height="9" rx="2.2" fill="currentColor" opacity="0.22" stroke="currentColor"/><rect x="13" y="3" width="8" height="6" rx="2.2" stroke="currentColor"/><rect x="13" y="11" width="8" height="10" rx="2.2" fill="currentColor" opacity="0.22" stroke="currentColor"/><rect x="3" y="14" width="8" height="7" rx="2.2" stroke="currentColor"/>',
  package:
    '<path d="M12 2.8 20 7.2v9.6L12 21.2 4 16.8V7.2L12 2.8Z" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M12 21.2V12M20 7.2 12 12 4 7.2M16 5 8 9.5" stroke="currentColor"/>',
  orders:
    '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h11A1.5 1.5 0 0 1 19 4.5v16l-2.3-1.6-2.3 1.6L12 18.9l-2.4 1.6-2.3-1.6L5 20.5v-16Z" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M8.5 8h7M8.5 12h7M8.5 15.5h4" stroke="currentColor"/>',
  bank:
    '<path d="M3.5 9.5 12 4l8.5 5.5H3.5Z" fill="currentColor" opacity="0.22" stroke="currentColor"/><path d="M5.5 10v7.5M9.8 10v7.5M14.2 10v7.5M18.5 10v7.5M3.5 19.5h17" stroke="currentColor"/>',
  menu:
    '<rect x="3" y="4" width="18" height="16" rx="3" fill="currentColor" opacity="0.15" stroke="currentColor"/><path d="M7.5 9h9M7.5 12.5h9M7.5 16h6" stroke="currentColor"/>',
  'chat-template':
    '<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h10a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 17 17H9.5L5 20.5V17h-.5A2.5 2.5 0 0 1 4.5 14.5v-9Z" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M8.5 8.5h7M8.5 12h4.5" stroke="currentColor"/>',
  promo:
    '<path d="M4 8.5A2 2 0 0 1 6 6.5h12a2 2 0 0 1 2 2v1.8a1.7 1.7 0 0 0 0 3.4v1.8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.8a1.7 1.7 0 0 0 0-3.4V8.5Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M9.5 14.5 14.5 9.5" stroke="currentColor"/><circle cx="9.7" cy="9.7" r="1" fill="currentColor"/><circle cx="14.3" cy="14.3" r="1" fill="currentColor"/>',
  support:
    '<path d="M4 11a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v1.5a6.5 6.5 0 0 1-6.5 6.5H10l-4.5 2.5V17A6.9 6.9 0 0 1 4 12.5V11Z" fill="currentColor" opacity="0.18" stroke="currentColor"/><circle cx="9" cy="11.5" r="1.1" fill="currentColor"/><circle cx="12.5" cy="11.5" r="1.1" fill="currentColor"/><circle cx="16" cy="11.5" r="1.1" fill="currentColor"/>',
  users:
    '<circle cx="9.5" cy="8.2" r="3.4" fill="currentColor" opacity="0.22" stroke="currentColor"/><path d="M3.5 19.2c.6-3.2 3-5.2 6-5.2s5.4 2 6 5.2" stroke="currentColor"/><circle cx="16.8" cy="9.2" r="2.4" stroke="currentColor"/><path d="M16.5 14.5c2.2.3 3.7 1.9 4.2 4.4" stroke="currentColor"/>',
  settings:
    '<circle cx="12" cy="12" r="3.2" fill="currentColor" opacity="0.24" stroke="currentColor"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" stroke="currentColor"/>',
  sidebar:
    '<rect x="3" y="4" width="18" height="16" rx="3" fill="currentColor" opacity="0.14" stroke="currentColor"/><path d="M9 4v16" stroke="currentColor"/>',
  logout:
    '<path d="M9 20H5.8A1.8 1.8 0 0 1 4 18.2V5.8A1.8 1.8 0 0 1 5.8 4H9" stroke="currentColor"/><path d="M15.5 16.5 20 12l-4.5-4.5M20 12H9.5" stroke="currentColor"/>',
  login:
    '<path d="M15 4h3.2A1.8 1.8 0 0 1 20 5.8v12.4a1.8 1.8 0 0 1-1.8 1.8H15" stroke="currentColor"/><path d="M10.5 16.5 15 12l-4.5-4.5M15 12H4" stroke="currentColor"/>',

  revenue:
    '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M14.8 9.2c0-1.2-1.2-2-2.8-2s-2.8.8-2.8 2c0 2.5 5.6 1.3 5.6 4.2 0 1.3-1.2 2.2-2.8 2.2s-2.9-.8-2.9-2.1M12 5.8v1.4M12 15.6v2.6" stroke="currentColor"/>',
  wallet:
    '<rect x="3" y="5.5" width="18" height="13.5" rx="3" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M15.5 10.5h5.5v4h-5.5a2 2 0 1 1 0-4Z" fill="currentColor" opacity="0.24" stroke="currentColor"/><circle cx="15.8" cy="12.5" r="0.9" fill="currentColor"/>',
  bag:
    '<path d="M6 8h12l1 11.5a2 2 0 0 1-2 2.2H7a2 2 0 0 1-2-2.2L6 8Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M9 8V6.2a3 3 0 0 1 6 0V8" stroke="currentColor"/>',
  'arrow-in':
    '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M15.5 8.5 8.5 15.5M8.5 10.5v5h5" stroke="currentColor"/>',
  tag:
    '<path d="M3.5 11.4V5.5a2 2 0 0 1 2-2h5.9a2 2 0 0 1 1.4.6l7.1 7.1a2 2 0 0 1 0 2.8l-5.9 5.9a2 2 0 0 1-2.8 0l-7.1-7.1a2 2 0 0 1-.6-1.4Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><circle cx="8.2" cy="8.2" r="1.2" fill="currentColor"/>',
  gift:
    '<rect x="4" y="10" width="16" height="10.5" rx="2" fill="currentColor" opacity="0.18" stroke="currentColor"/><rect x="3" y="6.5" width="18" height="3.5" rx="1.2" stroke="currentColor"/><path d="M12 6.5v14M12 6.5C10.8 4 8 3.5 7.5 5.2c-.4 1.3 1.7 1.3 4.5 1.3ZM12 6.5c1.2-2.5 4-3 4.5-1.3.4 1.3-1.7 1.3-4.5 1.3Z" stroke="currentColor"/>',
  trend:
    '<path d="M3.5 17.5 9.5 11.5l4 4L20.5 7.5" stroke="currentColor" stroke-width="2"/><path d="M15.5 7.5h5v5" stroke="currentColor" stroke-width="2"/><path d="M3.5 19.5h17" stroke="currentColor" opacity="0.35"/>',
  database:
    '<ellipse cx="12" cy="6" rx="7.5" ry="3" fill="currentColor" opacity="0.24" stroke="currentColor"/><path d="M4.5 6v12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6" stroke="currentColor"/><path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3" stroke="currentColor"/>',
  folder:
    '<path d="M3.5 6.5A2 2 0 0 1 5.5 4.5h4.2l2 2.2h6.8a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11Z" fill="currentColor" opacity="0.2" stroke="currentColor"/>',
  'shield-plus':
    '<path d="M12 3 5 5.8v5.5c0 4.6 3 8.1 7 9.7 4-1.6 7-5.1 7-9.7V5.8L12 3Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M12 8.8v5.4M9.3 11.5h5.4" stroke="currentColor"/>',
  'shield-check':
    '<path d="M12 3 5 5.8v5.5c0 4.6 3 8.1 7 9.7 4-1.6 7-5.1 7-9.7V5.8L12 3Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="m9.2 12 2 2 3.8-4" stroke="currentColor"/>',
  telegram:
    '<path d="M20.6 4.4 3.4 11.1c-.9.4-.9 1.6.1 1.9l4.2 1.4 1.6 5c.3.9 1.4 1.1 2 .4l2.4-2.5 4.4 3.2c.8.6 1.9.1 2.1-.8l2.5-13.5c.2-1-.8-1.9-2.1-1.8Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M8 14.3 19.5 6.2" stroke="currentColor"/>',
  megaphone:
    '<path d="M19 5.5v13l-9-3.5H5.5a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2H10l9-3.5Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M7.5 15v4a1.5 1.5 0 0 0 3 0v-2.8" stroke="currentColor"/>',

  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.1"/>',
  'plus-circle':
    '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M12 8.2v7.6M8.2 12h7.6" stroke="currentColor"/>',
  edit:
    '<path d="m14.8 5.2 4 4L9 19H5v-4l9.8-9.8Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M13 7l4 4" stroke="currentColor"/>',
  trash:
    '<path d="M4.5 7h15M9.5 4h5M7 7l.8 12a2 2 0 0 0 2 1.8h4.4a2 2 0 0 0 2-1.8L17 7" stroke="currentColor"/><path d="M10 11v5.5M14 11v5.5" stroke="currentColor"/>',
  eye:
    '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" fill="currentColor" opacity="0.14" stroke="currentColor"/><circle cx="12" cy="12" r="2.8" fill="currentColor" opacity="0.3" stroke="currentColor"/>',
  'eye-off':
    '<path d="M3.5 3.5 20.5 20.5M10.4 6.2A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.1 3.9M6.3 7.7A16.7 16.7 0 0 0 2.5 12s3.5 6 9.5 6c1.5 0 2.8-.3 4-.9" stroke="currentColor"/>',
  upload:
    '<path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9" stroke="currentColor"/><path d="M4.5 16v2.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V16" stroke="currentColor"/>',
  download:
    '<path d="M12 4.5v11M7.5 11.5 12 16l4.5-4.5" stroke="currentColor"/><path d="M4.5 16v2.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V16" stroke="currentColor"/>',
  'file-up':
    '<path d="M6.5 3.5h7.2L18.5 8v11a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5Z" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M12 16v-5.5M9.5 13 12 10.5 14.5 13" stroke="currentColor"/>',
  save:
    '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h9.6L20 6.9V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 19V4.5Z" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M8.5 3v5h7V3M8 20.5v-6.5h8v6.5" stroke="currentColor"/>',
  copy:
    '<rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" stroke="currentColor"/>',
  search:
    '<circle cx="11" cy="11" r="6.8" fill="currentColor" opacity="0.12" stroke="currentColor"/><path d="m16.2 16.2 4.3 4.3" stroke="currentColor" stroke-width="2"/>',
  refresh:
    '<path d="M20 11a8 8 0 1 0 1.4 4.5" stroke="currentColor"/><path d="M20 5v6h-6" stroke="currentColor"/>',
  reset:
    '<path d="M4 11a8 8 0 1 1 2.2 5.6" stroke="currentColor"/><path d="M4 5.5V11h5.5" stroke="currentColor"/>',
  send:
    '<path d="M20.5 4 3.5 10.8l6.7 2.5 2.5 6.7L20.5 4Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M10.2 13.3 20.5 4" stroke="currentColor"/>',
  close: '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.1"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.1"/>',
  checks: '<path d="m3 12.5 4 4L15 8.5M10.5 16.5l1.5 1.5L21 9" stroke="currentColor"/>',
  'check-circle':
    '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="m8.5 12.2 2.4 2.4 4.8-5" stroke="currentColor"/>',
  warning:
    '<path d="M10.5 4.4a1.7 1.7 0 0 1 3 0l7.3 13A1.7 1.7 0 0 1 19.3 20H4.7a1.7 1.7 0 0 1-1.5-2.6l7.3-13Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M12 9.5v4" stroke="currentColor"/><circle cx="12" cy="16.5" r="1" fill="currentColor"/>',
  question:
    '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.7 1.1c0 1.6-2.3 2-2.3 3.2" stroke="currentColor"/><circle cx="12" cy="16.8" r="1" fill="currentColor"/>',
  key:
    '<circle cx="8.5" cy="14" r="4" fill="currentColor" opacity="0.22" stroke="currentColor"/><path d="M11.6 11.2 19 4m-2.8 2.8 2.3 2.3M14 9l2 2" stroke="currentColor"/>',
  lock:
    '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" stroke="currentColor"/><circle cx="12" cy="15.2" r="1.2" fill="currentColor"/>',
  bolt:
    '<path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12L13 3Z" fill="currentColor" opacity="0.24" stroke="currentColor"/>',
  'link-out':
    '<path d="M14 4.5h5.5V10M19.5 4.5 11 13" stroke="currentColor"/><path d="M18.5 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2h4" stroke="currentColor"/>',
  broom:
    '<path d="m18.5 4.5-6.5 6.5M9.5 10.5l4 4-4.5 5.5c-2.2-.3-4.2-2.3-4.5-4.5l5-5Z" fill="currentColor" opacity="0.2" stroke="currentColor"/>',
  history:
    '<circle cx="12" cy="12" r="8.5" fill="currentColor" opacity="0.14" stroke="currentColor"/><path d="M12 7.8v4.5l3 2" stroke="currentColor"/>',
  plug:
    '<path d="M9 3.5v4M15 3.5v4M6.5 7.5h11v3.2a5.5 5.5 0 0 1-11 0V7.5Z" fill="currentColor" opacity="0.2" stroke="currentColor"/><path d="M12 16.2v4.3" stroke="currentColor"/>',
  activity:
    '<path d="M3.5 12h4l2.3-6 4.4 12 2.3-6h4" stroke="currentColor" stroke-width="2"/>',
  grid:
    '<rect x="4" y="4" width="6.8" height="6.8" rx="1.8" fill="currentColor" opacity="0.22" stroke="currentColor"/><rect x="13.2" y="4" width="6.8" height="6.8" rx="1.8" stroke="currentColor"/><rect x="4" y="13.2" width="6.8" height="6.8" rx="1.8" stroke="currentColor"/><rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.8" fill="currentColor" opacity="0.22" stroke="currentColor"/>',
  rows:
    '<rect x="3.5" y="4.5" width="17" height="6" rx="1.8" fill="currentColor" opacity="0.2" stroke="currentColor"/><rect x="3.5" y="13.5" width="17" height="6" rx="1.8" stroke="currentColor"/>',
  keyboard:
    '<rect x="3" y="5.5" width="18" height="13" rx="2.5" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M7 9.5h1.5M11.2 9.5h1.6M15.5 9.5H17M7 13h1.5M11.2 13h1.6M15.5 13H17M8 16h8" stroke="currentColor"/>',
  wand:
    '<path d="m4.5 19.5 10.5-10.5 4.5-4.5-4.5 4.5" stroke="currentColor" stroke-width="2"/><path d="M15 4v2.5M18.8 7.8H21M9 5.2v2M7.2 7h2" stroke="currentColor"/>',
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7V5Zm0 7h7a3.5 3.5 0 0 1 0 7H7v-7Z" stroke="currentColor" stroke-width="2.1"/>',
  minus: '<path d="M5 12h14" stroke="currentColor" stroke-width="2.1"/>',
  'arrow-up': '<path d="M12 18V6M7 11l5-5 5 5" stroke="currentColor" stroke-width="2"/>',
  'arrow-down': '<path d="M12 6v12M7 13l5 5 5-5" stroke="currentColor" stroke-width="2"/>',
  'caret-left': '<path d="m14.5 6.5-5.5 5.5 5.5 5.5" stroke="currentColor" stroke-width="2"/>',
  'caret-right': '<path d="m9.5 6.5 5.5 5.5-5.5 5.5" stroke="currentColor" stroke-width="2"/>',
  moon:
    '<path d="M19.5 14.5A7.8 7.8 0 0 1 9.5 4.5a7.8 7.8 0 1 0 10 10Z" fill="currentColor" opacity="0.24" stroke="currentColor"/>',
  sun:
    '<circle cx="12" cy="12" r="4.2" fill="currentColor" opacity="0.26" stroke="currentColor"/><path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.2 16.8l-1.4 1.4" stroke="currentColor"/>',
  'chat-new':
    '<path d="M4.5 6A2.5 2.5 0 0 1 7 3.5h10A2.5 2.5 0 0 1 19.5 6v8.5A2.5 2.5 0 0 1 17 17H9.5L5 20.5V17h-.5A2.5 2.5 0 0 1 4.5 14.5V6Z" fill="currentColor" opacity="0.18" stroke="currentColor"/><path d="M12 7.8v5M9.5 10.3h5" stroke="currentColor"/>',
};

export function icon(name, extraClass = '') {
  const inner = ICON_PATHS[name] || ICON_PATHS.grid;
  const cls = extraClass ? `ico ${extraClass}` : 'ico';
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export function pageIcon(name) {
  return `<span class="page-ico">${icon(name)}</span>`;
}

export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-ico]').forEach((el) => {
    const name = el.getAttribute('data-ico');
    const extra = el.getAttribute('data-ico-cls') || '';
    el.outerHTML = icon(name, extra);
  });
}
