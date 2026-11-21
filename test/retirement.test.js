const assert = require('node:assert/strict');
const test = require('node:test');
const { applySnapshot, approve, configure, evaluate, parseSnapshot } = require('../src/retirement');

const now = Date.parse('2026-12-01T09:00:00Z');
const hour = 60 * 60 * 1000;
const csv = 'consumer_id,request_count,last_seen_utc';
const retirement = {
  request: configure({ service: 'Billing', version: 'v1', route: '/v1/invoices', method: 'GET',
    shutdown: '2026-12-04T09:00:00Z' }, 'owner', now),
};
const input = {
  start: '2026-11-23T09:00:00Z', end: '2026-11-30T09:30:00Z',
  source: 'Gateway export', complete: true, csv,
};
const clean = parseSnapshot(input, now);

test('new production traffic invalidates approval and a later clean export requires a fresh decision', () => {
  const state = approve(applySnapshot(retirement, clean, now), 'reviewer', now);
  assert.equal(evaluate(state, now).status, 'Approved');
  const late = parseSnapshot({
    ...input, end: '2026-12-01T09:00:00Z', csv: `${csv}\ncustomer-1,12,2026-12-01T08:55:00Z`,
  }, now);
  const invalidated = applySnapshot(state, late, now);
  assert.equal(evaluate(invalidated, now).status, 'Review required');
  assert.equal(evaluate(invalidated, now).active[0].id, 'customer-1');
  const replacement = parseSnapshot({ ...input, end: '2026-12-01T10:00:00Z' }, now + hour);
  const updated = applySnapshot(invalidated, replacement, now + hour);
  assert.equal(evaluate(updated, now + hour).status, 'Review required');
  assert.equal(evaluate(approve(updated, 'reviewer', now + hour), now + hour).status, 'Approved');
});

test('incomplete, missing, and expired evidence cannot support approval', () => {
  assert.equal(evaluate(retirement, now).readiness, 'Unknown');
  const incomplete = applySnapshot(retirement, { ...clean, complete: false }, now);
  assert.throws(() => approve(incomplete, 'reviewer', now), /complete evidence/);
  const approved = approve(applySnapshot(retirement, clean, now), 'reviewer', now);
  assert.equal(evaluate(approved, now + hour).status, 'Review required');
});

test('owner cannot approve and duplicate or out-of-order snapshots cannot replace evidence', () => {
  const state = applySnapshot(retirement, clean, now);
  assert.throws(() => approve(state, 'owner', now), /other than the owner/);
  assert.equal(applySnapshot(state, clean, now), state);
  assert.throws(() => applySnapshot(state, { ...clean, end: clean.end - hour }, now), /newer/);
});

test('invalid CSV, duplicate consumers and impossible timestamps are rejected', () => {
  const row = 'consumer-1,2,2026-11-30T09:00:00Z';
  assert.throws(() => parseSnapshot({ ...input, csv: `${csv}\n${row}\n${row}` }, now), /duplicate/);
  assert.throws(() => parseSnapshot({ ...input, csv: 'wrong' }, now), /header/);
  assert.throws(() => parseSnapshot({ ...input, start: '2026-11-31T09:00:00Z' }, now), /UTC timestamp/);
});
