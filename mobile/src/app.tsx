import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import { Store } from './core/store';
import { Syncer } from './core/sync';
import { migrate } from './core/schema';
import { openDb } from './platform/expoDb';
import { secrets } from './platform/secrets';
import { Session } from './platform/session';
import { rescheduleReminders } from './platform/reminders';
import { refreshHealthAlerts } from './platform/healthAlerts';

export type AppCtx = { store: Store; session: Session; syncer: Syncer; syncNow: (quiet?: boolean) => Promise<string | null>; syncing: boolean; signedIn: boolean; refreshAuth: () => void };
const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => { const c = useContext(Ctx); if (!c) throw new Error('No app context'); return c; };

/** Re-runs a local query whenever the data changes (edits here or sync from the server). */
export function useLive<T>(fn: (store: Store) => Promise<T>, deps: any[] = []): T | undefined {
  const { store } = useApp(); const [v, setV] = useState<T>(); const seq = useRef(0);
  const load = useCallback(() => { const my = ++seq.current; fn(store).then((r) => { if (my === seq.current) setV(r); }).catch(() => {}); }, [store, ...deps]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); return store.subscribe(load); }, [load, store]);
  return v;
}

export function AppProvider({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const [ctx, setCtx] = useState<{ store: Store; session: Session; syncer: Syncer } | null>(null); const [syncing, setSyncing] = useState(false); const [auth, setAuth] = useState(0);
  useEffect(() => { (async () => {
    const db = await openDb(); await migrate(db); const store = new Store(db, () => Crypto.randomUUID()); const session = new Session(secrets, store); await session.load();
    setCtx({ store, session, syncer: new Syncer(store, session) });
  })(); }, []);

  const syncNow = useCallback(async (quiet = false): Promise<string | null> => {
    if (!ctx || !ctx.session.signedIn) return null; setSyncing(true);
    try { await ctx.syncer.run(); return null; } catch (e: any) { return quiet ? null : (e?.message ?? 'Sync failed'); } finally { setSyncing(false); }
  }, [ctx]);

  useEffect(() => {
    if (!ctx) return; const { store } = ctx; let timer: any;
    const health = () => { if (ctx.session.signedIn) refreshHealthAlerts(store, ctx.session); };
    const rebuild = () => { rescheduleReminders(store).catch(() => {}); };
    const unsubData = store.subscribe(() => { clearTimeout(timer); timer = setTimeout(rebuild, 1500); });
    const unsubLocal = store.onLocalChange(() => { clearTimeout(lt.current); lt.current = setTimeout(() => syncNow(true), 3000); });   // upload soon after an edit
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { syncNow(true); health(); } });
    const iv = setInterval(() => { if (AppState.currentState === 'active') syncNow(true); }, 5 * 60 * 1000);
    syncNow(true); rebuild(); health();
    return () => { unsubData(); unsubLocal(); sub.remove(); clearInterval(iv); clearTimeout(timer); clearTimeout(lt.current); };
  }, [ctx, syncNow]);
  const lt = useRef<any>(null);

  const value = useMemo(() => ctx ? ({ ...ctx, syncNow, syncing, signedIn: ctx.session.signedIn, refreshAuth: () => setAuth((a) => a + 1) }) : null, [ctx, syncNow, syncing, auth]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!value) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
