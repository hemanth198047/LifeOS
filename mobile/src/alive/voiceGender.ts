/**
 * Keeps the companion's voice in line with how it is pictured. Speech engines do not publish a voice's gender, so it is guessed from the voice's name
 * (the same list is used on web and phone: mobile/src/alive/voiceGender.ts). If no voice of the wanted kind exists on the device, the pitch is shifted instead.
 */
export type VoiceKind = 'feminine' | 'masculine' | 'neutral';
const FEM = /\b(female|woman|girl)\b|#female|zira|aria|jenny|samantha|karen|victoria|susan|hazel|libby|sonia|natasha|catherine|fiona|moira|tessa|veena|allison|ava\b|serena|kate\b|emma|amy\b|joanna|ivy\b|salli|kimberly|kendra|nicole|olivia|raveena|heera|neerja|swara|priya|lekha|kalpana|sabina|zoe\b|paulina|monica|helena|laura|lucia|mariska|ioana|milena|yuna|kyoko|ting-ting|sin-ji|mei-jia|ellen|anna\b|alva|sara\b|nora\b|carmit|damayanti|joana|luciana|amelie|audrey|marie\b|google (us|uk) english(?! male)(?!.*male)|aditi|shruti|tanvi|neural.*(ana|elvira|sylvia)/i;
const MALE = /\bmale\b|#male|\bman\b|david|mark\b|guy\b|alex\b|daniel|fred\b|george|james|ryan|brian|eric\b|ralph|junior|oliver|thomas|jorge|diego|rishi|ravi\b|hemant|prabhat|aaron|arthur|gordon|nathan|tom\b|xander|yannick|reed\b|rocko|ryan|matthew|justin|joey|kevin|russell|geraint|liam|william|mathieu|stefan|jacob/i;
export function voiceGender(name: string): 'f' | 'm' | '?' { const n = name || ''; if (FEM.test(n)) return 'f'; if (MALE.test(n)) return 'm'; return '?'; }

/** What the picture says: an explicit choice wins; otherwise from the label and pronouns. Anything else (shapes, non-binary, no label) uses the device's default voice. */
export function voiceKind(p: { avatar?: string; look?: { voice?: string; identity?: string; pronouns?: string } } | undefined | null): VoiceKind {
  const l = p?.look ?? {}; const v = l.voice ?? 'auto';
  if (v === 'feminine' || v === 'masculine' || v === 'neutral') return v;
  if (p?.avatar !== 'person') return 'neutral';
  if (l.identity === 'woman' || l.identity === 'trans_woman' || (l.pronouns === 'she' && !l.identity?.match(/man|non_binary|genderqueer|agender/))) return 'feminine';
  if (l.identity === 'man' || l.identity === 'trans_man' || (l.pronouns === 'he' && !l.identity?.match(/woman|non_binary|genderqueer|agender/))) return 'masculine';
  return 'neutral';
}
/** Picks the best matching voice: right language first, then right gender, preferring voices stored on the device. */
export function pickVoice<V extends { name: string; lang: string; localService?: boolean; default?: boolean }>(voices: V[], kind: VoiceKind, lang: string): V | undefined {
  const l0 = (lang || 'en').slice(0, 2).toLowerCase();
  if (kind === 'neutral') { const c = voices.filter((v) => v.localService && v.lang.slice(0, 2).toLowerCase() === l0); return c.find((v) => v.default) ?? c.sort((a, b) => Number(/natural|neural|enhanced|premium/i.test(b.name)) - Number(/natural|neural|enhanced|premium/i.test(a.name)))[0]; }   // a stored (offline) voice does not drop out mid-sentence
  const want = kind === 'feminine' ? 'f' : 'm'; const l2 = (lang || 'en').slice(0, 2).toLowerCase();
  const ok = voices.filter((v) => voiceGender(v.name) === want); if (!ok.length) return undefined;
  const score = (v: V) => (v.lang.toLowerCase() === lang.toLowerCase() ? 4 : 0) + (v.lang.slice(0, 2).toLowerCase() === l2 ? 3 : 0) + (v.localService ? 6 : 0) + (/neural|natural|online/i.test(v.name) ? 1 : 0);
  return [...ok].sort((a, b) => score(b) - score(a))[0];
}
/** Used when the device has no voice of the wanted kind: shift the pitch so it at least sounds closer. */
export const pitchFor = (kind: VoiceKind, base: number, found: boolean) => (found || kind === 'neutral' ? base : Math.max(0, Math.min(2, base * (kind === 'feminine' ? 1.25 : 0.8))));
