/**
 * People-style companion avatar, drawn as plain vector shapes (no assets, no licence, no library). The SAME file is used by the web app and the phone app
 * (mobile/src/alive/personAvatar.tsx); only the element map `E` differs (svg tags on web, react-native-svg on the phone).
 * Every option is independent: skin tone, hair, head covering, facial hair, eye/nose/lip shape, glasses and clothes can be combined freely, and the
 * identity label and pronouns only label the picture. The companion is an AI whatever it looks like.
 */
export type Look = { model?: string; skin?: string; hair_style?: string; hair_color?: string; head_covering?: string; facial_hair?: string; eyes?: string; nose?: string; lips?: string; face?: string; glasses?: string; outfit?: string; identity?: string; pronouns?: string; voice?: string };
export const DEFAULT_LOOK: Required<Look> = { model: 'none', voice: 'auto', skin: '4', hair_style: 'short', hair_color: 'brown', head_covering: 'none', facial_hair: 'none', eyes: 'round', nose: 'medium', lips: 'medium', face: 'balanced', glasses: 'none', outfit: '0', identity: 'unspecified', pronouns: 'none' };

export const SKIN = ['#FFE0C7', '#F6CFAE', '#E8B38A', '#D49A6A', '#BC7F50', '#A06540', '#85502F', '#6A3D24', '#522C1A', '#3B2012'];
export const HAIR: Record<string, string> = { black: '#1b1512', brown: '#4a2f1d', auburn: '#8a3b1f', blond: '#d9b45a', gray: '#8e8e93', white: '#ececec', blue: '#3b6fd6', pink: '#e86aa6', green: '#3aa66b' };
export const OUTFIT = ['#4f46e5', '#0d9488', '#e11d48', '#f59e0b', '#2563eb', '#7c3aed', '#475569', '#16a34a'];

export const OPTIONS: { key: keyof Look; label: string; values: [string, string][] }[] = [
  { key: 'hair_style', label: 'Hair', values: [['bald', 'Bald'], ['buzz', 'Buzz cut'], ['short', 'Short'], ['wavy', 'Wavy'], ['long', 'Long'], ['bob', 'Bob'], ['curly', 'Curly'], ['afro', 'Afro'], ['braids', 'Braids'], ['locs', 'Locs'], ['bun', 'Bun'], ['buns', 'Two buns'], ['ponytail', 'Ponytail']] },
  { key: 'head_covering', label: 'Head covering', values: [['none', 'None'], ['headscarf', 'Headscarf'], ['turban', 'Turban'], ['cap', 'Cap']] },
  { key: 'facial_hair', label: 'Facial hair', values: [['none', 'None'], ['stubble', 'Stubble'], ['mustache', 'Moustache'], ['beard', 'Beard']] },
  { key: 'eyes', label: 'Eyes', values: [['round', 'Round'], ['almond', 'Almond'], ['hooded', 'Hooded']] },
  { key: 'nose', label: 'Nose', values: [['small', 'Small'], ['medium', 'Medium'], ['broad', 'Broad']] },
  { key: 'lips', label: 'Lips', values: [['thin', 'Thin'], ['medium', 'Medium'], ['full', 'Full']] },
  { key: 'face', label: 'Face shape', values: [['soft', 'Soft'], ['balanced', 'Balanced'], ['angular', 'Angular']] },
  { key: 'glasses', label: 'Glasses', values: [['none', 'None'], ['round', 'Round'], ['square', 'Square']] },
];
export const IDENTITIES: [string, string][] = [['unspecified', 'No label'], ['woman', 'Woman'], ['man', 'Man'], ['non_binary', 'Non-binary'], ['trans_woman', 'Trans woman'], ['trans_man', 'Trans man'], ['genderqueer', 'Genderqueer'], ['agender', 'Agender']];
export const PRONOUNS: [string, string][] = [['none', 'No pronouns'], ['she', 'she/her'], ['he', 'he/him'], ['they', 'they/them']];

const L = (o: Partial<Look>): Look => ({ ...DEFAULT_LOOK, ...o });
/** A starting gallery: a wide spread of skin tones, hair, head coverings and presentations. Everything stays editable. */
export const PRESETS: { name: string; look: Look }[] = [
  { name: 'Lila', look: L({ skin: '2', hair_style: 'buns', hair_color: 'brown', eyes: 'round', nose: 'small', outfit: '3', identity: 'woman', pronouns: 'she' }) },
  { name: 'Amara', look: L({ skin: '9', hair_style: 'afro', hair_color: 'black', lips: 'full', nose: 'broad', outfit: '3', identity: 'woman', pronouns: 'she' }) },
  { name: 'Kofi', look: L({ skin: '10', hair_style: 'buzz', hair_color: 'black', facial_hair: 'stubble', face: 'angular', outfit: '1', identity: 'man', pronouns: 'he' }) },
  { name: 'Mei', look: L({ skin: '2', hair_style: 'bob', hair_color: 'black', eyes: 'almond', nose: 'small', outfit: '2', identity: 'woman', pronouns: 'she' }) },
  { name: 'Haruto', look: L({ skin: '3', hair_style: 'short', hair_color: 'black', eyes: 'almond', glasses: 'round', outfit: '4', identity: 'man', pronouns: 'he' }) },
  { name: 'Priya', look: L({ skin: '5', hair_style: 'long', hair_color: 'black', eyes: 'almond', outfit: '5', identity: 'woman', pronouns: 'she' }) },
  { name: 'Arjun', look: L({ skin: '6', hair_style: 'short', hair_color: 'black', facial_hair: 'beard', outfit: '6', identity: 'man', pronouns: 'he' }) },
  { name: 'Layla', look: L({ skin: '4', head_covering: 'headscarf', hair_color: 'brown', outfit: '1', identity: 'woman', pronouns: 'she' }) },
  { name: 'Harpreet', look: L({ skin: '5', head_covering: 'turban', facial_hair: 'beard', hair_color: 'black', outfit: '4', identity: 'man', pronouns: 'he' }) },
  { name: 'Sofia', look: L({ skin: '3', hair_style: 'wavy', hair_color: 'brown', lips: 'full', outfit: '2', identity: 'woman', pronouns: 'she' }) },
  { name: 'Lars', look: L({ skin: '1', hair_style: 'short', hair_color: 'blond', facial_hair: 'mustache', face: 'angular', outfit: '6', identity: 'man', pronouns: 'he' }) },
  { name: 'Ingrid', look: L({ skin: '1', hair_style: 'ponytail', hair_color: 'blond', outfit: '7', identity: 'woman', pronouns: 'she' }) },
  { name: 'Rowan', look: L({ skin: '4', hair_style: 'curly', hair_color: 'auburn', face: 'soft', glasses: 'round', outfit: '5', identity: 'non_binary', pronouns: 'they' }) },
  { name: 'Sam', look: L({ skin: '7', hair_style: 'locs', hair_color: 'black', glasses: 'square', outfit: '0', identity: 'trans_man', pronouns: 'he' }) },
  { name: 'Jess', look: L({ skin: '2', hair_style: 'long', hair_color: 'pink', eyes: 'hooded', outfit: '2', identity: 'trans_woman', pronouns: 'she' }) },
  { name: 'Kai', look: L({ skin: '6', hair_style: 'braids', hair_color: 'blue', face: 'balanced', outfit: '3', identity: 'genderqueer', pronouns: 'they' }) },
  { name: 'Alex', look: L({ skin: '8', hair_style: 'bald', face: 'soft', glasses: 'square', outfit: '1', identity: 'agender', pronouns: 'they' }) },
];
export function randomLook(): Look { const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]; const o: any = { ...DEFAULT_LOOK, skin: String(1 + Math.floor(Math.random() * 10)), hair_color: pick(Object.keys(HAIR)), outfit: String(Math.floor(Math.random() * 8)) }; for (const x of OPTIONS) o[x.key] = pick(x.values)[0]; return o; }

const shade = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16); const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))); return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')}`; };
export const describeLook = (l: Look) => { const f = { ...DEFAULT_LOOK, ...l }; return `skin tone ${f.skin} of 10, ${f.hair_style.replace('_', ' ')} hair${f.head_covering !== 'none' ? `, ${f.head_covering}` : ''}${f.glasses !== 'none' ? ', glasses' : ''}${f.identity !== 'unspecified' ? `, ${f.identity.replace('_', ' ')}` : ''}`; };

type Els = { G: any; P: any; El: any; C: any; R: any; Defs?: any; LG?: any; RG?: any; Stop?: any };
export type Gaze = { x: number; y: number; lid: number };   // x,y in -1..1 (where the eyes look), lid 1 = open .. 0 = shut

/** Soft illustrated style: shaded skin, glossy eyes with catch-lights, blush, hair highlights. `uid` makes the gradient ids unique per drawing. Moves: eyes look around, blink, head turns a little. */
export function buildPerson(E: Els, look: Look | undefined, state: string, viseme?: string, gz: Gaze = { x: 0, y: 0, lid: 1 }, uid = 'pa') {
  const { G, P, El, C, R } = E; const Defs = E.Defs, LG = E.LG, RG = E.RG, Stop = E.Stop; const f = { ...DEFAULT_LOOK, ...(look ?? {}) };
  const skin = SKIN[Math.max(0, Math.min(9, parseInt(f.skin, 10) - 1 || 3))], sk2 = shade(skin, 0.82), sk3 = shade(skin, 0.7), hair = HAIR[f.hair_color] ?? HAIR.brown, suit = OUTFIT[parseInt(f.outfit, 10) || 0] ?? OUTFIT[0];
  const lip = parseInt(f.skin, 10) >= 7 ? '#7a3434' : '#c4585a', lw = f.lips === 'thin' ? 1.6 : f.lips === 'full' ? 3.0 : 2.2, ink = '#2b1d16';
  const irisC = parseInt(f.skin, 10) >= 8 ? '#3a2416' : f.hair_color === 'blond' || f.hair_color === 'auburn' ? '#4f7a8c' : '#5a3a22';
  const covered = f.head_covering === 'headscarf' || f.head_covering === 'turban', capped = f.head_covering === 'cap';
  const hs = f.hair_style; const hf = `url(#${uid}h)`, sf = `url(#${uid}s)`;
  const cover = f.head_covering === 'headscarf' ? shade(suit, 1.12) : suit;
  const back: any[] = [], front: any[] = [];
  if (!covered) {
    if (hs === 'long') back.push(<P key="b" d="M26 40Q17 70 28 94L72 94Q83 70 74 40Z" fill={hf} />);
    if (hs === 'bob') back.push(<P key="b" d="M26 40Q21 63 31 71L69 71Q79 63 74 40Z" fill={hf} />);
    if (hs === 'wavy') back.push(<P key="b" d="M26 40Q19 58 27 70Q34 63 33 50ZM74 40Q81 58 73 70Q66 63 67 50Z" fill={hf} />);
    if (hs === 'ponytail') back.push(<P key="b" d="M64 26Q90 30 83 76Q75 52 64 40Z" fill={hf} />);
    if (hs === 'afro') back.push(<El key="b" cx="50" cy="35" rx="31" ry="28" fill={hf} />);
    if (hs === 'curly') [[29, 36, 9], [38, 24, 10], [50, 21, 10], [62, 24, 10], [71, 36, 9], [26, 50, 7], [74, 50, 7]].forEach(([x, y, r], i) => back.push(<C key={'c' + i} cx={x} cy={y} r={r} fill={hf} />));
    if (hs === 'braids') [[30, 84], [35, 88], [70, 84], [65, 88]].forEach(([x, y], i) => back.push(<P key={'br' + i} d={`M${x < 50 ? x + 2 : x - 2} 44L${x} ${y}`} stroke={hair} strokeWidth="4.5" strokeLinecap="round" fill="none" strokeDasharray="1.6 3.2" />));
    if (hs === 'locs') [[29, 78], [33, 90], [37, 84], [71, 78], [67, 90], [63, 84]].forEach(([x, y], i) => back.push(<P key={'lc' + i} d={`M${x < 50 ? x + 3 : x - 3} 40L${x} ${y}`} stroke={hair} strokeWidth="5" strokeLinecap="round" fill="none" />));
    if (hs === 'bun') back.push(<C key="b" cx="50" cy="14" r="9" fill={hf} />);
    if (hs === 'buns') { back.push(<C key="b1" cx="30" cy="20" r="10.5" fill={hf} />, <C key="b2" cx="70" cy="20" r="10.5" fill={hf} />, <P key="b3" d="M25 42Q20 60 29 72Q33 62 31 48ZM75 42Q80 60 71 72Q67 62 69 48Z" fill={hf} />, <C key="bh1" cx="27" cy="16" r="3" fill="#fff" opacity=".22" />, <C key="bh2" cx="67" cy="16" r="3" fill="#fff" opacity=".22" />); }
    if (hs === 'buzz') front.push(<P key="f" d="M30 40Q30 22 50 22Q70 22 70 40Q66 31 50 30Q34 31 30 40Z" fill={hf} opacity=".9" />);
    else if (hs === 'afro') front.push(<P key="f" d="M32 40Q50 24 68 40Q50 33 32 40Z" fill={hf} />);
    else if (hs === 'curly') front.push(<P key="f" d="M30 42Q34 26 50 26Q66 26 70 42Q64 33 50 33Q36 33 30 42Z" fill={hf} />);
    else if (hs !== 'bald') front.push(<P key="f" d="M28.5 47Q24 18 50 18Q76 18 71.5 47Q69 34 60 31Q52 38 41 33Q33 36 28.5 47Z" fill={hf} />, <P key="fh" d="M36 25Q46 19 58 23" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".28" />);
  }
  const face = f.face;
  const head = face === 'angular' ? <R x="31" y="24" width="38" height="48" rx="15" fill={sf} /> : <El cx="50" cy="47.5" rx={face === 'soft' ? 21.5 : 20} ry="24" fill={sf} />;
  const ex = state === 'listening' ? 1.12 : 1, up = state === 'thinking' ? { x: 1.1, y: -1.3 } : { x: 0, y: 0 };
  const eye = (cx: number, left: boolean) => {
    const w = (f.eyes === 'almond' ? 5.6 : f.eyes === 'hooded' ? 5.2 : 5.1) * ex, h = (f.eyes === 'almond' ? 5.0 : f.eyes === 'hooded' ? 4.3 : 5.7) * ex, ix = up.x + gz.x * 1.5, iy = up.y + gz.y * 0.9;
    if (state === 'resting') return <P key={cx} d={`M${cx - 4.5} 46.5Q${cx} 50 ${cx + 4.5} 46.5`} stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />;
    const dir = left ? -1 : 1;
    return <G key={cx} transform={`translate(0 ${(47 * (1 - gz.lid)).toFixed(2)}) scale(1 ${gz.lid.toFixed(2)})`}>
      <El cx={cx} cy="47" rx={w} ry={h} fill="#fff" />
      <C cx={cx + ix} cy={47 + iy} r={Math.min(w, h) * 0.74} fill={`url(#${uid}i)`} /><C cx={cx + ix} cy={47 + iy} r={Math.min(w, h) * 0.36} fill="#150d09" />
      <C cx={cx + ix - 1.3} cy={47 + iy - 1.5} r="1.35" fill="#fff" /><C cx={cx + ix + 1.2} cy={47 + iy + 1.4} r="0.65" fill="#fff" opacity=".85" />
      <P d={`M${cx - w - 0.6} 47.6Q${cx - w * 0.5} ${47 - h - 1.6} ${cx + dir * 0.4} ${47 - h - 0.9}Q${cx + w * 0.7} ${47 - h - 1} ${cx + w + 1.1} 46.2`} stroke={ink} strokeWidth="1.9" fill="none" strokeLinecap="round" />
      <P d={`M${cx + dir * (w + 0.9)} 46.4l${dir * 1.8} -1.4`} stroke={ink} strokeWidth="1.3" strokeLinecap="round" />
      {f.eyes === 'hooded' && <P d={`M${cx - 5} 43.4Q${cx} 41.4 ${cx + 5} 43.4`} stroke={sk2} strokeWidth="1.1" fill="none" />}
    </G>;
  };
  const brow = (cx: number, dir: number) => <P key={'br' + cx} d={`M${cx - 4.8} ${state === 'thinking' ? 37.8 : 38.6}Q${cx} ${state === 'thinking' ? 34.6 : 36.2} ${cx + 4.8} ${state === 'thinking' ? 37.8 - dir : 38.6}`} stroke={hs === 'bald' || covered ? shade(skin, 0.5) : shade(hair, 0.85)} strokeWidth="1.5" fill="none" strokeLinecap="round" />;
  const nose = f.nose === 'small' ? <P d="M48.8 54.4Q50 55.8 51.2 54.4" stroke={sk3} strokeWidth="1.2" fill="none" strokeLinecap="round" /> : f.nose === 'broad' ? <G><P d="M46.6 55Q50 58 53.4 55" stroke={sk3} strokeWidth="1.5" fill="none" strokeLinecap="round" /><C cx="47.6" cy="55.6" r="0.8" fill={sk3} /><C cx="52.4" cy="55.6" r="0.8" fill={sk3} /></G> : <P d="M48.2 53.4Q47.4 56.4 50 56.4Q52.6 56.4 51.8 53.4" stroke={sk3} strokeWidth="1.3" fill="none" strokeLinecap="round" />;
  const open = state === 'speaking' ? (viseme === undefined ? 'open' : viseme) : null;
  const mouth = open === 'open' ? <El cx="50" cy="64" rx="5.8" ry="4.6" fill="#6b2326" stroke={lip} strokeWidth="1.3" />
    : open === 'wide' ? <El cx="50" cy="63.5" rx="7.8" ry="2.6" fill="#6b2326" stroke={lip} strokeWidth="1.3" />
    : open === 'round' ? <El cx="50" cy="64" rx="3.6" ry="4.4" fill="#6b2326" stroke={lip} strokeWidth="1.3" />
    : open === 'closed' ? <P d="M44 63.4h12" stroke={lip} strokeWidth={lw} strokeLinecap="round" />
    : state === 'happy' || state === 'celebrating' ? <G><P d="M42 61Q50 70 58 61Q50 63.6 42 61Z" fill="#6b2326" stroke={lip} strokeWidth="1.4" strokeLinejoin="round" /></G>
    : state === 'thinking' ? <P d="M45 63.6h10" stroke={lip} strokeWidth={lw} strokeLinecap="round" />
    : state === 'listening' ? <El cx="50" cy="63.4" rx="2.8" ry="2.4" fill="#6b2326" stroke={lip} strokeWidth="1.1" />
    : <P d="M43.5 62Q50 66.6 56.5 62" stroke={lip} strokeWidth={lw} fill="none" strokeLinecap="round" />;
  const fh = f.facial_hair === 'beard' ? <P d="M31 55Q31 75 50 77Q69 75 69 55Q66 62 58 61Q50 64 42 61Q34 62 31 55Z" fill={hair} opacity=".95" />
    : f.facial_hair === 'stubble' ? <P d="M32 56Q33 73 50 75Q67 73 68 56Q64 66 50 68Q36 66 32 56Z" fill={hair} opacity=".38" />
    : f.facial_hair === 'mustache' ? <P d="M41 58.5Q46 56 50 58.5Q54 56 59 58.5Q54 61 50 59.5Q46 61 41 58.5Z" fill={hair} /> : null;
  const glasses = f.glasses === 'none' ? null : f.glasses === 'round' ? <G fill="none" stroke="#1f2937" strokeWidth="1.5"><C cx="39" cy="47" r="7.6" /><C cx="61" cy="47" r="7.6" /><P d="M46.6 47h6.8M31.4 46L28.5 44.5M68.6 46L71.5 44.5" /></G>
    : <G fill="none" stroke="#1f2937" strokeWidth="1.5"><R x="31.5" y="41" width="15" height="12.5" rx="3" /><R x="53.5" y="41" width="15" height="12.5" rx="3" /><P d="M46.5 46h7M31.5 45L28.5 44M68.5 45L71.5 44" /></G>;
  const wear = f.head_covering === 'headscarf' ? <G><P d="M25 52Q19 13 50 13Q81 13 75 52Q73 33 62 30Q50 26 38 30Q27 33 25 52Z" fill={cover} /><P d="M25 52Q18 76 38 82L42 70Q30 66 29 54ZM75 52Q82 76 62 82L58 70Q70 66 71 54Z" fill={cover} /></G>
    : f.head_covering === 'turban' ? <G><El cx="50" cy="27" rx="25" ry="14" fill={cover} /><P d="M27 28Q50 38 73 26M30 20Q52 30 72 20M35 34Q52 40 69 33" stroke={shade(suit, 0.75)} strokeWidth="1.6" fill="none" /></G>
    : capped ? <G><P d="M28 38Q29 15 50 15Q71 15 72 38Z" fill={cover} /><P d="M26 37h50q3 0 1 3.5Q74 42 70 42H28Q25 40 26 37Z" fill={shade(suit, 0.8)} /></G> : null;
  return (<G>
    {Defs && <Defs>
      <RG id={`${uid}s`} cx="40%" cy="32%" r="80%"><Stop offset="0" stopColor={shade(skin, 1.08)} /><Stop offset="0.6" stopColor={skin} /><Stop offset="1" stopColor={sk2} /></RG>
      <LG id={`${uid}h`} x1="0" y1="0" x2="0.6" y2="1"><Stop offset="0" stopColor={shade(hair, 1.35)} /><Stop offset="0.5" stopColor={hair} /><Stop offset="1" stopColor={shade(hair, 0.72)} /></LG>
      <RG id={`${uid}i`} cx="50%" cy="38%" r="70%"><Stop offset="0" stopColor={shade(irisC, 1.5)} /><Stop offset="1" stopColor={shade(irisC, 0.7)} /></RG>
      <LG id={`${uid}b`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#fff7ee" /><Stop offset="1" stopColor={shade(suit, 1.7)} stopOpacity="0.55" /></LG>
      <LG id={`${uid}o`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={shade(suit, 1.15)} /><Stop offset="1" stopColor={shade(suit, 0.85)} /></LG>
    </Defs>}
    <C cx="50" cy="50" r="50" fill={Defs ? `url(#${uid}b)` : '#eef2ff'} />
    {state === 'listening' && <C cx="50" cy="50" r="47" fill="none" stroke={suit} strokeWidth="2.5" opacity=".5" />}
    <P d="M11.6 82Q16 77 38 75L62 75Q84 77 88.4 82A50 50 0 0 1 11.6 82Z" fill={Defs ? `url(#${uid}o)` : suit} />
    <R x="43.5" y="62" width="13" height="16" rx="5" fill={sk2} />
    <P d="M38 76Q50 88 62 76Q50 82 38 76Z" fill={skin} />
    <G transform={`rotate(${(gz.x * 2.8).toFixed(2)} 50 78) translate(${(gz.x * 0.9).toFixed(2)} ${(gz.y * 0.5).toFixed(2)})`}>
      <G>{back}</G>
      <C cx="29.8" cy="49" r="3.6" fill={sk2} /><C cx="70.2" cy="49" r="3.6" fill={sk2} />
      {head}
      <G opacity={state === 'resting' ? 0.25 : 0.5}><C cx="34.5" cy="56" r="4.4" fill="#f08a8a" opacity=".55" /><C cx="65.5" cy="56" r="4.4" fill="#f08a8a" opacity=".55" /></G>
      {fh}
      <G>{front}</G>
      {eye(40, true)}{eye(60, false)}{brow(40, 1)}{brow(60, -1)}
      {nose}{mouth}{glasses}{wear}
    </G>
  </G>);
}
