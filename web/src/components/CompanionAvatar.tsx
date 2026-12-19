import { useId } from 'react';

export type AvatarState = 'idle' | 'thinking' | 'speaking' | 'happy';
export type AvatarKind = 'orb' | 'star' | 'leaf' | 'cloud';

/**
 * Companion face (ALIVE A2 placeholder for the A3 lip-synced avatar). Pure SVG + CSS: no library, no assets, no licence.
 * Motion is controlled by html[data-motion] (see styles.css); with motion off it is a still picture.
 */
export function CompanionAvatar({ kind = 'orb', state = 'idle', size = 64, label = 'AI companion' }: { kind?: AvatarKind; state?: AvatarState; size?: number; label?: string }) {
  const id = useId().replace(/:/g, ''); const fill = 'var(--mantine-primary-color-filled)', soft = 'var(--mantine-primary-color-light)';
  const shape = kind === 'star' ? <path d="M50 6l12 28 30 3-23 20 7 30-26-16-26 16 7-30L8 37l30-3z" fill={fill} />
    : kind === 'leaf' ? <path d="M50 8C80 14 92 44 84 70 76 90 52 94 30 86 10 76 8 44 24 26 32 16 40 10 50 8z" fill={fill} />
    : kind === 'cloud' ? <path d="M28 78a20 20 0 01-2-40 24 24 0 0146-6 22 22 0 0112 44z" fill={fill} />
    : <circle cx="50" cy="50" r="42" fill={fill} />;
  const mouth = state === 'speaking' ? <ellipse className="cmp-mouth" cx="50" cy="66" rx="8" ry="5" fill="#fff" /> : state === 'happy' ? <path d="M38 62q12 16 24 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" /> : state === 'thinking' ? <path d="M42 67h16" stroke="#fff" strokeWidth="4" strokeLinecap="round" /> : <path d="M40 63q10 9 20 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />;
  return (
    <svg role="img" aria-label={`${label}, ${state}`} width={size} height={size} viewBox="0 0 100 100" className={`cmp cmp-${state}`}>
      <defs><radialGradient id={id} cx="35%" cy="30%" r="70%"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient></defs>
      <g className="cmp-body">{shape}<circle cx="50" cy="50" r="42" fill={`url(#${id})`} />
        <g className="cmp-eyes"><ellipse className="cmp-eye" cx="37" cy="46" rx="5" ry="6.5" fill="#fff" /><ellipse className="cmp-eye" cx="63" cy="46" rx="5" ry="6.5" fill="#fff" />
          <circle cx={state === 'thinking' ? 39 : 37} cy={state === 'thinking' ? 43 : 47} r="2.6" fill="#1f2937" /><circle cx={state === 'thinking' ? 65 : 63} cy={state === 'thinking' ? 43 : 47} r="2.6" fill="#1f2937" /></g>
        {mouth}{state === 'happy' && <><circle cx="27" cy="58" r="5" fill={soft} opacity=".7" /><circle cx="73" cy="58" r="5" fill={soft} opacity=".7" /></>}
      </g>
    </svg>
  );
}
