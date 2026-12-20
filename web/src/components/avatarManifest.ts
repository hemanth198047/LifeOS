import { useEffect, useState } from 'react';

/** One entry of web/public/avatars/manifest.json. type 'glb' (default) is a 3D model; 'video' is a pair of short looping clips. */
export type AvatarEntry = { id: string; name: string; type?: 'glb' | 'video'; file?: string; idle?: string; talk?: string; poster?: string; gender?: string; license?: string; hair?: string };

let cached: Promise<AvatarEntry[]> | null = null;
/** Loaded once per page and shared, so many avatars on screen cost a single request. */
export const loadAvatars = (): Promise<AvatarEntry[]> => (cached ??= fetch('/avatars/manifest.json')
  .then((r) => (r.ok ? r.json() : { models: [] }))
  .then((m) => (Array.isArray(m.models) ? (m.models as AvatarEntry[]).filter((e) => e && /^[a-z0-9]{1,24}$/.test(e.id)) : []))
  .catch(() => { cached = null; return []; }));

/** null while loading, then the list (possibly empty). */
export function useAvatars(): AvatarEntry[] | null {
  const [list, setList] = useState<AvatarEntry[] | null>(null);
  useEffect(() => { let on = true; loadAvatars().then((v) => { if (on) setList(v); }); return () => { on = false; }; }, []);
  return list;
}
export const isVideo = (e?: AvatarEntry | null) => !!e && e.type === 'video' && !!e.idle;
