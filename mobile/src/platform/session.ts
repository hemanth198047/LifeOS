import type { Api } from '../core/sync';
import { ApiError } from '../core/types';
import type { Secrets } from '../core/types';
import type { Store } from '../core/store';

/** Server address, sign-in and token refresh. Tokens live in the secure keystore, never in the database. */
/** Adds a local file to a FormData. Newer Expo builds send requests with expo/fetch, which rejects the old {uri,name,type} object ("Unsupported FormDataPart implementation"), so use an expo-file-system File (a Blob) and fall back to the old form. */
function addFile(fd: FormData, field: string, uri: string, name: string, mime: string) {
  try { const { File } = require('expo-file-system'); const f = new File(uri); (fd as any).append(field, f, name); }
  catch { fd.append(field, { uri, name, type: mime } as any); }
}
export class Session implements Api {
  serverUrl = ''; email = ''; private access: string | null = null; private refresh: string | null = null; private refreshing: Promise<boolean> | null = null;
  constructor(private secrets: Secrets, private store: Store) {}

  async load() { this.serverUrl = (await this.store.kvGet('server_url')) ?? ''; this.email = (await this.store.kvGet('email')) ?? ''; this.access = await this.secrets.get('access'); this.refresh = await this.secrets.get('refresh'); }
  get signedIn() { return !!this.refresh && !!this.serverUrl; }

  static normalize(url: string) { let u = url.trim().replace(/\/+$/, ''); if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return u; }
  private async tokens(r: any) { this.access = r.accessToken; this.refresh = r.refreshToken; await this.secrets.set('access', r.accessToken); await this.secrets.set('refresh', r.refreshToken); }

  async signIn(serverUrl: string, email: string, password: string, register = false, name = '') {
    this.serverUrl = Session.normalize(serverUrl);
    const body = register ? { email, password, displayName: name || email.split('@')[0], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } : { email, password };
    const r = await this.raw('POST', register ? '/auth/register' : '/auth/login', body, false); await this.tokens(r); this.email = email;
    await this.store.kvSet('server_url', this.serverUrl); await this.store.kvSet('email', email);
  }
  async signOut() { try { if (this.refresh) await this.raw('POST', '/auth/logout', { refreshToken: this.refresh }, false); } catch { /* offline sign-out is fine */ } this.access = this.refresh = null; await this.secrets.del('access'); await this.secrets.del('refresh'); await this.store.kvDel('email'); this.email = ''; }

  async serverInfo(url: string) { const r = await fetch(Session.normalize(url) + '/api/v1/system/info'); if (!r.ok) throw new ApiError(r.status, 'Not a Livoriyo server'); return r.json(); }

  private async raw(method: string, path: string, body?: any, auth = true): Promise<any> {
    let res: Response;
    try { res = await fetch(this.serverUrl + '/api/v1' + path, { method, headers: { 'Content-Type': 'application/json', ...(auth && this.access ? { Authorization: 'Bearer ' + this.access } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { throw new ApiError(0, 'Cannot reach the server'); }
    if (res.status === 401 && auth) { if (await this.refreshTokens()) return this.raw(method, path, body, true); throw new ApiError(401, 'Signed out: please sign in again'); }
    const text = await res.text(); const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new ApiError(res.status, data?.message ?? data?.error ?? `HTTP ${res.status}`); return data;
  }
  private refreshTokens(): Promise<boolean> {
    if (!this.refresh) return Promise.resolve(false);
    this.refreshing ??= (async () => { try { const r = await fetch(this.serverUrl + '/api/v1/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: this.refresh }) }); if (!r.ok) { if (r.status === 401 || r.status === 403) { this.access = this.refresh = null; await this.secrets.del('refresh'); } return false; } await this.tokens(await r.json()); return true; } catch { return false; } finally { this.refreshing = null; } })();
    return this.refreshing;
  }
  /** Any method; used by the online-only modules. Returns parsed JSON (or null). */
  request<T = any>(method: string, path: string, body?: any) { return this.raw(method, path, body) as Promise<T>; }
  /** Authenticated text download (CSV, ICS, JSON export). */
  async text(path: string): Promise<string> {
    const go = () => fetch(this.serverUrl + '/api/v1' + path, { headers: { Authorization: 'Bearer ' + this.access } });
    let r = await go(); if (r.status === 401 && (await this.refreshTokens())) r = await go();
    if (!r.ok) throw new ApiError(r.status, `HTTP ${r.status}`); return r.text();
  }
  /** Multipart upload of a local file (documents). */
  async upload(path: string, uri: string, name: string, mime: string) {
    const go = () => { const fd = new FormData(); addFile(fd, 'file', uri, name, mime); return fetch(this.serverUrl + '/api/v1' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + this.access }, body: fd }); };
    let r = await go(); if (r.status === 401 && (await this.refreshTokens())) r = await go();
    if (!r.ok) { const b = await r.json().catch(() => null); throw new ApiError(r.status, b?.error ?? (r.status === 413 ? 'File is too large (max 25 MB)' : `HTTP ${r.status}`)); }
  }
  /** Authenticated request that returns the raw Response (audio), with token refresh. */
  async rawFetch(method: string, path: string, body?: any): Promise<Response> {
    const go = () => fetch(this.serverUrl + '/api/v1' + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.access }, body: body === undefined ? undefined : JSON.stringify(body) });
    let r = await go(); if (r.status === 401 && (await this.refreshTokens())) r = await go(); return r;
  }
  /** Multipart upload of one local file plus text fields; returns parsed JSON. */
  async uploadWith(path: string, field: string, uri: string, name: string, mime: string, fields: Record<string, string>) {
    const go = () => { const fd = new FormData(); addFile(fd, field, uri, name, mime); for (const [k, v] of Object.entries(fields)) fd.append(k, v); return fetch(this.serverUrl + '/api/v1' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + this.access }, body: fd }); };
    let r = await go(); if (r.status === 401 && (await this.refreshTokens())) r = await go();
    const b = await r.json().catch(() => null); if (!r.ok) throw new ApiError(r.status, b?.error ?? `HTTP ${r.status}`); return b;
  }
  /** Download a binary file to the app cache and return its local uri (for sharing/opening). */
  fileUrl(path: string) { return this.serverUrl + '/api/v1' + path; }
  authHeader() { return { Authorization: 'Bearer ' + this.access } as Record<string, string>; }
  post<T = any>(path: string, body: any) { return this.raw('POST', path, body) as Promise<T>; }
  get<T = any>(path: string) { return this.raw('GET', path) as Promise<T>; }
}
