import { useCallback, useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

/** ALIVE voice on mobile: the phone's own text-to-speech through expo-speech (no model download, no licence).
 *  Speech recognition is NOT built in: Expo Go has no recogniser, so on a phone the keyboard's microphone key does dictation. See KI-069. */
export type Viseme = 'closed' | 'open' | 'wide' | 'round';
export function cleanForSpeech(t: string): string {
  return t.replace(/```[\s\S]*?```/g, ' (code omitted) ').replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, ' link ')
    .replace(/\[\d+\]/g, '').replace(/[*_#>~|]+/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
}
import { pickVoice, pitchFor, type VoiceKind } from './voiceGender';
export type SpeakOpts = { clone?: (text: string) => Promise<string | null>; voice?: string | null; rate?: number; pitch?: number; lipSync?: boolean; gender?: VoiceKind };
let cachedVoices: { name: string; lang: string; identifier: string; localService?: boolean }[] = [];
Speech.getAvailableVoicesAsync().then((v) => { cachedVoices = v.map((x) => ({ name: `${x.name} ${x.identifier}`, lang: x.language, identifier: x.identifier, localService: true })); }).catch(() => undefined);
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false); const [viseme, setViseme] = useState<Viseme>('closed'); const timer = useRef<ReturnType<typeof setInterval> | null>(null); const my = useRef(0);
  const stopTimer = () => { if (timer.current) { clearInterval(timer.current); timer.current = null; } };
  const player = useRef<AudioPlayer | null>(null); const self = useRef<((t: string, o?: SpeakOpts, e?: () => void) => boolean) | null>(null);
  const stop = useCallback(() => { my.current++; stopTimer(); Speech.stop(); try { player.current?.pause(); player.current?.remove(); } catch { /* already gone */ } player.current = null; setSpeaking(false); setViseme('closed'); }, []);
  useEffect(() => stop, [stop]);
  const speak = useCallback((text: string, o: SpeakOpts = {}, onEnd?: () => void) => {
    const clean = cleanForSpeech(text); if (!clean) { onEnd?.(); return false; }
    stop(); const id = ++my.current; setSpeaking(true);
    if (o.clone) {   // the user's own recorded voice: audio from the server; any failure falls back to the phone voice so the companion is never silent
      const fallback = () => { if (my.current === id) self.current?.(text, { ...o, clone: undefined }, onEnd); };
      (async () => {
        try {
          const uri = await o.clone!(clean); if (my.current !== id) return; if (!uri) return fallback();
          await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); if (my.current !== id) return;
          const pl = createAudioPlayer({ uri }); player.current = pl;
          pl.addListener('playbackStatusUpdate', (s: any) => { if (s?.didJustFinish && my.current === id) { stopTimer(); try { pl.remove(); } catch { /* ok */ } player.current = null; setSpeaking(false); setViseme('closed'); onEnd?.(); } });
          pl.play();
          if (o.lipSync !== false) { const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; stopTimer(); timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 150); }
        } catch { fallback(); }
      })();
      return true;
    }
    const done = () => { if (my.current !== id) return; stopTimer(); setSpeaking(false); setViseme('closed'); onEnd?.(); };
    const found = o.voice ? undefined : pickVoice(cachedVoices, o.gender ?? 'neutral', 'en-US');
    Speech.speak(clean, {
      voice: o.voice ?? found?.identifier ?? undefined, rate: o.rate ?? 1, pitch: o.voice ? (o.pitch ?? 1) : pitchFor(o.gender ?? 'neutral', o.pitch ?? 1, !!found),
      onStart: () => { if (o.lipSync !== false && my.current === id) { const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; stopTimer(); timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 140); } },
      onDone: done, onStopped: done, onError: done,
    });
    return true;
  }, [stop]);
  self.current = speak;
  return { speaking, viseme, speak, stop };
}
export async function listVoices(): Promise<{ identifier: string; name: string; language: string }[]> { try { return (await Speech.getAvailableVoicesAsync()).map((v) => ({ identifier: v.identifier, name: v.name, language: v.language })); } catch { return []; } }
