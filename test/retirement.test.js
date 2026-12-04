const assert = require('node:assert/strict');
const test = require('node:test');
const { applySnapshot, approve, closeRetirement, configure, evaluate, evidenceRules, parseSnapshot } = require('../src/retirement');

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

test('closing requires separate reviewer attestation and a current approval', () => {
  const state = approve(applySnapshot(retirement, clean, now), 'reviewer', now);
  const execution = { execution: 'Bitbucket sandbox run #42', executionConfirmed: true };

  assert.throws(() => closeRetirement(state, 'owner', now, undefined, execution), /separate reviewer/);
  assert.throws(() => closeRetirement(state, 'reviewer', now, undefined, {}), /verified successful execution/);
  assert.throws(() => closeRetirement(state, 'reviewer', now, undefined, { executionConfirmed: true }), /reference/);
  assert.throws(() => closeRetirement(state, 'reviewer', now + hour, undefined, execution), /current approval/);
  const changed = { blockers: ['Migration reopened.'], unknown: [], revision: 'changed' };
  assert.throws(() => closeRetirement(state, 'reviewer', now, changed, execution), /current approval/);

  const closed = closeRetirement(state, 'reviewer', now, undefined, execution);
  assert.equal(evaluate(closed, now).status, 'Retired');
  assert.equal(closed.retired.verification, 'reviewer-attested');
  assert.equal(closed.retired.reference, execution.execution);
  assert.throws(() => closeRetirement(closed, 'reviewer', now, undefined, execution), /current approval/);
});

test('new traffic invalidates approval and remains evidence throughout the rolling window', () => {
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
  assert.equal(evaluate(updated, now + hour).active[0].carriedForward, true);
  assert.throws(() => approve(updated, 'reviewer', now + hour), /complete evidence/);

  const later = now + 8 * 24 * hour;
  const aged = applySnapshot(updated, parseSnapshot({
    ...input, start: new Date(now).toISOString(), end: new Date(later).toISOString(),
  }, later), later);
  const rescheduled = { ...aged, request: { ...aged.request, shutdown: later + hour } };
  assert.equal(evaluate(rescheduled, later).status, 'Review required');
  assert.equal(evaluate(approve(rescheduled, 'reviewer', later), later).status, 'Approved');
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

test('a source revision change requires a new approval even when all migrations remain done', () => {
  const migration = { id: '10', key: 'API-10', updated: 'revision-a', done: true };
  const checked = evidenceRules(retirement, [migration], []);
  const approved = approve(applySnapshot(retirement, clean, now), 'reviewer', now, checked);
  assert.equal(evaluate(approved, now, checked).status, 'Approved');
  const edited = evidenceRules(retirement, [{ ...migration, updated: 'revision-b' }], []);
  assert.equal(evaluate(approved, now, edited).status, 'Review required');
});

test('extensions block shutdown, and unverified or inaccessible records fail closed', () => {
  const extension = { id: '20', version: 2, confirmedVersion: 2, until: retirement.request.shutdown + hour };
  const state = applySnapshot(retirement, clean, now);
  assert.equal(evaluate(state, now, evidenceRules(state, [], [extension])).status, 'Blocked');
  const changed = evidenceRules(state, [{ available: false }], [{ ...extension, version: 3 }]);
  assert.equal(evaluate(state, now, changed).status, 'Unknown');
  const infrequent = { id: '11', key: 'API-11', updated: 'a', done: true, requiresVerification: true, verified: false };
  assert.equal(evaluate(state, now, evidenceRules(state, [infrequent], [])).status, 'Unknown');
});
