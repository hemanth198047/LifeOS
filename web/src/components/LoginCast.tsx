import { Group } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import { CompanionAvatar } from './CompanionAvatar';
import { PRESETS } from './personAvatar';

/** A friendly row of animated people on the sign-in page. They look around by themselves and follow the pointer. Decorative (hidden from screen readers). */
const CAST = ['Lila', 'Haruto', 'Amara', 'Priya'];
export function LoginCast() {
  const refs = useRef<(HTMLDivElement | null)[]>([]); const [gz, setGz] = useState<({ x: number; y: number } | null)[]>([null, null, null, null]);
  useEffect(() => {
    const move = (e: PointerEvent) => setGz(refs.current.map((el) => { if (!el) return null; const r = el.getBoundingClientRect(); const dx = (e.clientX - (r.left + r.width / 2)) / 260, dy = (e.clientY - (r.top + r.height / 2)) / 260; return { x: Math.max(-1, Math.min(1, dx)), y: Math.max(-1, Math.min(1, dy)) }; }));
    const leave = () => setGz([null, null, null, null]);
    window.addEventListener('pointermove', move); document.addEventListener('pointerleave', leave);
    return () => { window.removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave); };
  }, []);
  return (
    <Group justify="center" gap="md" mb="md" aria-hidden="true" wrap="nowrap" data-testid="login-cast">
      {CAST.map((n, i) => { const p = PRESETS.find((x) => x.name === n)!; return <div key={n} ref={(el) => { refs.current[i] = el; }} style={{ borderRadius: '50%', boxShadow: '0 8px 22px -12px rgba(16,24,40,.35)', transform: i % 2 ? 'translateY(8px)' : undefined }}><CompanionAvatar kind="person" look={p.look} size={76} label={n} /></div>; })}
    </Group>
  );
}
