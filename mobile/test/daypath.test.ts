import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minutesOf, orderStops, windowStops, type Stop } from '../src/core/daypath';

const s = (key: string, at: number | null, done = false): Stop => ({ key, id: key, kind: 'task', title: key, at, done });

test('times are read from stored text', () => { assert.equal(minutesOf('09:30:00'), 570); assert.equal(minutesOf(null), null); });
test('stops are in time order; untimed ones sit at now', () => {
  assert.deepEqual(orderStops([s('eve', 1200), s('any', null), s('morn', 400)], 600).map((x) => x.key), ['morn', 'any', 'eve']);
});
test('"now" is the next unfinished stop, not an old missed one', () => {
  const w = windowStops([s('missed', 300), s('a', 420, true), s('next', 610), s('later', 900)], 600, 10);
  assert.equal(w.shown[w.current].key, 'next');
});
test('only the stops around now are shown when there are many', () => {
  const many = Array.from({ length: 12 }, (_, i) => s('t' + i, 360 + i * 60, i < 6));
  const w = windowStops(many, 720, 5);
  assert.deepEqual(w.shown.map((x) => x.key), ['t4', 't5', 't6', 't7', 't8']); assert.equal(w.current, 2); assert.equal(w.before, 4); assert.equal(w.after, 3); assert.equal(w.done, 6);
});
test('a finished or empty day has no "now"', () => {
  assert.equal(windowStops([s('a', 400, true)], 600, 5).current, -1); assert.equal(windowStops([], 600, 5).shown.length, 0);
});
