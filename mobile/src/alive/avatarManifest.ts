import { useEffect, useState } from 'react';
import { useApp } from '../app';

/** Same manifest as the web app (web/public/avatars/manifest.json), read from the Livoriyo server the phone is signed in to. */
export type AvatarEntry = { id: string; name: string; type?: 'glb' | 'video'; idle?: string; talk?: string; poster?: string };
const cache = new Map<string, Promise<AvatarEntry[]>>();
const load = (base: string): Promise<AvatarEntry[]> => {
  let p = cache.get(base);
  if (!p) { p = fetch(base + '/avatars/manifest.json').then((r) => (r.ok ? r.json() : { models: [] })).then((m) => (Array.isArray(m.models) ? (m.models as AvatarEntry[]).filter((e) => e && /^[a-z0-9]{1,24}$/.test(e.id)) : [])).catch(() => { cache.delete(base); return []; }); cache.set(base, p); }
  return p;
};
/** null while loading (or no server yet), then the list. Entries are only ever used when the phone can reach the server's web address. */
export function useAvatars(): { list: AvatarEntry[] | null; base: string } {
  const { session } = useApp(); const base = (session.serverUrl || '').replace(/\/+$/, ''); const [list, setList] = useState<AvatarEntry[] | null>(null);
  useEffect(() => { let on = true; if (!base) { setList([]); return; } load(base).then((v) => { if (on) setList(v); }); return () => { on = false; }; }, [base]);
  return { list, base };
}
export const isVideo = (e?: AvatarEntry | null): e is AvatarEntry => !!e && e.type === 'video' && !!e.idle;
