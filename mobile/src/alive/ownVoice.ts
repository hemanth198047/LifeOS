import { File, Paths } from 'expo-file-system';
import type { Session } from '../platform/session';

/** Asks the server to say `text` in the user's own recorded voice; returns a local audio file, or null (server says use the built-in voice, or any error). */
export async function fetchClone(session: Session, text: string): Promise<string | null> {
  try {
    const r = await session.rawFetch('POST', '/me/companion/voice/speak', { text }); if (r.status !== 200) return null;
    const ct = r.headers.get('content-type') ?? ''; const ext = ct.includes('wav') ? 'wav' : ct.includes('mpeg') ? 'mp3' : 'm4a';
    const f = new File(Paths.cache, `own-voice-${Date.now()}.${ext}`); if (f.exists) f.delete(); f.create(); f.write(new Uint8Array(await r.arrayBuffer())); return f.uri;
  } catch { return null; }
}
