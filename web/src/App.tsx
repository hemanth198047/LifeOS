import { useEffect, useState } from 'react';

type Info = { product: string; tagline: string; schemaVersion: string; serverTimeUtc: string };

/** Platform shell: proves web -> API -> database wiring. Real modules land per docs/IMPLEMENTATION_TRACKER.md. */
export function App() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/system/info')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setInfo)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main className="shell">
      <h1>{info?.product ?? 'LifeOS'}</h1>
      <p className="tagline">{info?.tagline ?? 'Organize Your Day. Transform Your Life.'}</p>
      {info && <p className="ok">Backend connected · database schema v{info.schemaVersion}</p>}
      {error && <p className="warn" role="alert">Backend unreachable ({error})</p>}
    </main>
  );
}
