/**
 * Keeps a controlled text box in step with what was typed, even when the parent's state arrives late (a text box inside a
 * Portal/Dialog updates one render behind, and re-applying the older text makes letters repeat on Android keyboards).
 * `shown` is what the box displays, `prop` the last value the parent gave, `sent` the typed values the parent has not echoed yet.
 */
export type Echo = { shown: string; prop: string; sent: string[] };
export const echoStart = (value: string): Echo => ({ shown: value, prop: value, sent: [] });
export const echoType = (e: Echo, text: string): Echo => ({ ...e, shown: text, sent: [...e.sent, text].slice(-50) });
export function echoProp(e: Echo, value: string): Echo {
  if (value === e.prop) return e;
  const i = e.sent.indexOf(value);
  if (i >= 0) return { ...e, prop: value, sent: e.sent.slice(i + 1) };   // our own typing coming back: keep what is on screen
  return echoStart(value);                                               // a real change from the app (cleared, filled in)
}
