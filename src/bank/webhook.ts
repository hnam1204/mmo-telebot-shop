import { timingSafeEqualStr } from '../crypto';
import { formatVnd, getRuntimeConfig, vnDateString } from '../db';
import { renderTemplate } from '../templates';
import { escapeHtml, TelegramApi } from '../telegram/api';
import type { Env, UserRow, WaitUntilCtx } from '../types';

export interface NormalizedBankTx {
  bankTxId: string;
  amount: number;
  content: string;
  gateway: string;
}

export function parseBankWebhookPayload(body: Record<string, unknown>): NormalizedBankTx[] {
  // 1. Casso v2 array format
  if (Array.isArray(body.data)) {
    const out: NormalizedBankTx[] = [];
    for (const item of body.data as Array<Record<string, unknown>>) {
      const amount = Number(item.amount ?? 0);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const txId = String(item.tid || item.id || '').trim();
      const content = String(item.description || item.content || '').trim();
      if (txId) {
        out.push({
          bankTxId: `CASSO_${txId}`,
          amount: Math.trunc(amount),
          content,
          gateway: 'casso',
        });
      }
    }
    return out;
  }

  // 2. SePay format
  if ('transferAmount' in body || 'transferType' in body) {
    const transferType = String(body.transferType || 'in').toLowerCase();
    if (transferType !== 'in') return [];
    const amount = Number(body.transferAmount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) return [];
    const txId = String(body.id || body.referenceCode || '').trim();
    const content = String(body.content || body.description || '').trim();
    if (!txId) return [];
    return [
      {
        bankTxId: `SEPAY_${txId}`,
        amount: Math.trunc(amount),
        content,
        gateway: String(body.gateway || 'sepay'),
      },
    ];
  }

  // 3. Generic / Android Forwarder / Email Worker format
  const amount = Number(body.amount ?? 0);
  const txId = String(body.tx_id || body.transaction_id || body.reference || body.id || '').trim();
  const content = String(body.content || body.description || body.message || '').trim();
  if (Number.isFinite(amount) && amount > 0 && txId) {
    return [
      {
        bankTxId: txId,
        amount: Math.trunc(amount),
        content,
        gateway: String(body.gateway || 'custom_bank'),
      },
    ];
  }

  return [];
}

export function extractPayCode(rawContent: string, prefix: string): string | null {
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`${escapedPrefix}\\s*([0-9A-Z]{4,16})`, 'i');
  const match = rawContent.match(regex);
  if (!match) return null;
  return `${prefix.toUpperCase()}${match[1].toUpperCase()}`;
}

export async function verifyBankWebhookAuth(req: Request, expectedSecret?: string): Promise<boolean> {
  if (!expectedSecret || expectedSecret.trim() === '') {
    return false;
  }
  const authHeader = req.headers.get('Authorization') || '';
  const secureToken = req.headers.get('secure-token') || req.headers.get('x-webhook-secret') || '';

  let candidate = '';
  if (authHeader.toLowerCase().startsWith('apikey ')) {
    candidate = authHeader.slice(7).trim();
  } else if (authHeader.toLowerCase().startsWith('bearer ')) {
    candidate = authHeader.slice(7).trim();
  } else if (authHeader) {
    candidate = authHeader.trim();
  } else if (secureToken) {
    candidate = secureToken.trim();
  } else {
    const url = new URL(req.url);
    candidate = url.searchParams.get('secret') || '';
  }

  if (!candidate) return false;
  return timingSafeEqualStr(candidate, expectedSecret.trim());
}

export async function processBankTransactions(
  txList: NormalizedBankTx[],
  env: Env,
  ctx: WaitUntilCtx
): Promise<{
  processed: number;
  matched: number;
  unmatched: number;
  duplicates: number;
}> {
  const { settings, templates } = await getRuntimeConfig(env.DB, env);
  const tg = settings.telegram_bot_token ? new TelegramApi(settings.telegram_bot_token) : null;
  const now = Math.floor(Date.now() / 1000);
  const statDate = vnDateString();

  let matched = 0;
  let unmatched = 0;
  let duplicates = 0;

  for (const tx of txList) {
    const payCode = extractPayCode(tx.content, settings.pay_prefix);
    let user: UserRow | null = null;

    if (payCode) {
      user = await env.DB
        .prepare('SELECT * FROM users WHERE UPPER(pay_code) = ?1')
        .bind(payCode)
        .first<UserRow>();
    }

    if (user) {
      try {
        const batch = await env.DB.batch([
          env.DB
            .prepare(
              `INSERT INTO deposits (bank_tx_id, telegram_id, pay_code_matched, amount, gateway, raw_content, status, created_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'matched', ?7)`
            )
            .bind(
              tx.bankTxId,
              user.telegram_id,
              user.pay_code,
              tx.amount,
              tx.gateway,
              tx.content,
              now
            ),

          env.DB
            .prepare(
              `UPDATE users
               SET balance = balance + ?1,
                   total_deposited = total_deposited + ?1
               WHERE telegram_id = ?2
               RETURNING balance`
            )
            .bind(tx.amount, user.telegram_id),

          env.DB
            .prepare(
              `INSERT INTO balance_logs (telegram_id, delta, balance_after, reason, ref_id, created_at)
               SELECT telegram_id, ?1, balance, ?2, ?3, ?4
               FROM users WHERE telegram_id = ?5`
            )
            .bind(tx.amount, `Nạp tự động qua ${tx.gateway}`, tx.bankTxId, now, user.telegram_id),

          env.DB
            .prepare(
              `INSERT INTO daily_stats (stat_date, deposit_amount)
               VALUES (?1, ?2)
               ON CONFLICT(stat_date) DO UPDATE SET deposit_amount = deposit_amount + ?2`
            )
            .bind(statDate, tx.amount),
        ]);

        matched++;
        const updatedRows = (batch[1].results || []) as Array<{ balance: number }>;
        const newBalance = updatedRows[0]?.balance ?? user.balance + tx.amount;

        if (tg) {
          const customerMsg = renderTemplate(templates, 'tpl_deposit_success', {
            amount: formatVnd(tx.amount),
            new_balance: formatVnd(newBalance),
            tx_id: escapeHtml(tx.bankTxId),
          });

          ctx.waitUntil(
            tg.sendMessage(user.telegram_id, customerMsg, {
              inline_keyboard: [[{ text: '🛒 Mở danh mục mua hàng', callback_data: 'm:home' }]],
            })
          );

          if (settings.admin_telegram_id) {
            ctx.waitUntil(
              tg.sendMessage(
                settings.admin_telegram_id,
                `💰 <b>NẠP AUTO THÀNH CÔNG</b>\n👤 User: <code>${user.telegram_id}</code> (<code>${user.pay_code}</code>)\n💵 Số tiền: <b>+${formatVnd(tx.amount)}</b>\n🧾 Mã GD: <code>${escapeHtml(tx.bankTxId)}</code>`
              )
            );
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('UNIQUE constraint failed')) {
          duplicates++;
        } else {
          throw err;
        }
      }
    } else {
      const res = await env.DB
        .prepare(
          `INSERT OR IGNORE INTO deposits (bank_tx_id, telegram_id, pay_code_matched, amount, gateway, raw_content, status, created_at)
           VALUES (?1, NULL, NULL, ?2, ?3, ?4, 'unmatched', ?5)`
        )
        .bind(tx.bankTxId, tx.amount, tx.gateway, tx.content, now)
        .run();

      if ((res.meta?.changes ?? 0) > 0) {
        unmatched++;
        if (tg && settings.admin_telegram_id) {
          ctx.waitUntil(
            tg.sendMessage(
              settings.admin_telegram_id,
              [
                '⚠️ <b>GIAO DỊCH NGÂN HÀNG CHƯA KHỚP NỘI DUNG</b>',
                `💵 Số tiền: <b>+${formatVnd(tx.amount)}</b>`,
                `📝 Nội dung: <code>${escapeHtml(tx.content || '(trống)')}</code>`,
                `🧾 Mã GD: <code>${escapeHtml(tx.bankTxId)}</code>`,
                '👉 <i>Vào Web Admin -> Mục Nạp Tiền để gán cộng cho khách!</i>',
              ].join('\n')
            )
          );
        }
      } else {
        duplicates++;
      }
    }
  }

  return {
    processed: txList.length,
    matched,
    unmatched,
    duplicates,
  };
}
