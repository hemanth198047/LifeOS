/**
 * People-style companion avatar, drawn as plain vector shapes (no assets, no licence, no library). The SAME file is used by the web app and the phone app
 * (mobile/src/alive/personAvatar.tsx); only the element map `E` differs (svg tags on web, react-native-svg on the phone).
 * Every option is independent: skin tone, hair, head covering, facial hair, eye/nose/lip shape, glasses and clothes can be combined freely, and the
 * identity label and pronouns only label the picture. The companion is an AI whatever it looks like.
 */
export type Look = { skin?: string; hair_style?: string; hair_color?: string; head_covering?: string; facial_hair?: string; eyes?: string; nose?: string; lips?: string; face?: string; glasses?: string; outfit?: string; identity?: string; pronouns?: string; voice?: string };
export const DEFAULT_LOOK: Required<Look> = { voice: 'auto', skin: '4', hair_style: 'short', hair_color: 'brown', head_covering: 'none', facial_hair: 'none', eyes: 'round', nose: 'medium', lips: 'medium', face: 'balanced', glasses: 'none', outfit: '0', identity: 'unspecified', pronouns: 'none' };

export const SKIN = ['#FFE0C7', '#F6CFAE', '#E8B38A', '#D49A6A', '#BC7F50', '#A06540', '#85502F', '#6A3D24', '#522C1A', '#3B2012'];
export const HAIR: Record<string, string> = { black: '#1b1512', brown: '#4a2f1d', auburn: '#8a3b1f', blond: '#d9b45a', gray: '#8e8e93', white: '#ececec', blue: '#3b6fd6', pink: '#e86aa6', green: '#3aa66b' };
export const OUTFIT = ['#4f46e5', '#0d9488', '#e11d48', '#f59e0b', '#2563eb', '#7c3aed', '#475569', '#16a34a'];

export const OPTIONS: { key: keyof Look; label: string; values: [string, string][] }[] = [
  { key: 'hair_style', label: 'Hair', values: [['bald', 'Bald'], ['buzz', 'Buzz cut'], ['short', 'Short'], ['wavy', 'Wavy'], ['long', 'Long'], ['bob', 'Bob'], ['curly', 'Curly'], ['afro', 'Afro'], ['braids', 'Braids'], ['locs', 'Locs'], ['bun', 'Bun'], ['ponytail', 'Ponytail']] },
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

type Els = { G: any; P: any; El: any; C: any; R: any };
export function buildPerson(E: Els, look: Look | undefined, state: string, viseme?: string) {
  const { G, P, El, C, R } = E; const f = { ...DEFAULT_LOOK, ...(look ?? {}) };
  const skin = SKIN[Math.max(0, Math.min(9, parseInt(f.skin, 10) - 1 || 3))], sk2 = shade(skin, 0.82), hair = HAIR[f.hair_color] ?? HAIR.brown, suit = OUTFIT[parseInt(f.outfit, 10) || 0] ?? OUTFIT[0];
  const lip = parseInt(f.skin, 10) >= 7 ? '#6b2b2b' : '#b5524f', lw = f.lips === 'thin' ? 1.6 : f.lips === 'full' ? 3.2 : 2.3, ink = '#2b1d16';
  const covered = f.head_covering === 'headscarf' || f.head_covering === 'turban', capped = f.head_covering === 'cap';
  const hs = f.hair_style; const showHair = !covered && hs !== 'bald';
  const cover = f.head_covering === 'headscarf' ? shade(suit, 1.12) : suit;
  const back: any[] = [], front: any[] = [];
  if (!covered) {
    if (hs === 'long') back.push(<P key="b" d="M27 40Q19 70 29 92L71 92Q81 70 73 40Z" fill={hair} />);
    if (hs === 'bob') back.push(<P key="b" d="M27 40Q22 62 31 70L69 70Q78 62 73 40Z" fill={hair} />);
    if (hs === 'wavy') back.push(<P key="b" d="M27 40Q20 58 28 68Q34 62 33 50ZM73 40Q80 58 72 68Q66 62 67 50Z" fill={hair} />);
    if (hs === 'ponytail') back.push(<P key="b" d="M64 26Q88 30 82 74Q74 52 64 40Z" fill={hair} />);
    if (hs === 'afro') back.push(<El key="b" cx="50" cy="35" rx="30" ry="27" fill={hair} />);
    if (hs === 'curly') [[29, 36, 9], [38, 24, 10], [50, 21, 10], [62, 24, 10], [71, 36, 9], [26, 50, 7], [74, 50, 7]].forEach(([x, y, r], i) => back.push(<C key={'c' + i} cx={x} cy={y} r={r} fill={hair} />));
    if (hs === 'braids') [[30, 84], [35, 88], [70, 84], [65, 88]].forEach(([x, y], i) => back.push(<P key={'br' + i} d={`M${x < 50 ? x + 2 : x - 2} 44L${x} ${y}`} stroke={hair} strokeWidth="4.5" strokeLinecap="round" fill="none" strokeDasharray="1.6 3.2" />));
    if (hs === 'locs') [[29, 78], [33, 90], [37, 84], [71, 78], [67, 90], [63, 84]].forEach(([x, y], i) => back.push(<P key={'lc' + i} d={`M${x < 50 ? x + 3 : x - 3} 40L${x} ${y}`} stroke={hair} strokeWidth="5" strokeLinecap="round" fill="none" />));
    if (hs === 'bun') back.push(<C key="b" cx="50" cy="15" r="8.5" fill={hair} />);
    if (hs === 'buzz') front.push(<P key="f" d="M30 40Q30 22 50 22Q70 22 70 40Q66 31 50 30Q34 31 30 40Z" fill={hair} opacity=".9" />);
    else if (hs === 'afro') front.push(<P key="f" d="M32 40Q50 24 68 40Q50 33 32 40Z" fill={hair} />);
    else if (hs === 'curly') front.push(<P key="f" d="M30 42Q34 26 50 26Q66 26 70 42Q64 33 50 33Q36 33 30 42Z" fill={hair} />);
    else front.push(<P key="f" d="M29 45Q26 20 50 19Q74 20 71 45Q68 33 58 30Q46 35 34 31Q31 36 29 45Z" fill={hair} />);
  }
  const face = f.face;
  const head = face === 'angular' ? <R x="31.5" y="24" width="37" height="47" rx="14" fill={skin} /> : <El cx="50" cy="47" rx={face === 'soft' ? 21 : 19.5} ry={face === 'soft' ? 23.5 : 23.5} fill={skin} />;
  const ex = state === 'listening' ? 1.15 : 1, look_ = state === 'thinking' ? { x: 1.2, y: -1.2 } : { x: 0, y: 0 };
  const eye = (cx: number, left: boolean) => {
    const rx = (f.eyes === 'almond' ? 3.7 : f.eyes === 'hooded' ? 3.5 : 3.2) * ex, ry = (f.eyes === 'almond' ? 2.7 : f.eyes === 'hooded' ? 2.4 : 3.4) * ex;
    if (state === 'resting') return <P key={cx} d={`M${cx - 4} 46Q${cx} 49.5 ${cx + 4} 46`} stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />;
    return <G key={cx}><El cx={cx} cy="46" rx={rx + 1.2} ry={ry + 0.8} fill="#fff" transform={f.eyes === 'almond' ? `rotate(${left ? -6 : 6} ${cx} 46)` : undefined} /><C cx={cx + look_.x} cy={46 + look_.y} r={Math.min(rx, ry) + 0.4} fill={ink} /><C cx={cx + look_.x + 0.9} cy={45 + look_.y} r="0.9" fill="#fff" />{f.eyes === 'hooded' && <P d={`M${cx - 4.5} 44.2Q${cx} 42.2 ${cx + 4.5} 44.2`} stroke={sk2} strokeWidth="1.6" fill="none" strokeLinecap="round" />}</G>;
  };
  const brow = (cx: number, dir: number) => <P key={'br' + cx} d={`M${cx - 4.5} ${state === 'thinking' ? 38.5 : 40}Q${cx} ${state === 'thinking' ? 36 : 38.2} ${cx + 4.5} ${state === 'thinking' ? 38.5 - dir : 40}`} stroke={hs === 'bald' || covered ? shade(skin, 0.45) : hair} strokeWidth="1.9" fill="none" strokeLinecap="round" />;
  const nose = f.nose === 'small' ? <P d="M48.6 52Q50 54.6 51.4 52" stroke={sk2} strokeWidth="1.5" fill="none" strokeLinecap="round" /> : f.nose === 'broad' ? <G><P d="M46.2 54Q50 57.6 53.8 54" stroke={sk2} strokeWidth="1.7" fill="none" strokeLinecap="round" /><C cx="47.4" cy="55" r="0.9" fill={sk2} /><C cx="52.6" cy="55" r="0.9" fill={sk2} /></G> : <P d="M48 51.5Q47 55.5 50 55.5Q53 55.5 52 51.5" stroke={sk2} strokeWidth="1.6" fill="none" strokeLinecap="round" />;
  const open = state === 'speaking' ? (viseme === undefined ? 'open' : viseme) : null;
  const mouth = open === 'open' ? <El cx="50" cy="63" rx="6.5" ry="5" fill="#5b1f1f" stroke={lip} strokeWidth="1.4" />
    : open === 'wide' ? <El cx="50" cy="62.5" rx="8.5" ry="2.8" fill="#5b1f1f" stroke={lip} strokeWidth="1.4" />
    : open === 'round' ? <El cx="50" cy="63" rx="4" ry="4.8" fill="#5b1f1f" stroke={lip} strokeWidth="1.4" />
    : open === 'closed' ? <P d="M43 62.5h14" stroke={lip} strokeWidth={lw} strokeLinecap="round" />
    : state === 'happy' || state === 'celebrating' ? <P d="M41.5 60.5Q50 70 58.5 60.5" stroke={lip} strokeWidth={lw} fill="none" strokeLinecap="round" />
    : state === 'thinking' ? <P d="M44 63h12" stroke={lip} strokeWidth={lw} strokeLinecap="round" />
    : state === 'listening' ? <El cx="50" cy="63" rx="3.2" ry="2.6" fill="#5b1f1f" stroke={lip} strokeWidth="1.2" />
    : <P d="M43 61.5Q50 66 57 61.5" stroke={lip} strokeWidth={lw} fill="none" strokeLinecap="round" />;
  const fh = f.facial_hair === 'beard' ? <P d="M31 55Q31 74 50 76Q69 74 69 55Q66 62 58 61Q50 64 42 61Q34 62 31 55Z" fill={hair} opacity=".95" />
    : f.facial_hair === 'stubble' ? <P d="M32 56Q33 72 50 74Q67 72 68 56Q64 66 50 68Q36 66 32 56Z" fill={hair} opacity=".38" />
    : f.facial_hair === 'mustache' ? <P d="M41 58.5Q46 56 50 58.5Q54 56 59 58.5Q54 61 50 59.5Q46 61 41 58.5Z" fill={hair} /> : null;
  const glasses = f.glasses === 'none' ? null : f.glasses === 'round' ? <G fill="none" stroke="#1f2937" strokeWidth="1.6"><C cx="39" cy="46" r="6.6" /><C cx="61" cy="46" r="6.6" /><P d="M45.6 46h8.8M32.4 45L29.5 43.5M67.6 45L70.5 43.5" /></G>
    : <G fill="none" stroke="#1f2937" strokeWidth="1.6"><R x="32" y="40.5" width="14" height="11" rx="2.5" /><R x="54" y="40.5" width="14" height="11" rx="2.5" /><P d="M46 45.5h8M32 44.5L29.5 43.5M68 44.5L70.5 43.5" /></G>;
  const wear = f.head_covering === 'headscarf' ? <G><P d="M25 52Q19 14 50 14Q81 14 75 52Q73 33 62 31Q50 27 38 31Q27 33 25 52Z" fill={cover} /><P d="M25 52Q18 76 38 82L42 70Q30 66 29 54ZM75 52Q82 76 62 82L58 70Q70 66 71 54Z" fill={cover} /></G>
    : f.head_covering === 'turban' ? <G><El cx="50" cy="27" rx="25" ry="14" fill={cover} /><P d="M27 28Q50 38 73 26M30 20Q52 30 72 20M35 34Q52 40 69 33" stroke={shade(suit, 0.75)} strokeWidth="1.6" fill="none" /></G>
    : capped ? <G><P d="M28 38Q29 15 50 15Q71 15 72 38Z" fill={cover} /><P d="M26 37h50q3 0 1 3.5Q74 42 70 42H28Q25 40 26 37Z" fill={shade(suit, 0.8)} /></G> : null;
  return (<G>
    <C cx="50" cy="50" r="50" fill="#eef2ff" />
    {state === 'listening' && <C cx="50" cy="50" r="47" fill="none" stroke={suit} strokeWidth="2.5" opacity=".5" />}
    <G>{back}</G>
    <P d="M10 100Q14 79 38 75L62 75Q86 79 90 100Z" fill={suit} />
    <R x="43.5" y="64" width="13" height="14" fill={sk2} />
    <C cx="30.5" cy="48" r="3.4" fill={skin} /><C cx="69.5" cy="48" r="3.4" fill={skin} />
    {head}
    {fh}
    <G>{front}</G>
    {eye(40, true)}{eye(60, false)}{brow(40, 1)}{brow(60, -1)}
    {nose}{mouth}{glasses}{wear}
    {(state === 'happy' || state === 'celebrating') && <G opacity=".35"><C cx="35" cy="55" r="3.6" fill="#e86a6a" /><C cx="65" cy="55" r="3.6" fill="#e86a6a" /></G>}
  </G>);
}
