import { useEffect, useRef, useState } from 'react';
import type { Gaze } from './personAvatar';

/** Makes a person avatar feel alive: it looks left and right now and then, blinks, and (if `target` is given) follows it. Identical file on web and phone. Still when `enabled` is false. */
export function useIdleGaze(enabled: boolean, target?: { x: number; y: number } | null, calm = false): Gaze {
  const [g, setG] = useState<Gaze>({ x: 0, y: 0, lid: 1 }); const goal = useRef({ x: 0, y: 0 }); const cur = useRef({ x: 0, y: 0, lid: 1 }); const blink = useRef(0); const tgt = useRef(target); tgt.current = target;
  useEffect(() => {
    if (!enabled) { setG({ x: 0, y: 0, lid: 1 }); return; }
    const timers: ReturnType<typeof setTimeout>[] = []; let alive = true;
    const later = (fn: () => void, ms: number) => { const t = setTimeout(() => alive && fn(), ms); timers.push(t); };
    const look = () => { if (!tgt.current) { const xs = calm ? [-0.5, 0, 0.5] : [-1, -0.6, 0, 0.6, 1]; let x = xs[Math.floor(Math.random() * xs.length)]; if (x === goal.current.x) x = -x || 0.6; goal.current = { x, y: (Math.random() - 0.5) * 0.7 }; } later(look, 1600 + Math.random() * 2600); };
    const blinkNow = () => { blink.current = 1; later(() => { blink.current = 0; }, 140); later(blinkNow, 2600 + Math.random() * 3200); };
    later(look, 900); later(blinkNow, 1800);
    const tick = setInterval(() => {
      const t = tgt.current ?? goal.current; const c = cur.current; const nx = c.x + (t.x - c.x) * 0.22, ny = c.y + (t.y - c.y) * 0.22, nl = c.lid + ((blink.current ? 0.08 : 1) - c.lid) * 0.6;
      if (Math.abs(nx - c.x) > 0.004 || Math.abs(ny - c.y) > 0.004 || Math.abs(nl - c.lid) > 0.01) { cur.current = { x: nx, y: ny, lid: nl }; setG(cur.current); }
    }, 50);
    return () => { alive = false; clearInterval(tick); timers.forEach(clearTimeout); };
  }, [enabled, calm]);
  return g;
}
