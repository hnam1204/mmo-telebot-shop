import { api, setUnauthorizedHandler } from './core/api.js';
import { hydrateIcons, icon } from './core/icons.js';
import { startRealtimeSync, stopRealtimeSync } from './core/realtime.js';
import { state, TAB_TITLES } from './core/state.js';
import { bindThemeSwitches } from './core/theme.js';
import { initModalListeners, loadHtmlPartial, renderSkeleton, toast } from './core/ui.js';
import { esc, initGlobalInteractions } from './core/utils.js';

const PAGE_LOADERS = {
  dashboard: () => import('./pages/dashboard.js').then((m) => m.renderDashboard),
  products: () => import('./pages/products.js').then((m) => m.renderProducts),
  promos: () => import('./pages/promos.js').then((m) => m.renderPromos),
  menu: () => import('./pages/menu.js').then((m) => m.renderMenu),
  templates: () => import('./pages/templates.js').then((m) => m.renderTemplates),
  orders: () => import('./pages/orders.js').then((m) => m.renderOrders),
  tickets: () => import('./pages/tickets.js').then((m) => m.renderTickets),
  deposits: () => import('./pages/deposits.js').then((m) => m.renderDeposits),
  users: () => import('./pages/users.js').then((m) => m.renderUsers),
  settings: () => import('./pages/settings.js').then((m) => m.renderSettings),
};

const loadedRenderers = new Map();
let activeRenderSeq = 0;

function showLogin() {
  stopRealtimeSync();
  localStorage.removeItem('mmo_admin_jwt');
  state.token = '';
  document.getElementById('app-view')?.classList.add('hidden');
  document.getElementById('login-view')?.classList.remove('hidden');
  setTimeout(() => document.getElementById('login-password')?.focus(), 80);
}

function showApp() {
  document.getElementById('login-view')?.classList.add('hidden');
  document.getElementById('app-view')?.classList.remove('hidden');
  startRealtimeSync();
  renderTab(state.tab);
}

async function getPageRenderer(tab) {
  if (loadedRenderers.has(tab)) return loadedRenderers.get(tab);
  const loader = PAGE_LOADERS[tab];
  if (!loader) return null;
  const fn = await loader();
  loadedRenderers.set(tab, fn);
  return fn;
}

async function renderTab(tab) {
  const seq = ++activeRenderSeq;
  const main = document.getElementById('main-content');
  const titleEl = document.getElementById('topbar-current-title');
  if (titleEl) titleEl.textContent = TAB_TITLES[tab] || 'Quản trị';
  main.innerHTML = renderSkeleton(tab === 'dashboard' ? 'dashboard' : 'table');

  try {
    const renderer = await getPageRenderer(tab);
    if (!renderer || seq !== activeRenderSeq) return;
    await renderer(main);
  } catch (err) {
    if (seq !== activeRenderSeq) return;
    if (err.message !== 'Unauthorized') {
      main.innerHTML = `
        <div class="panel">
          <div class="empty-state">
            ${icon('warning')}
            <p>Không tải được dữ liệu: ${esc(err.message)}</p>
          </div>
        </div>
      `;
    }
  }
}

function bindShellEvents() {
  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('login-error');
    errEl.classList.add('hidden');
    const password = document.getElementById('login-password').value;
    try {
      const res = await api('/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      state.token = res.token;
      localStorage.setItem('mmo_admin_jwt', res.token);
      document.getElementById('login-password').value = '';
      showApp();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await fetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
    showLogin();
  });

  document.getElementById('btn-toggle-rail')?.addEventListener('click', (e) => {
    const layout = document.getElementById('app-view');
    const collapsed = layout.classList.toggle('rail-collapsed');
    e.currentTarget.setAttribute('aria-expanded', String(!collapsed));
  });

  document.getElementById('topbar-refresh')?.addEventListener('click', () => {
    renderTab(state.tab);
    toast('Đã cập nhật dữ liệu mới nhất');
  });

  document.querySelectorAll('.sidebar-nav .nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sidebar-nav .nav-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.tab = btn.dataset.tab;
      renderTab(state.tab);
    });
  });
}

async function bootstrap() {
  await Promise.all([
    loadHtmlPartial('/views/login.html', 'mount-login'),
    loadHtmlPartial('/views/shell.html', 'mount-shell'),
  ]);
  hydrateIcons();

  setUnauthorizedHandler(showLogin);
  initGlobalInteractions(toast);
  initModalListeners();
  bindThemeSwitches();
  bindShellEvents();

  if (!state.token) {
    showLogin();
    return;
  }
  try {
    await api('/me');
    showApp();
  } catch {
    showLogin();
  }
}

bootstrap();
