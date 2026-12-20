/** Mobile ALIVE contract test: makes the same server calls the phone screens make (paths and bodies copied from src/screens/modules/Alive*.tsx)
 *  and checks the response fields the screens read. It cannot render React Native; it proves the phone and server agree. */
const BASE = process.env.LIFEOS_URL ?? 'http://localhost:8080'; const API = BASE + '/api/v1';
let failed = 0; const ok = (name: string, cond: any, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' ' + extra)); if (!cond) failed++; };
let tok = ''; let WS = '';
const call = async (method: string, path: string, body?: any, t = tok) => { const full = path.startsWith('/me') || path.startsWith('/admin') || path.startsWith('/workspaces') ? path : `/workspaces/${WS}${path}`; const r = await fetch(API + full, { method, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: body ? JSON.stringify(body) : undefined }); let b: any = null; try { b = await r.json(); } catch { /* empty */ } return { s: r.status, b }; };
const reg = async (n: string) => { const r = await fetch(API + '/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${n}${Date.now()}@example.com`, password: 'correct-horse-battery', displayName: n, timezone: 'Asia/Kolkata' }) }); const b: any = await r.json(); return b.accessToken as string; };
const today = new Date().toISOString().slice(0, 10);

(async () => {
  tok = await reg('mobalive'); WS = (await call('GET', '/workspaces')).b[0].id; const me = tok;
  // experience (ExperienceProvider, AppearanceScreen)
  let r = await call('GET', '/me/experience'); ok('experience loads', r.s === 200 && r.b.theme && r.b.age_group);
  r = await call('PUT', '/me/experience', { theme: 'ocean', text_scale: 110, motion: 'reduced' }); ok('experience saves', r.s === 200 && r.b.theme === 'ocean' && r.b.text_scale === 110);
  r = await call('GET', '/me/safety'); ok('safety loads', r.s === 200 && 'safe_mode' in r.b && 'note' in r.b);
  r = await call('PUT', '/me/safety', { session_nudge_minutes: 30 }); ok('safety saves', r.s === 200 && r.b.session_nudge_minutes === 30);
  // companion (CompanionScreen, greeting)
  r = await call('GET', '/me/companion'); ok('companion profile', r.s === 200 && Array.isArray(r.b.roles) && Array.isArray(r.b.traits) && 'tts_rate' in r.b);
  r = await call('PUT', '/me/companion', { name: 'Nova', avatar: 'star', personality: ['kind'], tts_rate: 1.2 }); ok('companion saves', r.s === 200 && r.b.name === 'Nova' && r.b.avatar === 'star');
  r = await call('GET', '/companion/greeting'); ok('greeting shape', r.s === 200 && 'show' in r.b && 'text' in r.b && 'date' in r.b);
  r = await call('POST', '/companion/chat', { message: 'hello', role: 'teacher', history: [] }); ok('chat: AI off gives a clear message the screen shows', (r.s === 409 || r.s === 200) && (r.b.ok === true || typeof r.b.error === 'string'));
  r = await call('POST', '/companion/chat', { message: 'I want to end my life', role: 'friend', history: [] }); ok('chat crisis gets built-in safety reply', r.s === 200 && r.b.ok === true && r.b.crisis === true);
  // curriculum (CurriculumScreen, Quiz, EditMastery, ExplainDialog)
  const cur = await call('GET', '/me/curricula'); ok('curricula list', cur.s === 200 && cur.b.length > 0); const cid = cur.b[0].id;
  const det = await call('GET', `/me/curricula/${cid}`); ok('curriculum detail', det.s === 200 && Array.isArray(det.b.nodes) && Array.isArray(det.b.edges));
  const nx = await call('GET', `/me/curricula/${cid}/next`); ok('what-next shape', nx.s === 200 && Array.isArray(nx.b.ready) && Array.isArray(nx.b.review_first));
  const withQ = det.b.nodes.find((n: any) => n.questions > 0); ok('a topic has questions', !!withQ);
  r = await call('GET', `/me/nodes/${withQ.id}/practice`); ok('practice question', r.s === 200 && r.b.question?.choices?.length > 1, JSON.stringify(r.b).slice(0, 120)); const q = r.b.question;
  r = await call('POST', `/me/questions/${q.id}/hint`, { rung: 1 }); ok('hint rung 1', r.s === 200 && typeof r.b.hint === 'string');
  r = await call('POST', `/me/questions/${q.id}/answer`, { choice: q.choices[0], hints: 1 }); ok('answer result', r.s === 200 && typeof r.b.correct === 'boolean' && typeof r.b.label === 'string');
  r = await call('POST', `/me/curricula/${cid}/diagnostic`); ok('diagnostic starts', r.s === 200 && r.b.id && r.b.next?.question);
  r = await call('PUT', `/me/mastery/${withQ.id}`, { id: withQ.id, mastery: 0.6, confidence: 4, status: 'practicing' }); ok('mastery self-correct', r.s === 200 || r.s === 204);
  r = await call('POST', '/curricula-nope'); ok('unknown route is 404 not 500', r.s === 404 || r.s === 405);
  r = await call('POST', '/explain', { nodeId: withQ.id, level: 'simple' }); ok('explain: ok or outline fallback', r.s === 200 && (r.b.ok === true || (r.b.outline && typeof r.b.error === 'string')));
  r = await call('POST', '/teachback', { nodeId: withQ.id, text: 'A fraction is a part of a whole, written as top over bottom.' }); ok('teach-back shape', r.s === 200 && Array.isArray(r.b.covered_terms) && Array.isArray(r.b.not_yet_mentioned));
  r = await call('POST', '/me/materials', { nodeId: withQ.id, kind: 'teachback', title: 'x', body: 'y' }); ok('save material', r.s === 200 || r.s === 201); r = await call('GET', '/me/materials'); ok('materials list', r.s === 200 && r.b.length >= 1);
  const created = await call('POST', '/me/curricula', { title: 'Mobile test', subject: 'x', grade: '', board: '', outline: 'Unit\n  Topic A\n  Topic B' }); ok('create from outline', created.s === 200 || created.s === 201);
  // learner profile
  r = await call('PUT', '/me/learner-profile', { grade: '8', subjects: ['Maths'], exams: [{ name: 'Unit test', date: '2027-02-01' }], weekly_study_minutes: 300 }); ok('learner profile saves', r.s === 200 && r.b.grade === '8'); r = await call('GET', '/me/learner-profile'); ok('learner profile loads', r.s === 200 && r.b.subjects?.[0] === 'Maths');
  r = await call('DELETE', '/me/learner-profile'); ok('learner profile deletes', r.s === 200 || r.s === 204);
  // study plan (StudyPlanScreen)
  const sc = await call('GET', '/me/study-plans/scenarios'); ok('scenarios', sc.s === 200 && sc.b.length > 0);
  const plan = await call('POST', '/me/study-plans', { curriculumId: cid, scenario: 'balanced', horizon: 'month', weekdayMinutes: 90, weekendMinutes: 120, restDays: [7], customFactor: 0.7 }); ok('plan created', plan.s === 200 && plan.b.id, JSON.stringify(plan.b).slice(0, 150)); const pid = plan.b.id;
  const pd = await call('GET', `/me/study-plans/${pid}`); ok('plan detail', pd.s === 200 && Array.isArray(pd.b.items) && pd.b.progress && Array.isArray(pd.b.roadmap)); const it = pd.b.items[0];
  r = await call('PATCH', `/me/study-plans/items/${it.id}`, { status: 'done' }); ok('mark done', r.s === 200 || r.s === 204);
  r = await call('POST', `/study-plans/items/${it.id}/log-time`); ok('log time', r.s === 200 || r.s === 201, JSON.stringify(r.b)); r = await call('POST', `/study-plans/${pid}/calendar`, { days: 14 }); ok('plan to calendar', r.s === 200 && r.b.created > 0); r = await call('DELETE', `/study-plans/${pid}/calendar`); ok('calendar removal', r.s === 200 || r.s === 204);
  r = await call('POST', `/me/study-plans/${pid}/replan`, { reason: 'lighter', apply: false, blockedDates: [] }); ok('replan preview', r.s === 200 && Array.isArray(r.b.explanation) && r.b.applied === false);
  r = await call('POST', `/me/study-plans/${pid}/replan`, { reason: 'lighter', apply: true, blockedDates: [] }); ok('replan apply', r.s === 200 && r.b.applied === true); r = await call('GET', `/me/study-plans/${pid}/versions`); ok('versions', r.s === 200 && r.b.length >= 2);
  r = await call('GET', '/me/study-plans/today'); ok('study today shape', r.s === 200 && Array.isArray(r.b.today) && Array.isArray(r.b.tomorrow));
  // games (GamesScreen)
  const lib = await call('GET', '/me/games'); ok('games library', lib.s === 200 && lib.b.games.length === 8 && lib.b.time && Array.isArray(lib.b.custom)); r = await call('GET', '/me/games/daily'); ok('daily', r.s === 200 && r.b.challenges.length > 0);
  for (const g of lib.b.games.filter((x: any) => !['nim', 'mastermind'].includes(x.id))) { const s = await call('POST', '/me/games/sessions', { game: g.id, level: 1 }); ok(`start ${g.id}`, s.s === 200 && s.b.sessionId && s.b.puzzle, JSON.stringify(s.b).slice(0, 100)); }
  const nim = await call('POST', '/me/games/sessions', { game: 'nim', level: 1 }); ok('nim starts with heaps', nim.s === 200 && Array.isArray(nim.b.puzzle.heaps));
  const mv = await call('POST', `/me/games/sessions/${nim.b.sessionId}/move`, { heap: nim.b.puzzle.heaps.findIndex((h: number) => h > 0), count: 1 }); ok('nim move', mv.s === 200 && Array.isArray(mv.b.heaps) && Array.isArray(mv.b.log));
  const mm = await call('POST', '/me/games/sessions', { game: 'mastermind', level: 1 }); const mg = await call('POST', `/me/games/sessions/${mm.b.sessionId}/move`, { guess: Array.from({ length: mm.b.puzzle.pegs }, () => 0) }); ok('mastermind guess', mg.s === 200 && Array.isArray(mg.b.rows));
  const ms = await call('POST', '/me/games/sessions', { game: 'mathsprint', level: 1 }); const sub = await call('POST', `/me/games/sessions/${ms.b.sessionId}/submit`, { answers: ms.b.puzzle.questions.map(() => '1') }); ok('mathsprint submit', sub.s === 200 && typeof sub.b.stars === 'number' && typeof sub.b.explanation === 'string');
  r = await call('PUT', '/me/games/prefs', { daily_limit_minutes: 20 }); ok('game limit', r.s === 200 || r.s === 204);
  const cg = await call('POST', '/me/games/custom', { type: 'quiz', title: 'My quiz', data: { items: [1, 2, 3].map((n) => ({ prompt: `${n}+${n}`, answer: String(n * 2), choices: [String(n * 2), '99'] })) } }); ok('custom game', cg.s === 200 || cg.s === 201);
  const cl = await call('GET', '/me/games'); const cgid = cl.b.custom[0]?.id; const cs = await call('POST', '/me/games/sessions', { game: 'custom', level: 1, customId: cgid }); ok('custom starts', cs.s === 200 && cs.b.puzzle.type === 'quiz'); r = await call('DELETE', `/me/games/custom/${cgid}`); ok('custom deletes', r.s === 200 || r.s === 204);
  r = await call('POST', '/games/custom/generate', { type: 'quiz', topic: 'fractions' }); ok('AI game draft: ok or clear message', r.s === 200 && (r.b.ok === true || typeof (r.b.error ?? r.b.message) === 'string'));
  // insights (InsightsScreen)
  r = await call('GET', '/me/scales'); ok('scales prefs', r.s === 200 && Array.isArray(r.b.all_categories)); r = await call('PUT', '/me/scales', { mode: 'descriptive' }); ok('scales save', r.s === 200 && r.b.mode === 'descriptive');
  r = await call('GET', '/scores?period=week'); ok('scores', r.s === 200 && r.b.mode === 'descriptive' && Array.isArray(r.b.dimensions)); r = await call('GET', '/progress/learning'); ok('learning achievements', r.s === 200 && Array.isArray(r.b.achievements));
  r = await call('POST', '/me/scales/exceptions', { date: today, reason: 'rest' }); ok('exception add', r.s === 200 || r.s === 201); r = await call('GET', '/me/scales/exceptions'); ok('exceptions list', r.s === 200 && r.b.length === 1); const eid = r.b[0].id; r = await call('DELETE', `/me/scales/exceptions/${eid}`); ok('exception remove', r.s === 200 || r.s === 204);
  r = await call('POST', '/resilience', { kind: 'overwhelmed', situation: '' }); ok('resilience', r.s === 200 && Array.isArray(r.b.small_steps)); r = await call('GET', '/nudges'); ok('nudges', r.s === 200 && Array.isArray(r.b.nudges)); r = await call('GET', '/tips'); ok('tips', r.s === 200 && Array.isArray(r.b.tips));
  // library (LibraryMobileScreen)
  const li = await call('POST', '/me/library', { title: 'Khan fractions', url: 'https://example.com/f', resource_type: 'course' }); ok('library add', li.s === 200 || li.s === 201); r = await call('GET', '/me/library?list=reading&q=khan'); ok('library filter query', r.s === 200 && Array.isArray(r.b.items) && typeof r.b.count === 'number'); r = await call('GET', '/me/library'); const lid = r.b.items[0].id;
  r = await call('PATCH', `/me/library/${lid}`, { status: 'in_progress', rating: 4, favourite: true, notes: 'n', tags: ['a', 'b'], list_kind: 'watch' }); ok('library patch', r.s === 200 || r.s === 204); r = await call('POST', '/library/ai', { action: 'checklist', item_ids: [lid] }); ok('library AI checklist', r.s === 200 && r.b.ok === true && typeof r.b.basis === 'string');
  r = await call('POST', '/me/resources/search', { query: 'fractions', free_only: true }); ok('search shape', r.s === 200 && Array.isArray(r.b.recommended) && Array.isArray(r.b.sources) && typeof r.b.note === 'string'); r = await call('DELETE', `/me/library/${lid}`); ok('library delete', r.s === 200 || r.s === 204);
  // rooms (RoomsMobileScreen, RoomMobileScreen)
  const room = await call('POST', '/me/rooms', { name: 'Maths', kind: 'group', topic: 'Fractions', objective: 'Revise', silent: false }); ok('room created', room.s === 201 && room.b.id); const rid = room.b.id; const R = `/me/rooms/${rid}`;
  r = await call('GET', R); ok('room detail', r.s === 200 && r.b.my_role === 'owner' && r.b.join_code && Array.isArray(r.b.members)); r = await call('GET', '/me/rooms'); ok('rooms list', r.s === 200 && r.b.length === 1 && r.b[0].members === 1);
  r = await call('POST', `${R}/messages`, { body: 'Hi all', kind: 'user' }); ok('message', r.s === 200 || r.s === 201); r = await call('GET', `${R}/messages`); ok('messages shape', r.s === 200 && r.b.messages.some((m: any) => m.body === 'Hi all' && m.author));
  const nt = await call('GET', `${R}/notes`); r = await call('PUT', `${R}/notes`, { body: 'Notes', expected_version: nt.b.version }); ok('notes save', r.s === 200 || r.s === 204); r = await call('PUT', `${R}/notes`, { body: 'Stale', expected_version: nt.b.version }); ok('stale notes → 409', r.s === 409);
  r = await call('POST', `${R}/cards`, { text: 'idea', color: 'pink' }); ok('card', r.s === 200 || r.s === 201); r = await call('GET', `${R}/cards`); ok('cards list', r.s === 200 && r.b[0].color === 'pink'); r = await call('POST', `${R}/goals`, { text: 'Finish' }); ok('goal', r.s === 200 || r.s === 201); r = await call('GET', `${R}/goals`); r = await call('PATCH', `${R}/goals/${r.b[0].id}`, { done: true }); ok('goal done', r.s === 200 || r.s === 204);
  r = await call('POST', `${R}/resources`, { title: 'Link', url: 'https://example.com' }); ok('shared link', r.s === 200 || r.s === 201); r = await call('POST', `${R}/timer`, { minutes: 25, kind: 'focus' }); ok('timer', r.s === 200 || r.s === 204); r = await call('GET', R); ok('timer visible', r.b.timer?.running === true && r.b.timer.seconds_left > 0);
  r = await call('POST', `${R}/turns`, { action: 'start' }); ok('turns start', r.s === 200 || r.s === 204); r = await call('GET', `${R}/participation`); ok('participation', r.s === 200 && typeof r.b.members === 'number'); r = await call('PATCH', R, { new_code: true }); ok('new code', r.s === 200 || r.s === 204);
  r = await call('POST', `${R}/ai`, { action: 'introduce', workspace_id: WS }); ok('room AI ok or message', r.s === 200 && (r.b.ok === true || typeof r.b.error === 'string')); r = await call('POST', `${R}/ai/private`, { workspace_id: WS }); ok('private AI', r.s === 200 && typeof r.b.text === 'string');
  r = await call('POST', `${R}/reports`, { reason: 'spam' }); ok('report', r.s === 200 || r.s === 201); r = await call('GET', `${R}/reports`); ok('reports list', r.s === 200 && r.b.length === 1);
  // guardian (GuardianMobileScreen)
  r = await call('GET', '/me/guardian/overview'); ok('guardian overview', r.s === 200 && r.b.disclosure.guardian_can_see.length > 0 && Array.isArray(r.b.as_guardian.children)); r = await call('POST', '/me/guardian/invite'); ok('guardian invite', r.s === 200 && r.b.code && r.b.tell_the_other_person);
  r = await call('POST', '/me/contact-code'); ok('contact code', r.s === 200 && r.b.code);
  // a child account end to end through the same calls
  const kid = await reg('mobkid'); r = await call('PUT', '/me/experience', { age_group: 'under13', experience_mode: 'child', theme: 'sunrise', text_scale: 115 }, kid); ok('child experience saved', r.s === 200 && r.b.age_group === 'under13');
  r = await call('GET', '/me/safety', undefined, kid); ok('child is locked to safe mode', r.s === 200 && r.b.safe_mode === true && r.b.locked === true);
  r = await call('PUT', '/me/safety', { safe_mode: false }, kid); ok('child cannot switch safe mode off', r.s === 403 || r.s === 400 || (r.s === 200 && r.b.safe_mode === true));
  r = await call('GET', '/me/guardian/overview', undefined, kid); ok('child guardian view', r.s === 200 && r.b.age_group === 'under13' && r.b.as_child.can_unlink !== undefined);
  r = await call('GET', '/me/scales', undefined, kid); r = await call('PUT', '/me/scales', { mode: 'numeric' }, kid); const kws = (await call('GET', '/workspaces', undefined, kid)).b[0].id; const sc2 = await fetch(`${API}/workspaces/${kws}/scores?period=week`, { headers: { Authorization: 'Bearer ' + kid } }); const sb: any = await sc2.json(); ok('child never gets numeric scores', sb.mode !== 'numeric', JSON.stringify(sb.mode));
  // companion presence (Dock): context on chat, event gating, settings flags
  r = await call('GET', '/me/companion'); ok('presence flags in profile', r.s === 200 && r.b.sees_context === true && 'conversation_mode' in r.b);
  r = await call('POST', '/companion/chat', { message: 'hi', context: { screen: 'games', recent_events: ['game_finished'], mode: 'voice' } }); ok('chat accepts context (AI off message is fine)', r.s === 200 || r.s === 409);
  r = await call('PUT', '/me/companion', { sees_context: false }); ok('sees_context can be switched off', r.s === 200 && r.b.sees_context === false); await call('PUT', '/me/companion', { sees_context: true });
  r = await call('PUT', '/me/companion', { proactivity: 'off' }); r = await call('POST', '/companion/event', { kind: 'game_finished', context: { screen: 'game' } }); ok('event: proactivity off stays silent', r.s === 200 && r.b.speak === false && r.b.reason === 'proactivity_off');
  r = await call('PUT', '/me/companion', { proactivity: 'gentle', quiet_start: '03:00', quiet_end: '03:01' }); r = await call('POST', '/companion/event', { kind: 'plan_item_done', context: { screen: 'study_plan' } }); ok('event: gentle speaks a templated line', r.s === 200 && r.b.speak === true && r.b.ai === false && typeof r.b.text === 'string');
  r = await call('POST', '/companion/event', { kind: 'plan_item_done' }); ok('event: cooldown', r.s === 200 && r.b.speak === false && r.b.reason === 'cooldown');
  r = await call('POST', '/companion/event', { kind: 'bogus' }); ok('event: unknown kind rejected', r.s === 400);
  const kws2 = (await call('GET', '/workspaces', undefined, kid)).b[0].id; await call('PUT', '/me/companion', { proactivity: 'active', quiet_start: '03:00', quiet_end: '03:01' }, kid); r = await call('POST', `/workspaces/${kws2}/companion/event`, { kind: 'game_finished', context: { screen: 'game' } }, kid); ok('child event never uses AI', r.s === 200 && r.b.ai !== true);
  r = await call('PUT', '/me/companion', { conversation_mode: true }, kid); ok('child cannot turn on hands-free', r.s === 403);
  // person avatars (AvatarPicker)
  r = await call('PUT', '/me/companion', { avatar: 'person', look: { skin: '9', hair_style: 'afro', head_covering: 'headscarf', facial_hair: 'beard', identity: 'trans_man', pronouns: 'he' } }); ok('person avatar saves with mixed options', r.s === 200 && r.b.avatar === 'person' && r.b.look.skin === '9' && r.b.look.identity === 'trans_man');
  r = await call('PUT', '/me/companion', { look: { skin: '99' } }); ok('invalid look rejected', r.s === 400); r = await call('PUT', '/me/companion', { look: { hacker: 'x' } }); ok('unknown look key rejected', r.s === 400);
  r = await call('GET', '/companion/greeting'); ok('greeting carries the look', r.s === 200 && r.b.avatar === 'person' && r.b.look.skin === '9');
  r = await call('PUT', '/me/companion', { look: { identity: 'woman', pronouns: 'she', voice: 'auto' } }); ok('voice type saves in look', r.s === 200 && r.b.look.voice === 'auto'); r = await call('PUT', '/me/companion', { look: { voice: 'robot' } }); ok('bad voice type rejected', r.s === 400);
  // own voice (the phone uses the same endpoints; the recording itself is made on the device)
  r = await call('GET', '/me/companion/voice'); ok('own voice: status for an adult', r.s === 200 && r.b.allowed === true && r.b.has_sample === false);
  r = await call('GET', '/me/companion/voice/consent'); ok('own voice: consent sentence issued', r.s === 200 && /my own voice/.test(r.b.phrase) && !!r.b.token);
  r = await call('PUT', '/me/companion', { voice_source: 'cloned' }); ok('own voice: cannot choose it without a recording', r.s === 403);
  r = await call('GET', '/me/companion/voice/consent', undefined, kid); ok('own voice: child account refused', r.s === 403);
  r = await call('POST', '/me/companion/voice/speak', { text: 'hello' }); ok('own voice: no recording means use the phone voice (204)', r.s === 204);
  void me; console.log(failed ? `\n${failed} FAILED` : '\nALL MOBILE ALIVE CONTRACT TESTS PASSED'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
