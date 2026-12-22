/** Small helpers for the home header: weather, greeting and date. */
import { useEffect, useState } from 'react';
import { secrets } from '../platform/secrets';

const WX: [number, string][] = [[0, '☀️'], [2, '🌤️'], [3, '☁️'], [48, '🌫️'], [57, '🌦️'], [67, '🌧️'], [77, '❄️'], [82, '🌧️'], [86, '🌨️'], [99, '⛈️']];
const wxIcon = (c: number) => (WX.find(([m]) => c <= m) ?? WX[WX.length - 1])[1];
/** Current weather from Open-Meteo (free, no key). Only the city name taken from the phone's time zone is sent; cached for 30 minutes. */
export function useWeather(): string | null {
  const [w, setW] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const raw = await secrets.get('lifeos.weather'); if (raw) { const c = JSON.parse(raw); if (Date.now() - c.at < 30 * 60000) { setW(c.text); return; } }
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; const ALIAS: Record<string, string> = { Calcutta: 'Kolkata', Saigon: 'Ho Chi Minh City', Katmandu: 'Kathmandu', Rangoon: 'Yangon' }; const c0 = (tz.split('/').pop() || '').replace(/_/g, ' '); const city = ALIAS[c0] ?? c0; if (!city) return;
        const us = /-US$|^en$/.test(Intl.DateTimeFormat().resolvedOptions().locale) && /America\//.test(tz);
        const geo = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`)).json(); const p = geo?.results?.[0]; if (!p) return;
        const r = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code&temperature_unit=${us ? 'fahrenheit' : 'celsius'}`)).json();
        const text = `${wxIcon(r.current.weather_code)} ${Math.round(r.current.temperature_2m)}°${us ? 'F' : 'C'}`;
        secrets.set('lifeos.weather', JSON.stringify({ at: Date.now(), text })).catch(() => {}); if (!off) setW(text);
      } catch { /* offline: no weather shown */ }
    })();
    return () => { off = true; };
  }, []);
  return w;
}
const hourWord = () => { const h = new Date().getHours(); return h < 5 ? 'Hello night owl' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Hello night owl'; };
const dayLabel = () => new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
export { hourWord, dayLabel };
