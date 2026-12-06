import { api, downloadProtectedFile } from '../core/api.js';
import { icon, pageIcon } from '../core/icons.js';
import { primeRealtimeSignature, renderLiveFeedLists } from '../core/realtime.js';
import { syncBadges, toast } from '../core/ui.js';
import { animateCounter, esc, vnd } from '../core/utils.js';

function buildInteractiveSvgChart(chartData) {
  if (!chartData || chartData.length === 0) {
    return `
      <div class="empty-state" style="padding:32px 10px">
        ${icon('trend')}
        <p>Chưa có dữ liệu doanh thu trong 14 ngày gần nhất.</p>
      </div>
    `;
  }

  const W = 560;
  const H = 185;
  const padX = 26;
  const padY = 22;
  const maxVal = Math.max(10000, ...chartData.map((d) => d.revenue_amount));
  const stepX = chartData.length > 1 ? (W - padX * 2) / (chartData.length - 1) : 0;

  const pts = chartData.map((d, i) => {
    const x = chartData.length === 1 ? W / 2 : padX + i * stepX;
    const y = H - padY - (d.revenue_amount / maxVal) * (H - padY * 2);
    return { x, y, ...d };
  });

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${H - padY} L ${pts[0].x.toFixed(
    1
  )} ${H - padY} Z`;

  return `
    <div class="svg-chart-wrap" id="rev-chart-wrap">
      <div class="chart-tooltip hidden" id="rev-chart-tip"></div>
      <svg class="svg-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10b981" stop-opacity="0.32" />
            <stop offset="100%" stop-color="#10b981" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        <line x1="${padX}" y1="${H - padY}" x2="${W - padX}" y2="${H - padY}" stroke="var(--chart-grid)" stroke-width="1" />
        <line x1="${padX}" y1="${padY}" x2="${W - padX}" y2="${padY}" stroke="var(--chart-grid)" stroke-dasharray="4 4" stroke-width="1" />
        <path class="chart-area-path" d="${areaD}" fill="url(#revGrad)" />
        <path class="chart-line-path" d="${lineD}" />
        ${pts
          .map(
            (p, i) =>
              `<circle class="chart-node" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" data-cidx="${i}" />`
          )
          .join('')}
      </svg>
    </div>
  `;
}

function bindChartTooltip(chartData) {
  const wrap = document.getElementById('rev-chart-wrap');
  const tip = document.getElementById('rev-chart-tip');
  if (!wrap || !tip) return;
  wrap.querySelectorAll('.chart-node').forEach((node) => {
    node.addEventListener('mouseenter', () => {
      const d = chartData[Number(node.dataset.cidx)];
      const rect = node.getBoundingClientRect();
      const wrapRect = wrap.getBoundingClientRect();
      tip.innerHTML = `
        <div style="font-weight:700;margin-bottom:3px">${esc(d.stat_date)}</div>
        <div style="color:#34d399" class="tabular">Doanh thu: ${vnd(d.revenue_amount)}</div>
        <div style="color:#cbd5e1" class="tabular">Nạp vào: ${vnd(d.deposit_amount)} (${d.orders_count} đơn)</div>
      `;
      tip.style.left = `${rect.left - wrapRect.left + rect.width / 2}px`;
      tip.style.top = `${rect.top - wrapRect.top}px`;
      tip.classList.remove('hidden');
    });
    node.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  });
}

export async function renderDashboard(main) {
  const d = await api('/dashboard');
  syncBadges(d.totals);

  main.innerHTML = `
    <div class="page-header">
      <h2>${pageIcon('dashboard')} Tổng quan kinh doanh hôm nay (${esc(d.today.date)})</h2>
      <div class="btn-row">
        <button class="btn btn-secondary" id="dash-backup" type="button">
          ${icon('download')}<span>Sao lưu dữ liệu</span>
        </button>
        <button class="btn btn-primary" id="dash-refresh" type="button">
          ${icon('refresh')}<span>Cập nhật ngay</span>
        </button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card stagger-item">
        <div class="kpi-top">
          <span class="kpi-label">Doanh thu bán hàng hôm nay</span>
          <span class="kpi-icon tone-emerald">${icon('revenue')}</span>
        </div>
        <div class="kpi-val tabular" style="color:var(--accent-bright)" id="kpi-rev">0đ</div>
        <div class="kpi-sub">${d.today.orders_count} đơn thành công &middot; ${d.today.items_sold} sản phẩm đã giao</div>
      </div>

      <div class="kpi-card stagger-item">
        <div class="kpi-top">
          <span class="kpi-label">Tiền khách nạp hôm nay</span>
          <span class="kpi-icon tone-blue">${icon('bank')}</span>
        </div>
        <div class="kpi-val tabular" id="kpi-dep">0đ</div>
        <div class="kpi-sub">+${d.today.new_users} khách hàng mới tham gia Bot</div>
      </div>

      <div class="kpi-card stagger-item">
        <div class="kpi-top">
          <span class="kpi-label">Tổng hàng còn trong kho</span>
          <span class="kpi-icon tone-amber">${icon('package')}</span>
        </div>
        <div class="kpi-val tabular" id="kpi-stock">0</div>
        <div class="kpi-sub">${d.totals.active_products} mặt hàng đang mở bán trên Bot</div>
      </div>

      <div class="kpi-card stagger-item">
        <div class="kpi-top">
          <span class="kpi-label">Tổng số dư ví khách hàng</span>
          <span class="kpi-icon tone-violet">${icon('wallet')}</span>
        </div>
        <div class="kpi-val tabular" id="kpi-bal">0đ</div>
        <div class="kpi-sub">${d.totals.total_users} khách hàng &middot; ${d.totals.live_orders} đơn đang lưu 7 ngày</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="panel stagger-item">
        <div class="panel-title">
          <span class="panel-title-left">${icon('bolt')} Đơn hàng tự động mới nhất</span>
          <span class="badge badge-ok">Trực tiếp</span>
        </div>
        <div id="live-orders-feed"></div>
      </div>

      <div class="panel stagger-item">
        <div class="panel-title">
          <span class="panel-title-left">${icon('bank')} Tiền vào ngân hàng mới nhất</span>
          <span class="badge badge-ok">Trực tiếp</span>
        </div>
        <div id="live-deposits-feed"></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="panel stagger-item">
        <div class="panel-title">
          <span class="panel-title-left">${icon('trend')} Biểu đồ doanh thu 14 ngày gần nhất</span>
        </div>
        ${buildInteractiveSvgChart(d.chart)}
      </div>

      <div class="panel stagger-item">
        <div class="panel-title">
          <span class="panel-title-left">${icon('warning')} Sản phẩm cần nhập thêm kho</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tên sản phẩm</th><th>Giá bán</th><th>Còn lại</th></tr></thead>
            <tbody>
              ${d.lowStock
                .map(
                  (p) => `<tr>
                  <td style="font-weight:500">${esc(p.name)}</td>
                  <td class="tabular" style="font-weight:600">${vnd(p.price)}</td>
                  <td><span class="badge ${p.stock === 0 ? 'badge-err' : p.stock <= 5 ? 'badge-warn' : 'badge-ok'} tabular">Còn ${
                    p.stock
                  }</span></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  animateCounter(document.getElementById('kpi-rev'), d.today.revenue_amount, vnd);
  animateCounter(document.getElementById('kpi-dep'), d.today.deposit_amount, vnd);
  animateCounter(document.getElementById('kpi-stock'), d.totals.total_stock);
  animateCounter(document.getElementById('kpi-bal'), d.totals.total_user_balance, vnd);
  renderLiveFeedLists(d.recentOrders || [], d.recentDeposits || []);
  primeRealtimeSignature(d.today, d.totals, d.recentOrders || [], d.recentDeposits || []);
  bindChartTooltip(d.chart);

  document.getElementById('dash-refresh').onclick = () => renderDashboard(main);
  document.getElementById('dash-backup').onclick = async () => {
    await downloadProtectedFile('/backup', `sao_luu_cua_hang_${d.today.date}.json`);
    toast('Đã tải xuống tệp sao lưu dữ liệu');
  };
}
