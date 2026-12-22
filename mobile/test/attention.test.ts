import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAttention, nextBirthday, when } from '../src/core/attention';

const T = '2026-12-22';
test('plain words for dates', () => { assert.equal(when(T, '2026-12-20'), '2 days late'); assert.equal(when(T, T), 'Today'); assert.equal(when(T, '2026-12-31'), 'In 9 days'); });
test('birthdays roll over the new year', () => { assert.equal(nextBirthday(T, '2017-01-03'), '2027-01-03'); assert.equal(nextBirthday(T, '2017-12-22'), T); });
test('items are split into now and coming up, far-off ones left out', () => {
  const r = buildAttention({ tasks: [{ id: '1', title: 'late', due_date: '2026-12-20' }, { id: '2', title: 'future', due_date: '2026-12-25' }],
    bills: [{ id: 'b', name: 'Power', amount: 1240, currency: 'INR', nextDue: T }, { id: 'c', name: 'Far', nextDue: '2027-03-01' }],
    documents: [{ id: 'd', title: 'Insurance', expiresOn: '2026-12-31', remindDaysBefore: 30 }], birthdays: [{ id: 'f', name: 'Ravi', birthday: '2017-12-22' }], inbox: 0 }, T);
  assert.deepEqual(r.now.map((i) => i.key), ['task:1', 'bill:b', 'birthday:f']); assert.deepEqual(r.soon.map((i) => i.key), ['document:d']); assert.equal(r.soon[0].meta, 'Expires in 9 days');
});
