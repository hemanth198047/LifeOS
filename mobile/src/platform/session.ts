import type { Api } from '../core/sync';
import { ApiError } from '../core/types';
import type { Secrets } from '../core/types';
import type { Store } from '../core/store';

/** Server address, sign-in and token refresh. Tokens live in the secure keystore, never in the database. */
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

  async serverInfo(url: string) { const r = await fetch(Session.normalize(url) + '/api/v1/system/info'); if (!r.ok) throw new ApiError(r.status, 'Not a LifeOS server'); return r.json(); }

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
  post<T = any>(path: string, body: any) { return this.raw('POST', path, body) as Promise<T>; }
  get<T = any>(path: string) { return this.raw('GET', path) as Promise<T>; }
}
