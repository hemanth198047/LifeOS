import { authedFetch } from './api';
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
export type SpeakOpts = { polite?: boolean; cloned?: boolean; voice?: string | null; rate?: number; pitch?: number; lipSync?: boolean; gender?: VoiceKind };
/** Splits into whole sentences, grouped up to `max` characters; never cuts inside a sentence unless a single sentence is longer than `max` (then at a comma or space). */
export function sentences(t: string, max: number): string[] {
  const out: string[] = []; let cur = '';
  const push = (x: string) => { if (x.trim()) out.push(x.trim()); };
  for (const s of t.split(/(?<=[.!?])\s+/)) {
    if (s.length > max) { push(cur); cur = ''; let rest = s; while (rest.length > max) { const cut = Math.max(rest.lastIndexOf(', ', max), rest.lastIndexOf(' ', max)); const at = cut > max * 0.4 ? cut + 1 : max; push(rest.slice(0, at)); rest = rest.slice(at); } cur = rest; continue; }
    if (cur && (cur + ' ' + s).length > max) { push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s;
  }
  push(cur); return out;
}
/**
 * Speaks text smoothly. What used to make it break up: replies were cut into pieces that were all queued at once (a gap at every cut), the browser can drop an utterance that is not
 * referenced any more, and online voices stop after about 15 seconds. So: a stored (offline) voice is chosen whenever one exists and the whole reply is one utterance; an online voice gets whole
 * sentences spoken one after another with a keep-alive; utterances are kept referenced until they finish; and a watchdog finishes the turn if the browser never reports the end.
 */
/** The browser has ONE speech engine shared by every component. Whoever is speaking owns it; another component must not cut that speech off (a page change, a greeting, a proactive line). */
let engineOwner: symbol | null = null; const ownerStops = new Map<symbol, () => void>();
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false); const [viseme, setViseme] = useState<Viseme>('closed');
  const token = useRef(0); const timer = useRef<ReturnType<typeof setInterval> | null>(null); const keep = useRef<ReturnType<typeof setInterval> | null>(null); const dog = useRef<ReturnType<typeof setTimeout> | null>(null); const live = useRef<SpeechSynthesisUtterance[]>([]);
  const me = useRef(Symbol('speaker')); const abort = useRef<AbortController | null>(null); const audio = useRef<HTMLAudioElement | null>(null); const blobUrl = useRef<string | null>(null); const self = useRef<((t: string, o?: SpeakOpts, e?: () => void) => boolean) | null>(null);
  const clear = () => { for (const r of [timer, keep]) if (r.current) { clearInterval(r.current); r.current = null; } if (dog.current) { clearTimeout(dog.current); dog.current = null; } };
  const stop = useCallback(() => { token.current++; clear(); abort.current?.abort(); abort.current = null; if (audio.current) { audio.current.pause(); audio.current = null; } if (blobUrl.current) { URL.revokeObjectURL(blobUrl.current); blobUrl.current = null; } live.current = []; if (ttsSupported() && engineOwner === me.current) { speechSynthesis.cancel(); engineOwner = null; } setSpeaking(false); setViseme('closed'); }, []);
  useEffect(() => { const id = me.current; ownerStops.set(id, stop); return () => { ownerStops.delete(id); }; }, [stop]);
  useEffect(() => stop, [stop]);
  const speak = useCallback((text: string, o: SpeakOpts = {}, onEnd?: () => void) => {
    const clean = cleanForSpeech(text);
    const other = engineOwner && engineOwner !== me.current ? engineOwner : null;
    if (other && clean && o.polite) { onEnd?.(); return false; }   // a greeting or a proactive line never talks over a reply that is already being spoken
    if (other) ownerStops.get(other)?.();                            // a real new request takes over cleanly; the other speaker resets its own state
    const wasBusy = ttsSupported() && (speechSynthesis.speaking || speechSynthesis.pending);
    if (o.cloned && clean) {   // the user's own recorded voice: audio from the server; any failure falls back to the built-in voice so the companion is never silent
      stop(); engineOwner = me.current; const my = ++token.current; setSpeaking(true);
      const ctl = new AbortController(); abort.current = ctl; const to = setTimeout(() => ctl.abort(), 30000);
      const fallback = () => { if (token.current === my) self.current?.(text, { ...o, cloned: false }, onEnd); };
      (async () => {
        try {
          const r = await authedFetch('/me/companion/voice/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: clean }), signal: ctl.signal }); clearTimeout(to);
          if (token.current !== my) return; if (r.status !== 200) return fallback();
          const blob = await r.blob(); if (token.current !== my) return;
          const url = URL.createObjectURL(blob); blobUrl.current = url; const a = new Audio(url); audio.current = a;
          a.onended = () => { if (token.current !== my) return; clear(); stop(); onEnd?.(); };   // same hand-off as the end of a built-in utterance, so the hands-free loop carries on
          a.onerror = () => fallback();
          await a.play();
          if (o.lipSync !== false && token.current === my) { const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 150); }
        } catch { clearTimeout(to); fallback(); }
      })();
      return true;
    }
    if (!ttsSupported() || !clean) { if (engineOwner === me.current) engineOwner = null; onEnd?.(); return false; }
    const busy = wasBusy || speechSynthesis.speaking || speechSynthesis.pending; stop(); engineOwner = me.current; const my = ++token.current;
    const all = speechSynthesis.getVoices(); const voice = o.voice ? all.find((v) => v.name === o.voice) : pickVoice(all, o.gender ?? 'neutral', navigator.language || 'en-US');
    const pitch = o.voice ? (o.pitch ?? 1) : pitchFor(o.gender ?? 'neutral', o.pitch ?? 1, !!voice); const offline = voice?.localService === true;   // unknown default voice is treated as online (the cautious case)
    const pieces = offline ? sentences(clean, 900) : sentences(clean, 150); const rate = o.rate ?? 1;
    let gotBoundary = false, finished = false, idx = 0; setSpeaking(true);
    const finish = () => { if (token.current !== my || finished) return; finished = true; clear(); live.current = []; if (engineOwner === me.current) engineOwner = null; setSpeaking(false); setViseme('closed'); onEnd?.(); };
    // if the browser never says it finished (it sometimes does not), end the turn after a generous estimate
    dog.current = setTimeout(finish, Math.max(6000, (clean.length / (14 * rate)) * 1000 * 2 + 4000));
    const lip = () => { if (o.lipSync === false || timer.current || gotBoundary) return; const seq: Viseme[] = ['open', 'wide', 'round', 'closed', 'open', 'closed']; let k = 0; timer.current = setInterval(() => setViseme(seq[k++ % seq.length]), 150); };
    const say = (p: string) => {
      if (token.current !== my) return; const u = new SpeechSynthesisUtterance(p); live.current.push(u);
      if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = navigator.language || 'en-US'; u.rate = rate; u.pitch = pitch; u.volume = 1;
      u.onboundary = (e: SpeechSynthesisEvent) => { if (token.current !== my || e.name === 'sentence' || o.lipSync === false) return; if (!gotBoundary) { gotBoundary = true; if (timer.current) { clearInterval(timer.current); timer.current = null; } } setViseme(visemeFor(p.slice(e.charIndex).split(/[^\p{L}]/u)[0] ?? '')); };
      u.onstart = () => { if (idx === 1) setTimeout(lip, 450); };
      u.onend = () => { if (token.current !== my) return; if (idx >= pieces.length) finish(); else say(pieces[idx++]); };
      u.onerror = (e) => { const er = (e as SpeechSynthesisErrorEvent).error; if (er === 'interrupted' || er === 'canceled') return; if (idx >= pieces.length) finish(); else say(pieces[idx++]); };
      speechSynthesis.speak(u);
    };
    const go = () => { if (token.current !== my) return; say(pieces[idx++]); };   // no pause/resume keep-alive: pieces are short enough, and a pause/resume every few seconds is itself an audible hitch (and on some browsers ends the speech)
    if (busy) setTimeout(go, 80); else go();   // right after a cancel some browsers swallow the first words
    return true;
  }, [stop]);
  self.current = speak;
  return { speaking, viseme, speak, stop };
}

/** What to tell the user when the browser will not give the microphone. Browsers never show their prompt again once it was declined, so the fix is in the site settings. */
export const MIC_HELP = 'Microphone is blocked for this site. Click the lock (or tune) icon at the left of the address bar, open Site settings, set Microphone to Allow, then reload this page and try again.';
export async function ensureMic(): Promise<string | null> {
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'Your browser only allows the microphone on secure pages. Open Livoriyo with https:// or at http://localhost, not a plain http:// address.';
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
