// Minimal typed API client with transparent access-token refresh.
export type User = { id: string; email: string; display_name: string; locale: string; timezone: string };
type Tokens = { accessToken: string; refreshToken: string; user: User };

const KEY = 'lifeos.auth'; // see KNOWN_ISSUES KI-005 (localStorage trade-off)
let tokens: Tokens | null = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } })();
const listeners = new Set<() => void>();

export const auth = {
  get user() { return tokens?.user ?? null; },
  subscribe(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); },
};
function setTokens(t: Tokens | null) {
  tokens = t;
  try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) { super(message); }
}

async function raw(path: string, init: RequestInit & { token?: string | null } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await fetch(`/api/v1${path}`, { ...init, headers });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`, body?.fields);
  return body;
}

let refreshing: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  if (!tokens) return false;
  refreshing ??= raw('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: tokens.refreshToken }) })
    .then((t) => { setTokens(t); return true; })
    .catch(() => { setTokens(null); return false; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const call = () => raw(path, { method, body: body === undefined ? undefined : JSON.stringify(body), token: tokens?.accessToken });
  try { return await call(); }
  catch (e) {
    if (e instanceof ApiError && e.status === 401 && (await refresh())) return call();
    throw e;
  }
}

export async function login(email: string, password: string) { setTokens(await raw('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })); }
export async function register(input: { email: string; password: string; displayName: string }) {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  setTokens(await raw('/auth/register', { method: 'POST', body: JSON.stringify({ ...input, timezone, locale: navigator.language.split('-')[0] }) }));
}
export async function logout() {
  if (tokens) await raw('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: tokens.refreshToken }) }).catch(() => undefined);
  setTokens(null);
}

/** Authenticated text download (e.g. .ics export), with the same refresh handling. */
export async function download(path: string): Promise<string> {
  const call = () => fetch(`/api/v1${path}`, { headers: { Authorization: `Bearer ${tokens?.accessToken ?? ''}` } });
  let res = await call();
  if (res.status === 401 && (await refresh())) res = await call();
  if (!res.ok) throw new ApiError(res.status, `HTTP ${res.status}`);
  return res.text();
}

/** Authenticated binary request (downloads / multipart uploads) with the same refresh handling. */
export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const call = () => fetch(`/api/v1${path}`, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${tokens?.accessToken ?? ''}` } });
  let res = await call();
  if (res.status === 401 && (await refresh())) res = await call();
  return res;
}
