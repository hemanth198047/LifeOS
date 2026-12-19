import type { ReactNode } from 'react';

/** Small CSS-only animation helpers (no library). All motion is switched off or shortened by html[data-motion] in styles.css. */
export function Reveal({ children, k }: { children: ReactNode; k?: string }) { return <div key={k} className="alive-reveal">{children}</div>; }
export function Pop({ children }: { children: ReactNode }) { return <span className="alive-pop">{children}</span>; }
export function Float({ children }: { children: ReactNode }) { return <span className="alive-float">{children}</span>; }
