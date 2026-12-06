import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const WORKER_ORIGIN = process.env.LOCAL_WORKER_URL || 'http://127.0.0.1:8787';

function readDevAdminPassword() {
  const devVarsPath = join(process.cwd(), '.dev.vars');
  if (!existsSync(devVarsPath)) return process.env.ADMIN_PASSWORD || 'admin123456';
  const raw = readFileSync(devVarsPath, 'utf-8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*ADMIN_PASSWORD\s*=\s*"?([^"#\r\n]+)"?/);
    if (m) return m[1].trim();
  }
  return process.env.ADMIN_PASSWORD || 'admin123456';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchAdminConfig(adminPassword) {
  try {
    const loginRes = await fetch(`${WORKER_ORIGIN}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: adminPassword }),
    });
    if (!loginRes.ok) return null;
    const { token } = await loginRes.json();
    const setRes = await fetch(`${WORKER_ORIGIN}/api/admin/settings`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!setRes.ok) return null;
    const data = await setRes.json();
    return data.settings || null;
  } catch {
    return null;
  }
}

async function main() {
  const adminPassword = readDevAdminPassword();
  console.log(`[Local Bot Bridge] Kết nối tới Worker tại ${WORKER_ORIGIN} ...`);

  let activeToken = '';
  let webhookSecret = '';
  let offset = 0;
  let lastConfigCheck = 0;

  while (true) {
    // Refresh config from local Worker D1 every 6 seconds if token missing or changed
    if (!activeToken || Date.now() - lastConfigCheck > 6000) {
      lastConfigCheck = Date.now();
      const settings = await fetchAdminConfig(adminPassword);
      if (settings) {
        webhookSecret = settings.telegram_webhook_secret || '';
        const nextToken = (settings.telegram_bot_token || '').trim();
        if (nextToken && nextToken !== activeToken) {
          activeToken = nextToken;
          offset = 0;
          console.log('[Local Bot Bridge] Đã nhận Telegram Bot Token từ Web Admin! Đang chuyển sang chế độ Local Polling...');
          await fetch(`https://api.telegram.org/bot${activeToken}/deleteWebhook`).catch(() => {});
          console.log('[Local Bot Bridge] ✅ Bot đã sẵn sàng nhận tin nhắn trực tiếp trên Localhost!');
        } else if (!nextToken && activeToken) {
          activeToken = '';
        }
      }
    }

    if (!activeToken) {
      await sleep(3000);
      continue;
    }

    try {
      const tgRes = await fetch(
        `https://api.telegram.org/bot${activeToken}/getUpdates?offset=${offset}&timeout=15&allowed_updates=${encodeURIComponent(
          JSON.stringify(['message', 'callback_query'])
        )}`
      );
      const tgJson = await tgRes.json();
      if (!tgJson.ok) {
        console.error('[Local Bot Bridge] Telegram trả lỗi:', tgJson.description);
        await sleep(5000);
        continue;
      }

      for (const update of tgJson.result || []) {
        offset = update.update_id + 1;
        await fetch(`${WORKER_ORIGIN}/webhook/telegram`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(webhookSecret ? { 'X-Telegram-Bot-Api-Secret-Token': webhookSecret } : {}),
          },
          body: JSON.stringify(update),
        }).catch((err) => console.error('[Local Bot Bridge] Lỗi forward sang Worker:', err.message));
      }
    } catch {
      await sleep(2500);
    }
  }
}

main();
