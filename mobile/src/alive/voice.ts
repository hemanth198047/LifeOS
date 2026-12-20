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
export type SpeakOpts = { polite?: boolean; clone?: (text: string) => Promise<string | null>; voice?: string | null; rate?: number; pitch?: number; lipSync?: boolean; gender?: VoiceKind };
let cachedVoices: { name: string; lang: string; identifier: string; localService?: boolean }[] = [];
Speech.getAvailableVoicesAsync().then((v) => { cachedVoices = v.map((x) => ({ name: `${x.name} ${x.identifier}`, lang: x.language, identifier: x.identifier, localService: true })); }).catch(() => undefined);
/** Splits into whole sentences grouped up to `max` characters (a very long sentence is cut at a comma or space). */
export function sentences(t: string, max: number): string[] {
  const out: string[] = []; let cur = ''; const push = (x: string) => { if (x.trim()) out.push(x.trim()); };
  for (const s of t.split(/(?<=[.!?])\s+/)) {
    if (s.length > max) { push(cur); cur = ''; let rest = s; while (rest.length > max) { const cut = Math.max(rest.lastIndexOf(', ', max), rest.lastIndexOf(' ', max)); const at = cut > max * 0.4 ? cut + 1 : max; push(rest.slice(0, at)); rest = rest.slice(at); } cur = rest; continue; }
    if (cur && (cur + ' ' + s).length > max) { push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s;
  }
  push(cur); return out;
}
/** The phone has ONE speech engine shared by every component: only the speaker that owns it may stop it, and greetings/proactive lines never talk over a reply. */
let engineOwner: symbol | null = null; const ownerStops = new Map<symbol, () => void>();
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false); const [viseme, setViseme] = useState<Viseme>('closed'); const timer = useRef<ReturnType<typeof setInterval> | null>(null); const my = useRef(0); const me = useRef(Symbol('speaker'));
  const stopTimer = () => { if (timer.current) { clearInterval(timer.current); timer.current = null; } };
  const player = useRef<AudioPlayer | null>(null); const self = useRef<((t: string, o?: SpeakOpts, e?: () => void) => boolean) | null>(null);
  const stop = useCallback(() => { my.current++; stopTimer(); if (engineOwner === me.current) { Speech.stop(); engineOwner = null; } try { player.current?.pause(); player.current?.remove(); } catch { /* already gone */ } player.current = null; setSpeaking(false); setViseme('closed'); }, []);
  useEffect(() => { const id = me.current; ownerStops.set(id, stop); return () => { ownerStops.delete(id); stop(); }; }, [stop]);
  const speak = useCallback((text: string, o: SpeakOpts = {}, onEnd?: () => void) => {
    const clean = cleanForSpeech(text); if (!clean) { onEnd?.(); return false; }
    const other = engineOwner && engineOwner !== me.current ? engineOwner : null;
    if (other && o.polite) { onEnd?.(); return false; }
    if (other) { ownerStops.get(other)?.(); Speech.stop(); }
    stop(); engineOwner = me.current; const id = ++my.current; setSpeaking(true);
    if (o.clone) {   // the user's own recorded voice: audio from the server; any failure falls back to the phone voice so the companion is never silent
      const fallback = () => { if (my.current === id) self.current?.(text, { ...o, clone: undefined }, onEnd); };
      (async () => {
        try {
          const uri = await o.clone!(clean); if (my.current !== id) return; if (!uri) return fallback();
          await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }); if (my.current !== id) return;
          const pl = createAudioPlayer({ uri }); player.current = pl;
          pl.addListener('playbackStatusUpdate', (s: any) => { if (s?.didJustFinish && my.current === id) { if (engineOwner === me.current) engineOwner = null; stopTimer(); try { pl.remove(); } catch { /* ok */ } player.current = null; setSpeaking(false); setViseme('closed'); onEnd?.(); } });
          pl.play();
          if (o.lipSync !== false) { const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; stopTimer(); timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 150); }
        } catch { fallback(); }
      })();
      return true;
    }
    const done = () => { if (my.current !== id) return; if (engineOwner === me.current) engineOwner = null; stopTimer(); setSpeaking(false); setViseme('closed'); onEnd?.(); };
    const found = o.voice ? undefined : pickVoice(cachedVoices, o.gender ?? 'neutral', 'en-US');
    // Whole sentences, all handed to the phone's own speech queue at once: the engine joins them without gaps, and no sentence is ever cut mid-word.
    const pieces = sentences(clean, 400); const voice = o.voice ?? found?.identifier ?? undefined; const rate = o.rate ?? 1; const pitch = o.voice ? (o.pitch ?? 1) : pitchFor(o.gender ?? 'neutral', o.pitch ?? 1, !!found);
    const lip = () => { if (o.lipSync !== false && my.current === id && !timer.current) { const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 140); } };
    setTimeout(() => {   // a short beat after any earlier speech was stopped, or the first words can be swallowed
      if (my.current !== id) return;
      pieces.forEach((p, i) => Speech.speak(p, { voice, rate, pitch, onStart: i === 0 ? lip : undefined, onDone: i === pieces.length - 1 ? done : undefined, onStopped: done, onError: done }));
    }, 60);
    return true;
  }, [stop]);
  self.current = speak;
  return { speaking, viseme, speak, stop };
}
export async function listVoices(): Promise<{ identifier: string; name: string; language: string }[]> { try { return (await Speech.getAvailableVoicesAsync()).map((v) => ({ identifier: v.identifier, name: v.name, language: v.language })); } catch { return []; } }
