import { useEffect } from 'react';

/**
 * What the companion may know about where the user is. Pages only report an id and a type; the SERVER looks up titles and scores (see CompanionContext.java),
 * so nothing a page says about content is trusted. The same screen ids and event codes are used by the phone app (docs/ALIVE_COMPANION_PRESENCE.md).
 */
export type CompanionCtx = { screen?: string; entity_type?: string; entity_id?: string };
export type CompanionEventKind = 'game_finished' | 'plan_item_done' | 'answer_wrong_twice' | 'answer_correct' | 'topic_opened' | 'long_session' | 'hint_used';

const SCREEN_BY_PATH: [RegExp, string][] = [
  [/^\/$/, 'today'], [/^\/(inbox|tasks)/, 'tasks'], [/^\/habits|^\/routines/, 'habits'], [/^\/(goals|vision|projects)/, 'goals'], [/^\/(notes|journal)/, 'notes'], [/^\/focus/, 'focus'],
  [/^\/calendar/, 'calendar'], [/^\/planner/, 'planner'], [/^\/learning/, 'learning'], [/^\/curriculum/, 'curriculum'], [/^\/study-plan/, 'study_plan'], [/^\/games/, 'games'], [/^\/visuals/, 'visuals'],
  [/^\/insights/, 'insights'], [/^\/library/, 'library'], [/^\/rooms\/.+/, 'room'], [/^\/rooms/, 'rooms'], [/^\/guardian/, 'guardian'], [/^\/settings\/appearance/, 'appearance'], [/^\/companion/, 'companion'], [/^\/assistant/, 'assistant'],
];
export const screenForPath = (p: string) => SCREEN_BY_PATH.find(([r]) => r.test(p))?.[1] ?? 'other';

let page: CompanionCtx = {}; let recent: string[] = []; const subs = new Set<(k: CompanionEventKind, ctx: CompanionCtx) => void>();
let sessionStart = Date.now(); let wrong: Record<string, number> = {};

export const currentPageContext = (): CompanionCtx => page;
export const recentEvents = (): string[] => recent.slice(-3);

/** A page calls this to say what the user is looking at, e.g. useCompanionContext({ screen: 'game', entity_type: 'game', entity_id: sessionId }). */
export function useCompanionContext(c: CompanionCtx | null) {
  const key = c ? `${c.screen}|${c.entity_type}|${c.entity_id}` : '';
  useEffect(() => { if (!c) return; page = c; return () => { if (page === c) page = {}; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** Report something that happened at a natural break (an answer was checked, a game ended). The server decides whether the companion says anything. */
export function emitCompanionEvent(kind: CompanionEventKind, ctx?: CompanionCtx) {
  recent = [...recent, kind].slice(-5); subs.forEach((f) => f(kind, ctx ?? page));
}
/** Count wrong answers per topic so "wrong twice" is a single event. */
export function noteAnswer(topicKey: string, correct: boolean, ctx?: CompanionCtx) {
  if (correct) { wrong[topicKey] = 0; emitCompanionEvent('answer_correct', ctx); return; }
  wrong[topicKey] = (wrong[topicKey] ?? 0) + 1; if (wrong[topicKey] === 2) emitCompanionEvent('answer_wrong_twice', ctx);
}
export const onCompanionEvent = (f: (k: CompanionEventKind, ctx: CompanionCtx) => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const minutesInSession = () => Math.floor((Date.now() - sessionStart) / 60000);
export const resetSessionClock = () => { sessionStart = Date.now(); };
