import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { sha256Hex, signAdminJwt, timingSafeEqualStr, verifyAdminJwt } from '../crypto';
import type { Env } from '../types';

export const authRouter = new Hono<{ Bindings: Env }>();

function getJwtSecret(env: Env): string {
  return env.ADMIN_JWT_SECRET || `jwt_hmac_${env.ADMIN_PASSWORD || 'cloudflare_mmo_secret'}`;
}

authRouter.post('/login', async (c) => {
  const body = await c.req.json<{ password?: string }>().catch(() => ({ password: '' }));
  const password = String(body.password || '');
  if (!password) {
    return c.json({ ok: false, error: 'Vui lòng nhập mật khẩu quản trị.' }, 400);
  }

  const storedHashRow = await c.env.DB
    .prepare("SELECT value FROM settings WHERE key = 'admin_password_sha256'")
    .first<{ value: string }>()
    .catch(() => null);

  let matched = false;
  if (storedHashRow?.value) {
    const candidateHash = await sha256Hex(password);
    matched = await timingSafeEqualStr(candidateHash, storedHashRow.value);
  } else if (c.env.ADMIN_PASSWORD) {
    matched = await timingSafeEqualStr(password, c.env.ADMIN_PASSWORD);
  } else {
    return c.json(
      { ok: false, error: 'Chưa thiết lập mật khẩu gốc ADMIN_PASSWORD trên Cloudflare.' },
      500
    );
  }

  if (!matched) {
    return c.json({ ok: false, error: 'Mật khẩu quản trị không chính xác.' }, 401);
  }

  const token = await signAdminJwt({ role: 'admin' }, getJwtSecret(c.env));
  setCookie(c, 'mmo_admin_token', token, {
    httpOnly: true,
    sameSite: 'Strict',
    secure: c.req.url.startsWith('https://'),
    path: '/',
    maxAge: 86400 * 3,
  });

  return c.json({ ok: true, token });
});

authRouter.post('/logout', (c) => {
  deleteCookie(c, 'mmo_admin_token', { path: '/' });
  return c.json({ ok: true });
});

export function createJwtAuthMiddleware() {
  return async (c: { req: { path: string; header: (k: string) => string | undefined }; env: Env; json: (b: unknown, s?: number) => Response }, next: () => Promise<void>) => {
    if (c.req.path.endsWith('/login') || c.req.path.endsWith('/logout')) {
      return next();
    }
    const authHeader = c.req.header('Authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = getCookie(c as never, 'mmo_admin_token') || '';
    const token = bearer || cookieToken;

    if (!token) {
      return c.json({ ok: false, error: 'Unauthorized' }, 401);
    }

    const payload = await verifyAdminJwt(token, getJwtSecret(c.env));
    if (!payload || payload.role !== 'admin') {
      return c.json({ ok: false, error: 'Phiên đăng nhập đã hết hạn.' }, 401);
    }
    return next();
  };
}

export const accountRouter = new Hono<{ Bindings: Env }>();

accountRouter.get('/me', (c) => c.json({ ok: true, role: 'admin' }));

accountRouter.put('/password', async (c) => {
  const body = await c.req.json<{ newPassword?: string }>();
  const newPass = String(body.newPassword || '').trim();
  if (newPass.length < 6) {
    return c.json({ ok: false, error: 'Mật khẩu mới cần tối thiểu 6 ký tự.' }, 400);
  }
  const hash = await sha256Hex(newPass);
  const now = Math.floor(Date.now() / 1000);
  await c.env.DB
    .prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('admin_password_sha256', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2`
    )
    .bind(hash, now)
    .run();
  return c.json({ ok: true });
});
