import { test } from 'node:test';
import assert from 'node:assert/strict';
import { echoProp, echoStart, echoType } from '../src/core/echo';

test('late echoes from the parent do not rewind what was typed', () => {
  let e = echoStart(''); e = echoType(e, 'c'); e = echoType(e, 'ca'); e = echoType(e, 'cal');
  e = echoProp(e, 'c'); assert.equal(e.shown, 'cal'); e = echoProp(e, 'cal'); assert.equal(e.shown, 'cal');
});
test('a change made by the app (clear after send, voice text) is shown', () => {
  let e = echoType(echoStart(''), 'hi'); e = echoProp(e, 'hi'); e = echoProp(e, ''); assert.equal(e.shown, '');
  e = echoProp(e, 'spoken words'); assert.equal(e.shown, 'spoken words');
});
test('clearing works even after the person had emptied the box themselves', () => {
  let e = echoType(echoStart(''), 'a'); e = echoProp(e, 'a'); e = echoType(e, ''); e = echoProp(e, ''); e = echoType(e, 'b'); e = echoProp(e, 'b');
  assert.equal(echoProp(e, '').shown, '');
});
