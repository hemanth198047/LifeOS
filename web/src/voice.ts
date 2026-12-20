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

export type SpeakOpts = { voice?: string | null; rate?: number; pitch?: number; lipSync?: boolean };
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false); const [viseme, setViseme] = useState<Viseme>('closed');
  const token = useRef(0); const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = useCallback(() => { token.current++; if (timer.current) { clearInterval(timer.current); timer.current = null; } if (ttsSupported()) speechSynthesis.cancel(); setSpeaking(false); setViseme('closed'); }, []);
  useEffect(() => stop, [stop]);
  const speak = useCallback((text: string, o: SpeakOpts = {}, onEnd?: () => void) => {
    const pieces = chunk(cleanForSpeech(text)); if (!ttsSupported() || pieces.length === 0) { onEnd?.(); return false; }
    stop(); const my = ++token.current; const voice = o.voice ? speechSynthesis.getVoices().find((v) => v.name === o.voice) : undefined; let gotBoundary = false; setSpeaking(true);
    let finished = false; const finish = () => { if (token.current !== my) return; finished = true; if (timer.current) { clearInterval(timer.current); timer.current = null; } setSpeaking(false); setViseme('closed'); onEnd?.(); };
    pieces.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p); if (voice) { u.voice = voice; u.lang = voice.lang; } u.rate = o.rate ?? 1; u.pitch = o.pitch ?? 1;
      u.onboundary = (e: SpeechSynthesisEvent) => { if (token.current !== my || e.name === 'sentence') return; gotBoundary = true; if (o.lipSync !== false) setViseme(visemeFor(p.slice(e.charIndex).split(/[^\p{L}]/u)[0] ?? '')); };
      if (i === 0) u.onstart = () => { if (o.lipSync !== false) setTimeout(() => { if (!gotBoundary && token.current === my && !finished && !timer.current) { const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 140); } }, 450); };
      if (i === pieces.length - 1) { u.onend = finish; } u.onerror = (e) => { if ((e as SpeechSynthesisErrorEvent).error !== 'interrupted' && (e as SpeechSynthesisErrorEvent).error !== 'canceled') finish(); };
      speechSynthesis.speak(u);
    });
    return true;
  }, [stop]);
  return { speaking, viseme, speak, stop };
}

/** Push-to-talk. Never listens until the user presses; status is always visible to the caller. Some browsers send audio to their vendor's server for recognition. */
export function useListener(onFinal: (text: string) => void, lang?: string) {
  const [listening, setListening] = useState(false); const [interim, setInterim] = useState(''); const [error, setError] = useState<string | null>(null);
  const rec = useRef<any>(null); const cb = useRef(onFinal); cb.current = onFinal;
  const stop = useCallback(() => { try { rec.current?.stop(); } catch { /* already stopped */ } }, []);
  const start = useCallback(() => {
    const C = sttCtor(); if (!C) { setError('Speech recognition is not available in this browser. You can type instead.'); return; }
    if (rec.current) return; setError(null); setInterim('');
    const r = new C(); r.lang = lang || navigator.language || 'en-US'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1; let finalText = '';
    r.onresult = (e: any) => { let i = ''; for (let k = e.resultIndex; k < e.results.length; k++) { const t = e.results[k][0].transcript; if (e.results[k].isFinal) finalText += t; else i += t; } setInterim(i); };
    r.onerror = (e: any) => setError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone permission was blocked. Allow it in your browser to use voice.' : e.error === 'no-speech' ? 'I did not hear anything.' : e.error === 'network' ? 'The browser speech service is unreachable.' : `Voice problem: ${e.error}`);
    r.onend = () => { rec.current = null; setListening(false); setInterim(''); if (finalText.trim()) cb.current(finalText.trim()); };
    rec.current = r; try { r.start(); setListening(true); } catch { rec.current = null; setError('Could not start the microphone.'); }
  }, [lang]);
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* ignore */ } }, []);
  return { supported: !!sttCtor(), listening, interim, error, start, stop };
}
