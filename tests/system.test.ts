import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import workerApp from '../src/index';
import { tronBase58ToEvmHex, verifyUsdtBep20Tx } from '../src/bank/crypto_verifier';
import { extractPayCode, parseBankWebhookPayload } from '../src/bank/webhook';
import { decryptPayload, encryptPayload, signAdminJwt, timingSafeEqualStr, verifyAdminJwt } from '../src/crypto';
import { formatVnd, parsePriceTiers, purgeExpiredData, resolveEffectiveUnitPrice } from '../src/db';
import { handleTelegramUpdate } from '../src/telegram/handler';
import type { Env } from '../src/types';

/**
 * Wraps Node's native SQLite engine (`node:sqlite`) in a Cloudflare D1-compatible interface
 * so every SQL query, trigger (`RAISE(ABORT)`), `CHECK` constraint, and `db.batch()` rollback
 * is tested against real SQLite!
 */
function createSqliteD1Mock(): { d1: D1Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  const migrationSql = readFileSync(join(process.cwd(), 'migrations/0001_init.sql'), 'utf-8');
  raw.exec(migrationSql);

  class MockStmt {
    constructor(
      private readonly sql: string,
      private readonly params: unknown[] = []
    ) {}

    bind(...values: unknown[]) {
      // Convert numbered ?1, ?2... positional binds if repeated in SQL
      return new MockStmt(this.sql, values);
    }

    private execInternal() {
      // Replace ?1, ?2... with positional ? and expand parameter array in exact reference order
      const expandedParams: unknown[] = [];
      const normalizedSql = /\?\d+/.test(this.sql)
        ? this.sql.replace(/\?(\d+)/g, (_, idxStr) => {
            const i = parseInt(idxStr, 10) - 1;
            const v = this.params[i];
            expandedParams.push(v === undefined ? null : v);
            return '?';
          })
        : (() => {
            for (const v of this.params) expandedParams.push(v === undefined ? null : v);
            return this.sql;
          })();

      const stmt = raw.prepare(normalizedSql);
      const upper = normalizedSql.trim().toUpperCase();
      const hasReturning = /\bRETURNING\b/i.test(normalizedSql);

      if (upper.startsWith('SELECT') || hasReturning) {
        const rows = stmt.all(...(expandedParams as Array<string | number | null>)) as Record<
          string,
          unknown
        >[];
        return {
          success: true,
          results: rows,
          meta: { changes: rows.length, last_row_id: 0 },
        };
      } else {
        const info = stmt.run(...(expandedParams as Array<string | number | null>));
        return {
          success: true,
          results: [],
          meta: {
            changes: Number(info.changes),
            last_row_id: Number(info.lastInsertRowid),
          },
        };
      }
    }

    async first<T = unknown>(): Promise<T | null> {
      const res = this.execInternal();
      return (res.results[0] as T) ?? null;
    }

    async all<T = unknown>() {
      return this.execInternal() as unknown as D1Result<T>;
    }

    async run() {
      return this.execInternal() as unknown as D1Result;
    }

    runSyncInternal() {
      return this.execInternal();
    }
  }

  const d1 = {
    prepare(sql: string) {
      return new MockStmt(sql);
    },
    async batch(stmts: MockStmt[]) {
      raw.exec('BEGIN IMMEDIATE TRANSACTION');
      try {
        const out = stmts.map((s) => s.runSyncInternal());
        raw.exec('COMMIT');
        return out;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    },
  } as unknown as D1Database;

  return { d1, raw };
}

describe('MMO TeleBot End-to-End Commercial Suite', () => {
  it('encrypts/decrypts AES-GCM, verifies JWT, decodes TRON Base58 & calculates wholesale tiers', async () => {
    const secret = 'mmo_aes_secret_key_2026';
    const plain = 'gpt_user@gmail.com|Pass#999|2FA_SECRET';
    const enc = await encryptPayload(plain, secret);
    expect(enc.startsWith('enc:v1:')).toBe(true);
    expect(await decryptPayload(enc, secret)).toBe(plain);

    const jwt = await signAdminJwt({ role: 'admin' }, 'jwt_secret', 120);
    expect((await verifyAdminJwt(jwt, 'jwt_secret'))?.role).toBe('admin');
    expect(await timingSafeEqualStr('secret1', 'secret1')).toBe(true);

    // Official TRON USDT contract T... -> 20-byte EVM hex check
    const evmHex = tronBase58ToEvmHex('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    expect(evmHex).toBe('0xa614f803b6fd780986a42c78ec9c7f77e6ded13c');

    // Wholesale tier pricing
    const tiers = parsePriceTiers('5:65000, 10:60000');
    expect(tiers).toHaveLength(2);
    expect(resolveEffectiveUnitPrice(70000, '5:65000, 10:60000', 3)).toBe(70000);
    expect(resolveEffectiveUnitPrice(70000, '5:65000, 10:60000', 5)).toBe(65000);
    expect(resolveEffectiveUnitPrice(70000, '5:65000, 10:60000', 12)).toBe(60000);
    expect(formatVnd(1100000)).toBe('1.100.000đ');
  });

  it('parses SePay, Casso v2, and Generic Forwarder webhooks cleanly', () => {
    const sepay = parseBankWebhookPayload({
      id: 901,
      gateway: 'MBBank',
      transferType: 'in',
      transferAmount: 200000,
      content: 'MBVCB.11.MMO888999 nap tien',
    });
    expect(sepay).toHaveLength(1);
    expect(extractPayCode(sepay[0].content, 'MMO')).toBe('MMO888999');

    const casso = parseBankWebhookPayload({
      data: [{ tid: 'TX77', amount: 50000, description: 'chuyen khoan MMO 112233' }],
    });
    expect(casso).toHaveLength(1);
    expect(extractPayCode(casso[0].content, 'MMO')).toBe('MMO112233');
  });

  it('verifies BSC BEP20 USDT receipt logs accurately via RPC', async () => {
    const recipient = '0x1111111111111111111111111111111111111111';
    const txHash = '0x' + 'a'.repeat(64);
    const nowHex = '0x' + Math.floor(Date.now() / 1000).toString(16);
    // 10 USDT on BSC (18 decimals) = 10 * 10^18 = 0x8ac7230489e80000
    const tenUsdtHex = '0x' + (10n * 10n ** 18n).toString(16).padStart(64, '0');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const req = JSON.parse(String(init?.body || '{}'));
      if (req.method === 'eth_getTransactionReceipt') {
        return new Response(
          JSON.stringify({
            result: {
              status: '0x1',
              blockNumber: '0x100',
              logs: [
                {
                  address: '0x55d398326f99059fF775485246999027B3197955',
                  topics: [
                    '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
                    '0x0000000000000000000000002222222222222222222222222222222222222222',
                    '0x0000000000000000000000001111111111111111111111111111111111111111',
                  ],
                  data: tenUsdtHex,
                },
              ],
            },
          })
        );
      }
      if (req.method === 'eth_blockNumber') {
        return new Response(JSON.stringify({ result: '0x105' }));
      }
      if (req.method === 'eth_getBlockByNumber') {
        return new Response(JSON.stringify({ result: { timestamp: nowHex } }));
      }
      return new Response('{}');
    });

    const res = await verifyUsdtBep20Tx(txHash, recipient);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.usdtAmount).toBe(10);
    }
    fetchSpy.mockRestore();
  });

  it('executes full E2E flow on real SQLite: Admin stock upload, Bank Webhook, Giftcode, Coupon, Atomic Checkout, Rollback & 7-day Purge', async () => {
    const { d1, raw } = createSqliteD1Mock();
    const tgMessages: Array<{ url: string; body: Record<string, unknown> }> = [];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('api.telegram.org')) {
        const parsed =
          typeof init?.body === 'string'
            ? (JSON.parse(init.body) as Record<string, unknown>)
            : { formData: true };
        tgMessages.push({ url, body: parsed });
        return new Response(JSON.stringify({ ok: true, result: { message_id: 101 } }));
      }
      return new Response('{}');
    });

    const env: Env = {
      DB: d1,
      ASSETS: { fetch: async () => new Response('SPA HTML') } as unknown as Fetcher,
      ADMIN_PASSWORD: 'test_admin_password',
      DATA_ENCRYPTION_KEY: 'test_aes_encryption_key',
    };

    const ctx = {
      waitUntil: (p: Promise<unknown>) => void p,
      passThroughOnException: () => {},
    } as unknown as ExecutionContext;

    // 1. Admin Login
    const loginRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'test_admin_password' }),
      }),
      env,
      ctx
    );
    const loginJson = (await loginRes.json()) as { ok: boolean; token: string };
    expect(loginJson.ok).toBe(true);
    const authHeader = {
      Authorization: `Bearer ${loginJson.token}`,
      'Content-Type': 'application/json',
    };

    // 2. Admin configures Bot Token & Bank Secret directly via Web Settings API
    await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/settings', {
        method: 'PUT',
        headers: authHeader,
        body: JSON.stringify({
          telegram_bot_token: '999999:FAKE_BOT_TOKEN',
          telegram_webhook_secret: 'tg_sec_123',
          bank_webhook_secret: 'bank_sec_456',
          admin_contact_url: 'https://t.me/support_mmo',
        }),
      }),
      env,
      ctx
    );

    // 3. Admin uploads 3 stock items (with 1 duplicate line -> expects 2 added, 1 skipped)
    const stockRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/products/2/stock', {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({
          lines: 'gpt_slot_1@mail.com|pass1\ngpt_slot_2@mail.com|pass2\ngpt_slot_1@mail.com|pass1\n',
        }),
      }),
      env,
      ctx
    );
    const stockJson = (await stockRes.json()) as { added: number; skippedDuplicates: number; newStock: number };
    expect(stockJson).toEqual({
      ok: true,
      totalInput: 3,
      added: 2,
      skippedDuplicates: 1,
      newStock: 2,
    });

    // 4. Admin creates a 10% Discount Coupon & a 15,000đ Giftcode
    await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/coupons', {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({ code: 'SALE10', discount_type: 'percent', discount_value: 10, max_uses: 5 }),
      }),
      env,
      ctx
    );
    await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/giftcodes', {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({ code: 'FREE15K', reward: 15000, max_uses: 5 }),
      }),
      env,
      ctx
    );

    // 5. Customer sends /start on Telegram
    const customerId = 777888999;
    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': 'tg_sec_123',
        },
        body: JSON.stringify({
          update_id: 10,
          message: {
            message_id: 1,
            from: { id: customerId, username: 'buyer_mmo', first_name: 'Buyer' },
            chat: { id: customerId, type: 'private' },
            text: '/start',
          },
        }),
      }),
      env,
      ctx
    );

    // Verify catalog message shows `(còn 2)` for product 2
    const startMsg = tgMessages[tgMessages.length - 1];
    expect(String(startMsg.body.text)).toContain('(còn 2)');

    // 6. SePay Bank Webhook fires +150,000đ with memo `MMO777888999`
    const bankRes = await workerApp.fetch(
      new Request('https://shop.example.com/webhook/bank', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Apikey bank_sec_456',
        },
        body: JSON.stringify({
          id: 55001,
          gateway: 'MBBank',
          transferType: 'in',
          transferAmount: 150000,
          content: 'MBVCB.55001.MMO777888999 chuyen khoan',
        }),
      }),
      env,
      ctx
    );
    const bankJson = (await bankRes.json()) as { matched: number; duplicates: number };
    expect(bankJson.matched).toBe(1);

    // Replay same SePay webhook -> must NOT double credit!
    const replayRes = await workerApp.fetch(
      new Request('https://shop.example.com/webhook/bank', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Apikey bank_sec_456',
        },
        body: JSON.stringify({
          id: 55001,
          gateway: 'MBBank',
          transferType: 'in',
          transferAmount: 150000,
          content: 'MBVCB.55001.MMO777888999 chuyen khoan',
        }),
      }),
      env,
      ctx
    );
    const replayJson = (await replayRes.json()) as { matched: number; duplicates: number };
    expect(replayJson.matched).toBe(0);
    expect(replayJson.duplicates).toBe(1);

    // 7. Customer tries to buy 5 items when stock only has 2 -> Trigger MUST rollback balance!
    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': 'tg_sec_123',
        },
        body: JSON.stringify({
          update_id: 11,
          callback_query: {
            id: 'cb_1',
            from: { id: customerId, first_name: 'Buyer' },
            message: { message_id: 2, chat: { id: customerId, type: 'private' }, text: 'menu' },
            data: 'buy:2:2:SALE10', // Buy 2 items of Product 2 (70,000 * 2 = 140,000 - 10% = 126,000đ)
          },
        }),
      }),
      env,
      ctx
    );

    // Check user balance after buying 2 items with SALE10: 150,000 - 126,000 = 24,000đ!
    const userAfterBuy = raw
      .prepare('SELECT balance FROM users WHERE telegram_id = ?')
      .get(customerId) as { balance: number };
    expect(userAfterBuy.balance).toBe(24000);

    // Stock of product 2 is now 0! Attempt another purchase of 1 item -> must rollback cleanly and keep 24,000đ!
    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': 'tg_sec_123',
        },
        body: JSON.stringify({
          update_id: 12,
          callback_query: {
            id: 'cb_2',
            from: { id: customerId, first_name: 'Buyer' },
            message: { message_id: 2, chat: { id: customerId, type: 'private' }, text: 'menu' },
            data: 'buy:2:1',
          },
        }),
      }),
      env,
      ctx
    );
    const userAfterOutStock = raw
      .prepare('SELECT balance FROM users WHERE telegram_id = ?')
      .get(customerId) as { balance: number };
    expect(userAfterOutStock.balance).toBe(24000);

    // 8. Test 7-day order auto-purge: backdate order & sold items to 8 days ago
    const eightDaysAgo = Math.floor(Date.now() / 1000) - 8 * 86400;
    raw.prepare('UPDATE orders SET expires_at = ?').run(eightDaysAgo);
    raw.prepare('UPDATE product_items SET sold_at = ?').run(eightDaysAgo);

    const purgeStats = await purgeExpiredData(d1, 7);
    expect(purgeStats.deletedOrders).toBe(1);
    expect(purgeStats.deletedItems).toBe(2);

    // Permanent daily_stats MUST still retain the 126,000đ revenue!
    const statsRow = raw.prepare('SELECT revenue_amount, deposit_amount FROM daily_stats').get() as {
      revenue_amount: number;
      deposit_amount: number;
    };
    expect(statsRow.revenue_amount).toBe(126000);
    expect(statsRow.deposit_amount).toBe(150000);

    fetchSpy.mockRestore();
  });

  it('sends plain-text fallback asking customer to contact Admin if runtime throws', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 })
    );

    const brokenDb = {
      batch: () => {
        throw new Error('Unexpected runtime crash');
      },
    } as unknown as D1Database;

    await handleTelegramUpdate(
      {
        update_id: 99,
        message: {
          message_id: 5,
          from: { id: 123123, first_name: 'Test' },
          chat: { id: 123123, type: 'private' },
          text: '/start',
        },
      },
      {
        DB: brokenDb,
        ASSETS: {} as Fetcher,
        TELEGRAM_BOT_TOKEN: '123:TOKEN',
      },
      { waitUntil: () => {} }
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(body.parse_mode).toBeUndefined();
    expect(body.text).toContain('liên hệ trực tiếp Admin');

    fetchSpy.mockRestore();
  });

  it('manages custom inline menu, reply keyboard, and syncs Telegram slash commands', async () => {
    const { d1 } = createSqliteD1Mock();
    const env: Env = {
      DB: d1,
      ASSETS: { fetch: async () => new Response('ok') } as unknown as Fetcher,
      ADMIN_PASSWORD: 'test_admin_pass_123',
      ADMIN_JWT_SECRET: 'jwt_secret_123',
      DATA_ENCRYPTION_KEY: 'enc_key_123',
    };
    const ctx = { waitUntil: () => {} } as unknown as ExecutionContext;

    const tgCalls: Array<{ method: string; body: Record<string, unknown> }> = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith('https://api.telegram.org/')) {
        const method = url.split('/').pop() || '';
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        tgCalls.push({ method, body });
        return new Response(JSON.stringify({ ok: true, result: { message_id: tgCalls.length } }), {
          status: 200,
        });
      }
      return new Response('not mocked', { status: 404 });
    });

    const loginRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'test_admin_pass_123' }),
      }),
      env,
      ctx
    );
    const { token } = (await loginRes.json()) as { token: string };
    const authHeader = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/settings', {
        method: 'PUT',
        headers: authHeader,
        body: JSON.stringify({
          telegram_bot_token: '888:FAKE_TOKEN',
          telegram_webhook_secret: 'menu_sec',
        }),
      }),
      env,
      ctx
    );

    const getRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/menu', { headers: authHeader }),
      env,
      ctx
    );
    const getJson = (await getRes.json()) as { ok: boolean; menu: { inlineRows: unknown[][]; replyMenuEnabled: boolean; replyRows: unknown[][]; commands: unknown[] } };
    expect(getJson.ok).toBe(true);

    // Add custom inline reply button + custom command
    getJson.menu.inlineRows.push([
      {
        id: 'btn_warranty_note',
        label: 'Chính sách bảo hành',
        type: 'reply',
        value: '**Bảo hành 1 đổi 1** trong 30 ngày!',
        enabled: true,
      },
    ]);
    getJson.menu.commands.push({
      command: 'baohanh',
      description: 'Xem chính sách bảo hành',
      type: 'reply',
      value: 'Cam kết đổi mới ngay lập tức.',
    });

    const putRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/menu', {
        method: 'PUT',
        headers: authHeader,
        body: JSON.stringify({ menu: getJson.menu }),
      }),
      env,
      ctx
    );
    expect(putRes.status).toBe(200);

    // Sync commands to Telegram
    const syncRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/menu/sync-commands', {
        method: 'POST',
        headers: authHeader,
      }),
      env,
      ctx
    );
    const syncJson = (await syncRes.json()) as { ok: boolean; syncedCount: number };
    expect(syncJson.ok).toBe(true);
    expect(syncJson.syncedCount).toBeGreaterThanOrEqual(8);
    expect(tgCalls.some((c) => c.method === 'setMyCommands')).toBe(true);
    expect(tgCalls.some((c) => c.method === 'setChatMenuButton')).toBe(true);

    // Customer runs custom /baohanh command
    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': 'menu_sec',
        },
        body: JSON.stringify({
          update_id: 201,
          message: {
            message_id: 1,
            from: { id: 555111, first_name: 'MenuTester' },
            chat: { id: 555111, type: 'private' },
            text: '/baohanh',
          },
        }),
      }),
      env,
      ctx
    );
    const cmdReply = tgCalls[tgCalls.length - 1];
    expect(String(cmdReply.body.text)).toContain('Cam kết đổi mới ngay lập tức.');

    // Customer clicks custom inline menu button cm:btn_warranty_note
    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': 'menu_sec',
        },
        body: JSON.stringify({
          update_id: 202,
          callback_query: {
            id: 'cb_menu_1',
            from: { id: 555111, first_name: 'MenuTester' },
            message: { message_id: 2, chat: { id: 555111, type: 'private' }, text: 'catalog' },
            data: 'cm:btn_warranty_note',
          },
        }),
      }),
      env,
      ctx
    );
    const inlineReply = tgCalls[tgCalls.length - 1];
    expect(String(inlineReply.body.text)).toContain('<b>Bảo hành 1 đổi 1</b>');

    fetchSpy.mockRestore();
  });

  it('supports 2-way live support & warranty chat between customer Telegram and Web Admin', async () => {
    const { d1 } = createSqliteD1Mock();
    const env: Env = {
      DB: d1,
      ASSETS: { fetch: async () => new Response('ok') } as unknown as Fetcher,
      ADMIN_PASSWORD: 'test_admin_pass_123',
      ADMIN_JWT_SECRET: 'jwt_secret_123',
      DATA_ENCRYPTION_KEY: 'enc_key_123',
    };
    const ctx = { waitUntil: () => {} } as unknown as ExecutionContext;

    const tgCalls: Array<{ method: string; body: Record<string, unknown> }> = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith('https://api.telegram.org/')) {
        const method = url.split('/').pop() || '';
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        tgCalls.push({ method, body });
        return new Response(JSON.stringify({ ok: true, result: { message_id: tgCalls.length } }), {
          status: 200,
        });
      }
      return new Response('not mocked', { status: 404 });
    });

    const loginRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'test_admin_pass_123' }),
      }),
      env,
      ctx
    );
    const { token } = (await loginRes.json()) as { token: string };
    const authHeader = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/settings', {
        method: 'PUT',
        headers: authHeader,
        body: JSON.stringify({
          telegram_bot_token: '777:CHAT_TOKEN',
          telegram_webhook_secret: 'chat_sec',
        }),
      }),
      env,
      ctx
    );

    const customerId = 666777;
    // 1. Customer clicks Support button -> enters await_ticket_msg -> sends message 1
    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'chat_sec' },
        body: JSON.stringify({
          update_id: 301,
          callback_query: {
            id: 'cb_tk_open',
            from: { id: customerId, username: 'chat_user', first_name: 'Chat' },
            message: { message_id: 1, chat: { id: customerId, type: 'private' }, text: 'menu' },
            data: 'm:ticket',
          },
        }),
      }),
      env,
      ctx
    );

    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'chat_sec' },
        body: JSON.stringify({
          update_id: 302,
          message: {
            message_id: 2,
            from: { id: customerId, username: 'chat_user', first_name: 'Chat' },
            chat: { id: customerId, type: 'private' },
            text: 'Shop ơi tài khoản bị sai pass ạ',
          },
        }),
      }),
      env,
      ctx
    );

    // 2. Admin lists inbox threads & sends chat reply
    const listRes = await workerApp.fetch(
      new Request('https://shop.example.com/api/admin/tickets', { headers: authHeader }),
      env,
      ctx
    );
    const listJson = (await listRes.json()) as { tickets: Array<{ id: number; status: string }> };
    expect(listJson.tickets.length).toBe(1);
    const ticketId = listJson.tickets[0].id;
    expect(listJson.tickets[0].status).toBe('open');

    const replyRes = await workerApp.fetch(
      new Request(`https://shop.example.com/api/admin/tickets/${ticketId}/messages`, {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({ body: 'Bạn gửi lại mã đơn để shop đổi ngay nhé!' }),
      }),
      env,
      ctx
    );
    expect(replyRes.status).toBe(200);

    // Verify Telegram reply includes interactive follow-up button tkreply:<id>
    const adminTgCall = tgCalls[tgCalls.length - 1];
    expect(JSON.stringify(adminTgCall.body.reply_markup)).toContain(`tkreply:${ticketId}`);

    // 3. Customer taps "Nhắn tiếp cho Admin" & sends follow-up reply
    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'chat_sec' },
        body: JSON.stringify({
          update_id: 303,
          callback_query: {
            id: 'cb_tk_reply',
            from: { id: customerId, username: 'chat_user', first_name: 'Chat' },
            message: { message_id: 3, chat: { id: customerId, type: 'private' }, text: 'reply' },
            data: `tkreply:${ticketId}`,
          },
        }),
      }),
      env,
      ctx
    );

    await workerApp.fetch(
      new Request('https://shop.example.com/webhook/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'chat_sec' },
        body: JSON.stringify({
          update_id: 304,
          message: {
            message_id: 4,
            from: { id: customerId, username: 'chat_user', first_name: 'Chat' },
            chat: { id: customerId, type: 'private' },
            text: 'Mã đơn là ORD-999 ạ',
          },
        }),
      }),
      env,
      ctx
    );

    // 4. Verify full 3-message thread & status flipped back to 'open'
    const threadRes = await workerApp.fetch(
      new Request(`https://shop.example.com/api/admin/tickets/${ticketId}/messages`, {
        headers: authHeader,
      }),
      env,
      ctx
    );
    const threadJson = (await threadRes.json()) as {
      ticket: { status: string };
      messages: Array<{ sender: string; body: string }>;
    };
    expect(threadJson.ticket.status).toBe('open');
    expect(threadJson.messages.map((m) => m.sender)).toEqual(['customer', 'admin', 'customer']);
    expect(threadJson.messages[2].body).toBe('Mã đơn là ORD-999 ạ');

    fetchSpy.mockRestore();
  });
});
