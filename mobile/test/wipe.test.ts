import { test } from 'node:test';
import assert from 'node:assert';
import { Store } from '../src/core/store';
import { migrate } from '../src/core/schema';
import { nodeDb } from './node-db';

test('wipe leaves nothing of the previous person, except the server address', async () => {
  const db = nodeDb(); await migrate(db); let n = 0; const s = new Store(db, () => `id${n++}`);
  await s.kvSet('server_url', 'https://x.test'); await s.kvSet('email', 'a@x.test'); await s.kvSet('workspace_id', 'ws1');
  await s.create('tasks', { title: 'private' }); await s.log('conflict', 'tasks private');
  await s.wipe();
  for (const t of ['records', 'outbox', 'sync_log']) assert.equal((await db.all(`select * from ${t}`)).length, 0, t);
  assert.deepEqual((await db.all<{ k: string }>('select k from kv')).map((r) => r.k), ['server_url']);
});
