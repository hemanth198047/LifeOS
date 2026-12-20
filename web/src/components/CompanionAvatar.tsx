import { lazy, Suspense, useCallback, useId, useState } from 'react';
import { useIdleGaze } from './useIdleGaze';

import type { Viseme } from '../voice';
import { buildPerson, describeLook, type Look } from './personAvatar';
export type AvatarState = 'idle' | 'thinking' | 'speaking' | 'happy' | 'listening' | 'resting' | 'celebrating';
export type AvatarKind = 'orb' | 'star' | 'leaf' | 'cloud' | 'person';
const WEB_E = { G: 'g', P: 'path', El: 'ellipse', C: 'circle', R: 'rect', Defs: 'defs', LG: 'linearGradient', RG: 'radialGradient', Stop: 'stop' };
import { isVideo, useAvatars } from './avatarManifest';
const Avatar3D = lazy(() => import('./Avatar3D'));
const VideoAvatar = lazy(() => import('./VideoAvatar'));
const webglOk = (() => { let v: boolean | null = null; return () => { if (v === null) { try { const c = document.createElement('canvas'); v = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { v = false; } } return v; }; })();
const motionOk = () => typeof document !== 'undefined' && !['off', 'reduced'].includes(document.documentElement.dataset.motion ?? '') && !(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * Companion face (ALIVE A2 placeholder for the A3 lip-synced avatar). Pure SVG + CSS: no library, no assets, no licence.
 * Motion is controlled by html[data-motion] (see styles.css); with motion off it is a still picture.
 */
export function CompanionAvatar({ kind = 'orb', state = 'idle', size = 64, label = 'AI companion', viseme, look, gaze }: { gaze?: { x: number; y: number } | null; look?: Look; kind?: AvatarKind; state?: AvatarState; size?: number; label?: string; viseme?: Viseme }) {
  const id = useId().replace(/:/g, ''); const [fail3d, setFail3d] = useState(false); const [failVid, setFailVid] = useState(false);
  const wanted = kind === 'person' && look?.model && look.model !== 'none' ? look.model : null; const entries = useAvatars(); const entry = wanted ? entries?.find((e) => e.id === wanted) : undefined;
  const video = entry && isVideo(entry) && !failVid ? entry : null; const model3d = wanted && !video && !(entry && isVideo(entry)) && !fail3d && entries !== null && webglOk() ? wanted : null; const gz = useIdleGaze(kind === 'person' && motionOk() && state !== 'resting', gaze, state === 'speaking' || state === 'listening');
  const failV = useCallback(() => setFailVid(true), []); const ph = <div style={{ width: size, height: size, borderRadius: '50%', background: '#eee9ff' }} />;
  if (wanted && entries === null) return <div role="img" aria-label={`${label}, ${state}.`} style={{ lineHeight: 0 }}>{ph}</div>;
  if (video) return <div role="img" aria-label={`${label}, ${state}. Animated character. Your companion is an AI.`} style={{ lineHeight: 0 }}><Suspense fallback={ph}><VideoAvatar entry={video} size={size} speaking={state === 'speaking'} motion={motionOk() && state !== 'resting'} onFail={failV} /></Suspense></div>;
  if (model3d) return <div role="img" aria-label={`${label}, ${state}. Realistic 3D avatar.`} style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', lineHeight: 0 }}><Suspense fallback={<div style={{ width: size, height: size, borderRadius: '50%', background: '#eee9ff' }} />}><Avatar3D url={`/avatars/${model3d}.glb`} size={size} state={state} viseme={viseme} gaze={gz} onFail={() => setFail3d(true)} /></Suspense></div>;
  if (kind === 'person') return <svg role="img" aria-label={`${label}, ${state}. ${describeLook(look ?? {})}`} width={size} height={size} viewBox="0 0 100 100" className={`cmp cmp-${state}`} style={{ borderRadius: '50%', display: 'block' }}><g className="cmp-body">{buildPerson(WEB_E, look, state, viseme, gz, 'pa' + id)}</g></svg>; const fill = 'var(--mantine-primary-color-filled)', soft = 'var(--mantine-primary-color-light)';
  const shape = kind === 'star' ? <path d="M50 6l12 28 30 3-23 20 7 30-26-16-26 16 7-30L8 37l30-3z" fill={fill} />
    : kind === 'leaf' ? <path d="M50 8C80 14 92 44 84 70 76 90 52 94 30 86 10 76 8 44 24 26 32 16 40 10 50 8z" fill={fill} />
    : kind === 'cloud' ? <path d="M28 78a20 20 0 01-2-40 24 24 0 0146-6 22 22 0 0112 44z" fill={fill} />
    : <circle cx="50" cy="50" r="42" fill={fill} />;
  const mouth = state === 'speaking' ? (viseme === undefined ? <ellipse className="cmp-mouth" cx="50" cy="66" rx="8" ry="5" fill="#fff" />
      : viseme === 'open' ? <ellipse cx="50" cy="66" rx="8" ry="7" fill="#fff" /> : viseme === 'wide' ? <ellipse cx="50" cy="65" rx="12" ry="3.5" fill="#fff" /> : viseme === 'round' ? <ellipse cx="50" cy="66" rx="5" ry="5.5" fill="#fff" /> : <path d="M41 64h18" stroke="#fff" strokeWidth="4" strokeLinecap="round" />)
    : state === 'happy' || state === 'celebrating' ? <path d="M38 62q12 16 24 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
    : state === 'thinking' ? <path d="M42 67h16" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    : state === 'listening' ? <ellipse cx="50" cy="66" rx="4" ry="3.5" fill="#fff" />
    : <path d="M40 63q10 9 20 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />;
  const resting = state === 'resting';
  return (
    <svg role="img" aria-label={`${label}, ${state}`} width={size} height={size} viewBox="0 0 100 100" className={`cmp cmp-${state}`}>
      <defs><radialGradient id={id} cx="35%" cy="30%" r="70%"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient></defs>
      {state === 'listening' && <circle className="cmp-ring" cx="50" cy="50" r="46" fill="none" stroke={fill} strokeWidth="3" opacity=".5" />}
      <g className="cmp-body">{shape}<circle cx="50" cy="50" r="42" fill={`url(#${id})`} />
        <g className="cmp-eyes">{resting ? <><path d="M30 47q7 6 14 0M56 47q7 6 14 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" /></> : <><ellipse className="cmp-eye" cx="37" cy="46" rx={state === 'listening' ? 6 : 5} ry={state === 'listening' ? 7.5 : 6.5} fill="#fff" /><ellipse className="cmp-eye" cx="63" cy="46" rx={state === 'listening' ? 6 : 5} ry={state === 'listening' ? 7.5 : 6.5} fill="#fff" /></>}
          {!resting && <><circle cx={state === 'thinking' ? 39 : 37} cy={state === 'thinking' ? 43 : 47} r="2.6" fill="#1f2937" /><circle cx={state === 'thinking' ? 65 : 63} cy={state === 'thinking' ? 43 : 47} r="2.6" fill="#1f2937" /></>}</g>
        {mouth}{(state === 'happy' || state === 'celebrating') && <><circle cx="27" cy="58" r="5" fill={soft} opacity=".7" /><circle cx="73" cy="58" r="5" fill={soft} opacity=".7" /></>}
      </g>
    </svg>
  );
}
