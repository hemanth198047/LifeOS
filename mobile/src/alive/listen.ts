import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Speech input on the phone. Uses expo-speech-recognition when the app is a development or store build (it contains native code).
 * In Expo Go the native part is missing, so `supported` is false and the keyboard's own microphone key is the way to dictate (KI-069).
 * Nothing listens until the user starts it, and the caller shows a visible "microphone on" state while `listening` is true.
 */
let Mod: any = null;
try { Mod = require('expo-speech-recognition').ExpoSpeechRecognitionModule; } catch { Mod = null; }
const available = (): boolean => { try { return !!Mod && (Mod.isRecognitionAvailable ? Mod.isRecognitionAvailable() : true); } catch { return false; } };

export function useListener(onFinal: (text: string) => void, lang = 'en-US') {
  const [listening, setListening] = useState(false); const [interim, setInterim] = useState(''); const [error, setError] = useState<string | null>(null);
  const cb = useRef(onFinal); cb.current = onFinal; const finalText = useRef(''); const on = useRef(false);
  useEffect(() => {
    if (!Mod) return; const subs = [
      Mod.addListener('result', (e: any) => { const t = e?.results?.[0]?.transcript ?? ''; if (e?.isFinal) { finalText.current = t; setInterim(''); } else setInterim(t); }),
      Mod.addListener('error', (e: any) => { on.current = false; setListening(false); setError(e?.error === 'no-speech' ? 'I did not hear anything.' : e?.error === 'not-allowed' ? 'Microphone permission was declined. You can allow it in your phone settings.' : `Voice problem: ${e?.error ?? 'unknown'}`); }),
      Mod.addListener('end', () => { on.current = false; setListening(false); setInterim(''); const t = finalText.current.trim(); finalText.current = ''; if (t) cb.current(t); }),
    ];
    return () => { subs.forEach((s) => s?.remove?.()); try { Mod.abort?.(); } catch { /* ignore */ } };
  }, []);
  const start = useCallback(async () => {
    if (!available()) { setError('Speech input needs the full Livoriyo app (not Expo Go). You can use your keyboard\'s microphone key.'); return; }
    if (on.current) return; setError(null); setInterim(''); finalText.current = '';
    try { const perm = await Mod.requestPermissionsAsync(); if (!perm?.granted) { setError('Microphone permission was declined. You can allow it in your phone settings.'); return; } on.current = true; Mod.start({ lang, interimResults: true, continuous: false, requiresOnDeviceRecognition: false }); setListening(true); }
    catch { on.current = false; setError('Could not start the microphone.'); }
  }, [lang]);
  const stop = useCallback(() => { try { Mod?.stop?.(); } catch { /* ignore */ } }, []);
  return { supported: available(), listening, interim, error, start, stop };
}
