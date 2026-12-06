import { api } from './api.js';
import { icon } from './icons.js';
import { GATEWAY_LABELS, state, STATUS_LABELS } from './state.js';
import { syncBadges } from './ui.js';
import { esc, fmtAgo, vnd } from './utils.js';

let lastKpiSig = '';
let lastFeedSig = '';

function buildKpiSig(today, counters) {
  return [
    today?.revenue_amount ?? 0,
    today?.deposit_amount ?? 0,
    counters?.total_stock ?? 0,
    counters?.total_user_balance ?? 0,
    counters?.unmatched_deposits ?? 0,
    counters?.open_tickets ?? 0,
  ].join('|');
}

function buildFeedSig(recentOrders, recentDeposits) {
  const oSig = (recentOrders || []).map((o) => `${o.id}:${o.created_at}`).join(',');
  const dSig = (recentDeposits || []).map((d) => `${d.id}:${d.status}:${d.created_at}`).join(',');
  const minuteBucket = Math.floor(Date.now() / 60000);
  return `${minuteBucket}#${oSig}#${dSig}`;
}

export function primeRealtimeSignature(today, counters, recentOrders, recentDeposits) {
  lastKpiSig = buildKpiSig(today, counters);
  lastFeedSig = buildFeedSig(recentOrders, recentDeposits);
}

export function renderLiveFeedLists(recentOrders, recentDeposits) {
  const ordersWrap = document.getElementById('live-orders-feed');
  if (ordersWrap) {
    ordersWrap.innerHTML =
      recentOrders.length === 0
        ? `<div class="empty-state" style="padding:24px">${icon('bag')}<p>Chưa có đơn hàng nào mới.</p></div>`
        : `<div class="feed-list">${recentOrders
            .map(
              (o) => `<div class="feed-item">
                <div class="feed-item-left">
                  <div class="feed-icon">${icon('bag')}</div>
                  <div>
                    <div class="feed-main">${esc(o.product_name)} (x${o.quantity})</div>
                    <div class="feed-sub">Mã ${esc(o.id)} &middot; Khách ${esc(
                      o.full_name || o.username || o.telegram_id
                    )} &middot; ${fmtAgo(o.created_at)}</div>
                  </div>
                </div>
                <div class="feed-amount tabular">+${vnd(o.total_price)}</div>
              </div>`
            )
            .join('')}</div>`;
  }

  const depWrap = document.getElementById('live-deposits-feed');
  if (depWrap) {
    depWrap.innerHTML =
      recentDeposits.length === 0
        ? `<div class="empty-state" style="padding:24px">${icon('bank')}<p>Chưa có biến động nạp tiền mới.</p></div>`
        : `<div class="feed-list">${recentDeposits
            .map((d) => {
              const st = STATUS_LABELS[d.status] || { label: d.status, cls: 'badge-ok' };
              const gw = GATEWAY_LABELS[d.gateway] || d.gateway;
              return `<div class="feed-item">
                <div class="feed-item-left">
                  <div class="feed-icon">${icon('arrow-in')}</div>
                  <div>
                    <div class="feed-main">${esc(gw)} &middot; <span class="badge ${st.cls}" style="padding:2px 8px;font-size:12px">${esc(
                      st.label
                    )}</span></div>
                    <div class="feed-sub">${d.telegram_id ? `Khách ${d.telegram_id}` : 'Chưa khớp khách hàng'} &middot; ${fmtAgo(
                      d.created_at
                    )}</div>
                  </div>
                </div>
                <div class="feed-amount tabular">+${vnd(d.amount)}</div>
              </div>`;
            })
            .join('')}</div>`;
  }
}

export async function pollRealtimeFeed() {
  if (!state.token || document.hidden) return;
  try {
    const live = await api('/live-feed');
    const kpiSig = buildKpiSig(live.today, live.counters);
    if (kpiSig !== lastKpiSig) {
      lastKpiSig = kpiSig;
      syncBadges(live.counters);

      if (state.tab === 'dashboard') {
        const rev = document.getElementById('kpi-rev');
        const dep = document.getElementById('kpi-dep');
        const stk = document.getElementById('kpi-stock');
        const bal = document.getElementById('kpi-bal');
        if (rev) rev.textContent = vnd(live.today.revenue_amount);
        if (dep) dep.textContent = vnd(live.today.deposit_amount);
        if (stk) stk.textContent = Number(live.counters.total_stock || 0).toLocaleString('vi-VN');
        if (bal) bal.textContent = vnd(live.counters.total_user_balance);
      }
    }

    if (state.tab === 'dashboard') {
      const feedSig = buildFeedSig(live.recentOrders, live.recentDeposits);
      if (feedSig !== lastFeedSig) {
        lastFeedSig = feedSig;
        renderLiveFeedLists(live.recentOrders, live.recentDeposits);
      }
    }
  } catch {
    // quiet retry on next 12s tick
  }
}

export function stopRealtimeSync() {
  if (state.realtimeTimer) {
    clearInterval(state.realtimeTimer);
    state.realtimeTimer = null;
  }
  lastKpiSig = '';
  lastFeedSig = '';
}

export function startRealtimeSync() {
  stopRealtimeSync();
  state.realtimeTimer = setInterval(pollRealtimeFeed, 12000);
}
