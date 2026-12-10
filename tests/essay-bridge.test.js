import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESSAY_CHANNEL, installEssayBridge } from '../web-three/js/essay-bridge.js';

function harness() {
  const replies = [], times = [], tides = [];
  const parent = { postMessage: (message, origin) => replies.push({ message, origin }) };
  let receive;
  const host = {
    parent, location: { origin: 'https://example.test' },
    addEventListener: (_, fn) => { receive = fn; },
    removeEventListener: (_, fn) => { if (receive === fn) receive = null; },
  };
  const dispose = installEssayBridge({ host,
    setTime: (t) => times.push(t), setTide: (t) => tides.push(t),
    snapshot: () => ({ H0: 1.5, T: 14, tide: tides.at(-1) ?? 0 }),
  });
  const send = (data, overrides = {}) => receive?.({
    source: parent, origin: host.location.origin,
    data: { channel: ESSAY_CHANNEL, ...data }, ...overrides,
  });
  return { host, parent, send, dispose, replies, times, tides };
}

test('essay control accepts only its embedding parent at the same origin', () => {
  const h = harness();
  h.send({ type: 'configure', time: 42, tide: 0.5 }, { origin: 'https://other.test' });
  h.send({ type: 'configure', time: 42, tide: 0.5 }, { source: {} });
  h.send({ type: 'configure', time: 42, tide: 0.5, channel: 'other' });
  assert.deepEqual(h.times, []);
  assert.deepEqual(h.tides, []);
  h.send({ type: 'configure', time: 42, tide: 0.5 });
  assert.deepEqual(h.times, [42]);
  assert.deepEqual(h.tides, [0.5]);
  assert.equal(h.replies.at(-1).message.state.tide, 0.5);
  assert.equal(h.replies.at(-1).origin, h.host.location.origin);
});

test('linked views receive identical times, including rewind and zero', () => {
  const views = [harness(), harness(), harness()];
  for (const time of [42, 43.125, 12, 0])
    for (const view of views) view.send({ type: 'clock', time });
  for (const view of views) assert.deepEqual(view.times, [42, 43.125, 12, 0]);
});

test('invalid numbers cannot enter the renderer through the essay bridge', () => {
  const h = harness();
  for (const time of [NaN, Infinity, -1, '42', null]) h.send({ type: 'clock', time });
  for (const tide of [NaN, Infinity, '0.5', null]) h.send({ type: 'configure', tide });
  assert.deepEqual(h.times, []);
  assert.deepEqual(h.tides, []);
});

test('reload handshake returns current conditions and dispose removes control', () => {
  const h = harness();
  h.send({ type: 'configure', time: 42, tide: -0.5 });
  h.send({ type: 'hello' });
  assert.equal(h.replies.at(-1).message.state.tide, -0.5);
  h.dispose();
  h.send({ type: 'clock', time: 50 });
  assert.deepEqual(h.times, [42]);
});

test('a standalone model does not install a parent controller', () => {
  const host = { location: { origin: 'https://example.test' } };
  host.parent = host;
  assert.doesNotThrow(() => installEssayBridge({ host })());
});
