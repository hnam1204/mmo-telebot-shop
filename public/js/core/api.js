import { state } from './state.js';

let onUnauthorizedCallback = () => {};

export function setUnauthorizedHandler(fn) {
  onUnauthorizedCallback = fn;
}

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }
  const res = await fetch(`/api/admin${path}`, {
    ...options,
    headers,
  });
  if (res.status === 401 && !path.endsWith('/login')) {
    onUnauthorizedCallback();
    throw new Error('Unauthorized');
  }
  const data = await res.json().catch(() => ({ ok: false, error: 'Lỗi kết nối máy chủ' }));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Lỗi ${res.status}`);
  }
  return data;
}

export async function downloadProtectedFile(path, filename) {
  const res = await fetch(`/api/admin${path}`, {
    headers: state.token ? { Authorization: `Bearer ${state.token}` } : {},
  });
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}
