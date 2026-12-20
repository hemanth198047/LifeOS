import { useCallback, useEffect, useRef, useState } from 'react';

/** ALIVE A3 voice. Uses the browser's own speech engines (no model download, no licence). Availability varies by browser and OS; see docs/VOICE_CAPABILITY_MATRIX.md. */
export type Viseme = 'closed' | 'open' | 'wide' | 'round';

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
export const sttCtor = (): any => (typeof window === 'undefined' ? null : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null);

/** Strips markdown, links, citations and emoji so the voice reads naturally. */
export function cleanForSpeech(t: string): string {
  return t.replace(/```[\s\S]*?```/g, ' (code omitted) ').replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, ' link ')
    .replace(/\[\d+\]/g, '').replace(/[*_#>~|]+/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
}
/** Splits into short pieces: some browsers stop long utterances after about 15 seconds. */
export function chunk(t: string, max = 220): string[] {
  const out: string[] = []; let cur = '';
  for (const s of t.split(/(?<=[.!?])\s+/)) { if ((cur + ' ' + s).trim().length > max && cur) { out.push(cur); cur = s; } else cur = (cur + ' ' + s).trim(); }
  if (cur) out.push(cur); return out.flatMap((c) => c.length > max * 1.5 ? c.match(new RegExp(`.{1,${max}}(\\s|$)`, 'g')) ?? [c] : [c]).map((c) => c.trim()).filter(Boolean);
}
/** Very small viseme guess from the word being spoken (first vowel). Real phoneme timing arrives with an offline engine. */
export function visemeFor(word: string): Viseme {
  const m = /[aeiouy]/i.exec(word); if (!m) return 'closed';
  const v = m[0].toLowerCase(); return v === 'a' ? 'open' : v === 'o' || v === 'u' ? 'round' : 'wide';
}

export function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!ttsSupported()) return; const load = () => setVoices(speechSynthesis.getVoices());
    load(); speechSynthesis.addEventListener?.('voiceschanged', load); return () => speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, []);
  return voices;
}

import { pickVoice, pitchFor, type VoiceKind } from './voiceGender';
export type SpeakOpts = { voice?: string | null; rate?: number; pitch?: number; lipSync?: boolean; gender?: VoiceKind };
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false); const [viseme, setViseme] = useState<Viseme>('closed');
  const token = useRef(0); const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = useCallback(() => { token.current++; if (timer.current) { clearInterval(timer.current); timer.current = null; } if (ttsSupported()) speechSynthesis.cancel(); setSpeaking(false); setViseme('closed'); }, []);
  useEffect(() => stop, [stop]);
  const speak = useCallback((text: string, o: SpeakOpts = {}, onEnd?: () => void) => {
    const pieces = chunk(cleanForSpeech(text)); if (!ttsSupported() || pieces.length === 0) { onEnd?.(); return false; }
    stop(); const my = ++token.current; const all = speechSynthesis.getVoices(); const voice = o.voice ? all.find((v) => v.name === o.voice) : pickVoice(all, o.gender ?? 'neutral', navigator.language || 'en-US'); const pitch = o.voice ? (o.pitch ?? 1) : pitchFor(o.gender ?? 'neutral', o.pitch ?? 1, !!voice); let gotBoundary = false; setSpeaking(true);
    let finished = false; const finish = () => { if (token.current !== my) return; finished = true; if (timer.current) { clearInterval(timer.current); timer.current = null; } setSpeaking(false); setViseme('closed'); onEnd?.(); };
    pieces.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p); if (voice) { u.voice = voice; u.lang = voice.lang; } u.rate = o.rate ?? 1; u.pitch = pitch;
      u.onboundary = (e: SpeechSynthesisEvent) => { if (token.current !== my || e.name === 'sentence') return; gotBoundary = true; if (o.lipSync !== false) setViseme(visemeFor(p.slice(e.charIndex).split(/[^\p{L}]/u)[0] ?? '')); };
      if (i === 0) u.onstart = () => { if (o.lipSync !== false) setTimeout(() => { if (!gotBoundary && token.current === my && !finished && !timer.current) { const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 140); } }, 450); };
      if (i === pieces.length - 1) { u.onend = finish; } u.onerror = (e) => { if ((e as SpeechSynthesisErrorEvent).error !== 'interrupted' && (e as SpeechSynthesisErrorEvent).error !== 'canceled') finish(); };
      speechSynthesis.speak(u);
    });
    return true;
  }, [stop]);
  return { speaking, viseme, speak, stop };
}

/** What to tell the user when the browser will not give the microphone. Browsers never show their prompt again once it was declined, so the fix is in the site settings. */
export const MIC_HELP = 'Microphone is blocked for this site. Click the lock (or tune) icon at the left of the address bar, open Site settings, set Microphone to Allow, then reload this page and try again.';
async function ensureMic(): Promise<string | null> {
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'Your browser only allows the microphone on secure pages. Open LifeOS with https:// or at http://localhost, not a plain http:// address.';
  if (!navigator.mediaDevices?.getUserMedia) return 'This browser cannot open the microphone here. Try Chrome or Edge, or type instead.';
  try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach((t) => t.stop()); return null; }   // this call is what makes the browser show its Allow / Block prompt
  catch (e: any) { return e?.name === 'NotFoundError' ? 'No microphone was found. Plug one in or check your system sound settings.' : e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? MIC_HELP : e?.name === 'NotReadableError' ? 'The microphone is being used by another app. Close it and try again.' : 'Could not open the microphone.'; }
}

/** Push-to-talk. Never listens until the user presses; status is always visible to the caller. Some browsers send audio to their vendor's server for recognition. */
export function useListener(onFinal: (text: string) => void, lang?: string) {
  const [listening, setListening] = useState(false); const [interim, setInterim] = useState(''); const [error, setError] = useState<string | null>(null);
  const rec = useRef<any>(null); const cb = useRef(onFinal); cb.current = onFinal;
  const stop = useCallback(() => { try { rec.current?.stop(); } catch { /* already stopped */ } }, []);
  const starting = useRef(false);
  const start = useCallback(async () => {
    const C = sttCtor(); if (!C) { setError('Speech recognition is not available in this browser. You can type instead.'); return; }
    if (rec.current || starting.current) return; starting.current = true; setError(null); setInterim('');
    const problem = await ensureMic(); starting.current = false; if (problem) { setError(problem); return; }
    const r = new C(); r.lang = lang || navigator.language || 'en-US'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1; let finalText = '';
    r.onresult = (e: any) => { let i = ''; for (let k = e.resultIndex; k < e.results.length; k++) { const t = e.results[k][0].transcript; if (e.results[k].isFinal) finalText += t; else i += t; } setInterim(i); };
    r.onerror = (e: any) => setError(e.error === 'not-allowed' ? MIC_HELP : e.error === 'service-not-allowed' ? 'Your browser blocked its speech service. Chrome and Edge support it on https:// or localhost pages.' : e.error === 'no-speech' ? 'I did not hear anything.' : e.error === 'network' ? 'The browser speech service is unreachable.' : `Voice problem: ${e.error}`);
    r.onend = () => { rec.current = null; setListening(false); setInterim(''); if (finalText.trim()) cb.current(finalText.trim()); };
    rec.current = r; try { r.start(); setListening(true); } catch { rec.current = null; setError('Could not start the microphone.'); }
  }, [lang]);
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* ignore */ } }, []);
  return { supported: !!sttCtor(), listening, interim, error, start, stop };
}
