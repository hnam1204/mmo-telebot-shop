import { Hono } from 'hono';
import { vnDateString } from '../db';
import type { Env } from '../types';

export const dashboardRouter = new Hono<{ Bindings: Env }>();

dashboardRouter.get('/dashboard', async (c) => {
  const today = vnDateString();
  const now = Math.floor(Date.now() / 1000);
  const db = c.env.DB;

  const [
    todayStats,
    chartRows,
    totals,
    lowStockRows,
    unmatchedCount,
    openTicketsCount,
    recentOrdersRows,
    recentDepositsRows,
  ] = await Promise.all([
    db
      .prepare('SELECT * FROM daily_stats WHERE stat_date = ?1')
      .bind(today)
      .first<{
        orders_count: number;
        items_sold: number;
        revenue_amount: number;
        deposit_amount: number;
        new_users: number;
      }>(),
    db
      .prepare('SELECT * FROM daily_stats ORDER BY stat_date DESC LIMIT 14')
      .all<{
        stat_date: string;
        orders_count: number;
        revenue_amount: number;
        deposit_amount: number;
      }>(),
    db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM users) AS total_users,
          (SELECT COALESCE(SUM(balance), 0) FROM users) AS total_user_balance,
          (SELECT COUNT(*) FROM products WHERE is_active = 1) AS active_products,
          (SELECT COUNT(*) FROM product_items WHERE status = 'available') AS total_stock,
          (SELECT COUNT(*) FROM orders WHERE expires_at > unixepoch()) AS live_orders`
      )
      .first<Record<string, number>>(),
    db
      .prepare(
        `SELECT p.id, p.name, p.price,
          (SELECT COUNT(*) FROM product_items pi WHERE pi.product_id = p.id AND pi.status = 'available') AS stock
         FROM products p
         WHERE p.is_active = 1
         ORDER BY stock ASC
         LIMIT 6`
      )
      .all<{ id: number; name: string; price: number; stock: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM deposits WHERE status = 'unmatched'")
      .first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM tickets WHERE status = 'open'")
      .first<{ cnt: number }>(),
    db
      .prepare(
        `SELECT o.id, o.telegram_id, o.product_name, o.quantity, o.total_price, o.created_at, u.username, u.full_name
         FROM orders o
         LEFT JOIN users u ON u.telegram_id = o.telegram_id
         WHERE o.expires_at > ?1
         ORDER BY o.created_at DESC
         LIMIT 6`
      )
      .bind(now)
      .all(),
    db
      .prepare(
        `SELECT d.id, d.bank_tx_id, d.telegram_id, d.amount, d.gateway, d.status, d.created_at
         FROM deposits d
         ORDER BY d.created_at DESC
         LIMIT 6`
      )
      .all(),
  ]);

  return c.json({
    ok: true,
    today: {
      date: today,
      orders_count: todayStats?.orders_count ?? 0,
      items_sold: todayStats?.items_sold ?? 0,
      revenue_amount: todayStats?.revenue_amount ?? 0,
      deposit_amount: todayStats?.deposit_amount ?? 0,
      new_users: todayStats?.new_users ?? 0,
    },
    totals: {
      ...(totals || {}),
      unmatched_deposits: unmatchedCount?.cnt ?? 0,
      open_tickets: openTicketsCount?.cnt ?? 0,
    },
    lowStock: lowStockRows.results || [],
    chart: (chartRows.results || []).reverse(),
    recentOrders: recentOrdersRows.results || [],
    recentDeposits: recentDepositsRows.results || [],
  });
});

dashboardRouter.get('/live-feed', async (c) => {
  const today = vnDateString();
  const now = Math.floor(Date.now() / 1000);
  const [recentOrders, recentDeposits, todayStats, counters] = await c.env.DB.batch([
    c.env.DB
      .prepare(
        `SELECT o.id, o.telegram_id, o.product_name, o.quantity, o.total_price, o.created_at, u.username, u.full_name
         FROM orders o
         LEFT JOIN users u ON u.telegram_id = o.telegram_id
         WHERE o.expires_at > ?1
         ORDER BY o.created_at DESC
         LIMIT 6`
      )
      .bind(now),
    c.env.DB.prepare(
      `SELECT d.id, d.bank_tx_id, d.telegram_id, d.amount, d.gateway, d.status, d.created_at
       FROM deposits d
       ORDER BY d.created_at DESC
       LIMIT 6`
    ),
    c.env.DB.prepare('SELECT * FROM daily_stats WHERE stat_date = ?1').bind(today),
    c.env.DB.prepare(
      `SELECT
        (SELECT COUNT(*) FROM product_items WHERE status = 'available') AS total_stock,
        (SELECT COUNT(*) FROM deposits WHERE status = 'unmatched') AS unmatched_deposits,
        (SELECT COUNT(*) FROM tickets WHERE status = 'open') AS open_tickets,
        (SELECT COALESCE(SUM(balance), 0) FROM users) AS total_user_balance,
        (SELECT COUNT(*) FROM users) AS total_users`
    ),
  ]);

  const st = ((todayStats.results || [])[0] || {}) as Record<string, number>;
  const cnt = ((counters.results || [])[0] || {}) as Record<string, number>;

  return c.json({
    ok: true,
    serverTime: now,
    today: {
      revenue_amount: st.revenue_amount ?? 0,
      deposit_amount: st.deposit_amount ?? 0,
      orders_count: st.orders_count ?? 0,
      items_sold: st.items_sold ?? 0,
      new_users: st.new_users ?? 0,
    },
    counters: cnt,
    recentOrders: recentOrders.results || [],
    recentDeposits: recentDeposits.results || [],
  });
});

dashboardRouter.get('/backup', async (c) => {
  const [cats, prods, tpls, stats] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT * FROM categories ORDER BY id ASC'),
    c.env.DB.prepare('SELECT * FROM products ORDER BY id ASC'),
    c.env.DB.prepare('SELECT * FROM bot_templates'),
    c.env.DB.prepare('SELECT * FROM daily_stats ORDER BY stat_date DESC LIMIT 365'),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    categories: cats.results || [],
    products: prods.results || [],
    bot_templates: tpls.results || [],
    daily_stats: stats.results || [],
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="sao_luu_cua_hang_${vnDateString()}.json"`,
    },
  });
});
