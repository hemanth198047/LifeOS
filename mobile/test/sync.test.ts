import { randomUUID } from 'node:crypto';
import { Store } from '../src/core/store';
import { Syncer } from '../src/core/sync';
import { migrate } from '../src/core/schema';
import { buildStory, missing } from '../src/core/story';
import { parseCapture, today } from '../src/core/util';
import { nodeDb } from './node-db';

const BASE = process.env.LIFEOS_URL ?? 'http://localhost:8080'; const API = BASE + '/api/v1';
let failed = 0; const ok = (name: string, cond: any, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' ' + extra)); if (!cond) failed++; };
const j = async (method: string, path: string, token?: string, body?: any) => { const r = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null }; };

async function device(token: string) {
  const db = nodeDb(); await migrate(db); const store = new Store(db, () => randomUUID());
  const api = { post: async (path: string, body: any) => { const r = await j('POST', path, token, body); if (r.status >= 400) throw new Error(`HTTP ${r.status} ${JSON.stringify(r.body)}`); return r.body; } };
  return { store, sync: new Syncer(store, api) };
}

(async () => {
  const email = `mob${Date.now()}@example.com`;
  const reg = await j('POST', '/auth/register', undefined, { email, password: 'correct-horse-battery', displayName: 'Mobile Tester', timezone: 'Asia/Kolkata' });
  const token = reg.body.accessToken; const ws = (await j('GET', '/workspaces', token)).body[0].id; const W = `/workspaces/${ws}`;

  // --- the phone works fully with no server
  const A = await device(token);
  const goal = await A.store.create('goals', { title: 'Get fit', horizon: 'annual' });
  const place = await A.store.create('places', { name: 'Gym', kind: 'health' });
  const t1 = await A.store.create('tasks', { title: 'Leg day', status: 'todo', priority: 2, due_date: today() });
  const t2 = await A.store.create('tasks', { title: 'Throwaway', status: 'todo' });
  await A.store.remove('tasks', t2);
  await A.store.create('entity_links', { from_type: 'task', from_id: t1, to_type: 'goal', to_id: goal, role: 'why' });
  await A.store.create('entity_links', { from_type: 'task', from_id: t1, to_type: 'place', to_id: place, role: 'where' });
  const habit = await A.store.create('habits', { name: 'Stretch', measure: 'binary', period: 'day' });
  await A.store.create('habit_logs', { habit_id: habit, log_date: today(), value: 1 }, `${habit}|${today()}`);
  ok('offline: data readable with no server', (await A.store.list('tasks')).length === 1);
  ok('offline: never-synced delete leaves no trace', (await A.store.pendingCount()) === 7, String(await A.store.pendingCount()));
  const st = await buildStory(A.store, 'task', t1);
  ok('offline: story has why, where and when', st.why[0]?.title === 'Get fit' && st.where[0]?.title === 'Gym' && st.when[0]?.title === today());
  ok('offline: story reports missing who/how', missing(st).join() === 'who,what,how', missing(st).join());
  ok('sync without sign-in is a no-op', (await A.sync.run()).skipped === 'not signed in');

  // --- first sign-in uploads everything
  await A.store.adoptLocal(ws); const r1 = await A.sync.run();
  ok('first sync pushes all local records', r1.pushed === 7 && (await A.store.pendingCount()) === 0, JSON.stringify(r1));
  const srvTasks = (await j('GET', W + '/tasks', token)).body; ok('web API sees the phone task', srvTasks.some((t: any) => t.title === 'Leg day' && t.priority === 2));
  const srvStory = (await j('GET', `${W}/story/task/${t1}`, token)).body.story; ok('web story shows phone links', srvStory.why[0]?.title === 'Get fit' && srvStory.where[0]?.title === 'Gym');
  ok('web API sees habit', JSON.stringify((await j('GET', W + '/habits', token)).body).includes('Stretch'));
  ok('second sync is quiet', (await A.sync.run()).pushed === 0);

  // --- a second phone gets everything, and edits flow both ways
  const B = await device(token); await B.store.adoptLocal(ws); const rb = await B.sync.run();
  ok('second device pulls tasks, goals, places, links, habit logs', (await B.store.list('tasks')).length === 1 && (await B.store.list('goals')).length === 1 && (await B.store.list('entity_links')).length === 2 && (await B.store.list('habit_logs')).length === 1, JSON.stringify(rb));
  ok('second device builds the same story', (await buildStory(B.store, 'task', t1)).why[0]?.title === 'Get fit');
  await B.store.update('tasks', t1, { status: 'done' }); await B.sync.run(); await A.sync.run();
  ok('edit on device B reaches device A', (await A.store.get('tasks', t1))?.status === 'done');
  ok('completed_at set by the server arrives too', !!(await A.store.get('tasks', t1))?.completed_at);

  // --- web edit reaches phone; phone offline edit then conflicts
  await j('PUT', `${W}/tasks/${t1}`, token, { title: 'Leg day (web)' }); await A.sync.run();
  ok('web edit reaches phone', (await A.store.get('tasks', t1))?.title === 'Leg day (web)');
  await A.store.update('tasks', t1, { title: 'Leg day (phone, offline)' });          // phone edits from a stale base while the web edits again
  await j('PUT', `${W}/tasks/${t1}`, token, { title: 'Leg day (web 2)' });
  const rc = await A.sync.run(); ok('conflicting edit is detected and server wins', rc.conflicts === 1 && (await A.store.get('tasks', t1))?.title === 'Leg day (web 2)', JSON.stringify(rc));
  ok('conflict is recorded in the log', (await A.store.recentLog()).some((l) => l.kind === 'conflict'));

  // --- offline coalescing: many edits become one change
  for (let i = 0; i < 5; i++) await A.store.update('tasks', t1, { description: 'v' + i });
  ok('five offline edits queue one change', (await A.store.pendingCount()) === 1); const rp = await A.sync.run(); ok('and sync as one push', rp.pushed === 1 && (await j('GET', W + '/tasks', token)).body.find((t: any) => t.id === t1).description === 'v4');

  // --- deletes in both directions
  const t3 = await A.store.create('tasks', { title: 'Delete me from web' }); await A.sync.run();
  await j('DELETE', `${W}/tasks/${t3}`, token); await A.sync.run(); ok('web delete removes the phone record', (await A.store.get('tasks', t3)) === null);
  const t4 = await A.store.create('tasks', { title: 'Delete me from phone' }); await A.sync.run(); await A.store.remove('tasks', t4); await A.sync.run();
  ok('phone delete removes it on the server', !(await j('GET', W + '/tasks', token)).body.some((t: any) => t.id === t4));
  await B.sync.run(); ok('and on the other phone', (await B.store.get('tasks', t4)) === null && (await B.store.get('tasks', t3)) === null);
  await A.store.remove('goals', goal); await A.sync.run(); await B.sync.run();
  ok('deleting a goal removes its links everywhere', (await B.store.get('goals', goal)) === null && (await B.store.list('entity_links', { where: "json_extract(data,'$.to_type') = 'goal'" })).length === 0);

  // --- invalid changes do not wedge the queue
  await A.store.create('tasks', { title: 'Bad status', status: 'nonsense' }); await A.store.create('tasks', { title: 'Good one' });
  const rr = await A.sync.run(); ok('a rejected change is logged and the rest still sync', rr.rejected === 1 && (await A.store.pendingCount()) === 0, JSON.stringify(rr));

  // --- note safety: html from a phone is sanitised by the server and comes back clean
  await A.store.create('notes', { title: 'Note', format: 'html', body: '<p>hi</p><script>alert(1)</script>' }); await A.sync.run(); await B.sync.run();
  ok('script never survives sync', !(await B.store.list('notes')).some((n) => String(n.body).includes('script')));

  // --- sign-out keeps the data, local-only again
  await B.store.detach(); ok('after sign-out the data is still on the phone', (await B.store.list('tasks')).length > 0 && (await B.store.workspaceId()) === 'local');
  ok('capture parser', (() => { const p = parseCapture('Call mum tomorrow p2', '2027-01-01'); return p.title === 'Call mum' && p.due_date === '2027-01-02' && p.priority === 2; })());
  console.log(failed ? `\n${failed} FAILED` : '\nALL MOBILE SYNC TESTS PASSED'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
