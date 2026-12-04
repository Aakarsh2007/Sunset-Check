const HOUR = 60 * 60 * 1000;
const LOOKBACK = 7 * 24 * HOUR;
const CSV_HEADER = 'consumer_id,request_count,last_seen_utc';

function utc(value) {
  const date = new Date(value);
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)
    || !Number.isFinite(date.getTime())
    || date.toISOString().replace('.000Z', 'Z') !== value.replace('.000Z', 'Z')) {
    throw new Error('Enter a UTC timestamp such as 2026-12-01T09:00:00Z.');
  }
  return date.getTime();
}

function field(value, label, limit = 100) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) {
    throw new Error(`Enter ${label} (maximum ${limit} characters).`);
  }
  return value.trim();
}

function configure(input, owner, now) {
  const method = field(input.method, 'an HTTP method').toUpperCase();
  const route = field(input.route, 'an endpoint path', 200);
  if (!/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method)
    || !/^\/[a-zA-Z0-9_/.{}-]*$/.test(route)) {
    throw new Error('Enter an HTTP method and a path without a host or query string.');
  }
  const shutdown = utc(input.shutdown);
  if (shutdown <= now) throw new Error('Choose a shutdown time in the future.');
  return { owner, method, route, service: field(input.service, 'a production service'),
    version: field(input.version, 'an API version'), shutdown };
}

function parseSnapshot(input, now) {
  const start = utc(input.start);
  const end = utc(input.end);
  if (end <= start || end > now) throw new Error('Choose a valid observation window ending in the past.');
  if (typeof input.csv !== 'string' || input.csv.length > 24000) {
    throw new Error('Usage CSV must be at most 24,000 characters.');
  }
  const [header, ...lines] = input.csv.trim().split(/\r?\n/);
  if (header !== CSV_HEADER || lines.length > 200) {
    throw new Error(`Use the header ${CSV_HEADER} and at most 200 rows.`);
  }
  const seen = new Set();
  const consumers = lines.map((line, index) => {
    const [id, count, lastSeen, ...extra] = line.split(',');
    const valid = /^[a-zA-Z0-9_.-]{1,80}$/.test(id) && /^[1-9]\d{0,8}$/.test(count ?? '')
      && !extra.length && !seen.has(id);
    if (!valid) throw new Error(`Invalid or duplicate consumer on CSV line ${index + 2}.`);
    const timestamp = utc(lastSeen);
    if (timestamp < start || timestamp > end) {
      throw new Error(`Last use on CSV line ${index + 2} is outside the observation window.`);
    }
    seen.add(id);
    return { id, count: Number(count), lastSeen: timestamp };
  });

  consumers.sort((left, right) => left.id.localeCompare(right.id));
  return { start, end, consumers, complete: input.complete === true,
    source: field(input.source, 'a source reference', 250) };
}

function evaluate(state, now, evidence = { blockers: [], unknown: [], revision: null }) {
  if (!state) return null;
  const { snapshot, request } = state;
  const active = (snapshot?.observations ?? snapshot?.consumers ?? [])
    .filter(({ lastSeen }) => lastSeen >= snapshot.end - LOOKBACK);
  const usageUnknown = !snapshot || !snapshot.complete || snapshot.end <= now - 24 * HOUR
    || snapshot.start > snapshot.end - LOOKBACK;
  const unknown = usageUnknown || evidence.unknown.length > 0;
  const readiness = active.length || evidence.blockers.length ? 'Blocked' : unknown ? 'Unknown' : 'Ready for review';
  const approvalValid = Boolean(state.approval && readiness === 'Ready for review'
    && (state.approval.evidenceRevision ?? null) === evidence.revision
    && !state.retired && now < request.shutdown && now < state.approval.validUntil);
  const reviewReasons = [...evidence.blockers, ...evidence.unknown];
  if (active.length) reviewReasons.push('Recent calls to the old endpoint are still within the review window.');
  if (usageUnknown) reviewReasons.push('Usage evidence is missing, incomplete, or stale.');
  if (state.approval && (state.approval.evidenceRevision ?? null) !== evidence.revision) {
    reviewReasons.push('Linked evidence changed since approval.');
  }
  if (state.approval && now >= state.approval.validUntil) reviewReasons.push('The prior approval is no longer valid.');
  if (now >= request.shutdown) reviewReasons.push('The planned shutdown time has passed.');
  return { readiness, approvalValid, active, unknown, usageUnknown, reviewReasons: [...new Set(reviewReasons)],
    blockers: evidence.blockers, missingEvidence: evidence.unknown,
    status: state.retired ? 'Retired' : approvalValid ? 'Approved' : state.approval ? 'Review required' : readiness };
}

function applySnapshot(state, snapshot, now, evidence) {
  if (!state) throw new Error('Register the retirement before uploading usage.');
  if (state.retired) throw new Error('This retirement is already closed.');
  if (state.snapshot) {
    const { observations, ...previousExport } = state.snapshot;
    if (JSON.stringify(previousExport) === JSON.stringify(snapshot)) return state;
  }
  if (state.snapshot && snapshot.end <= state.snapshot.end) {
    throw new Error('Import a snapshot with a newer observation end time.');
  }
  const latest = new Map();
  const previous = state.snapshot?.observations ?? state.snapshot?.consumers ?? [];
  for (const consumer of previous) {
    if (consumer.lastSeen >= snapshot.end - LOOKBACK) {
      latest.set(consumer.id, { ...consumer, carriedForward: true });
    }
  }
  for (const consumer of snapshot.consumers) {
    if (consumer.lastSeen >= snapshot.end - LOOKBACK
      && consumer.lastSeen >= (latest.get(consumer.id)?.lastSeen ?? 0)) {
      latest.set(consumer.id, consumer);
    }
  }
  if (latest.size > 500) throw new Error('Too many active consumers across usage exports. Review a narrower endpoint scope.');
  const updated = { ...state, snapshot: { ...snapshot, observations: [...latest.values()] } };
  if (state.approval && (!evaluate(state, now, evidence).approvalValid
    || evaluate(updated, now, evidence).readiness !== 'Ready for review')) {
    updated.approval = { ...state.approval, validUntil: Math.min(state.approval.validUntil, now) };
  } else if (state.approval) {
    updated.approval = { ...state.approval, validUntil: snapshot.end + 24 * HOUR };
  }
  return updated;
}

function approve(state, actor, now, evidence) {
  if (!state) throw new Error('Register the retirement first.');
  if (state.request.owner === actor) throw new Error('Ask a project administrator other than the owner to review.');
  if (state.retired || now >= state.request.shutdown || evaluate(state, now, evidence).readiness !== 'Ready for review') {
    throw new Error('Review requires current, complete evidence and a future shutdown time.');
  }
  return { ...state, approval: { actor, at: now, approvedObservationEnd: state.snapshot.end,
    validUntil: state.snapshot.end + 24 * HOUR,
    evidenceRevision: evidence?.revision ?? null } };
}

function closeRetirement(state, actor, now, evidence, input) {
  if (!state || state.request.owner === actor || !evaluate(state, now, evidence).approvalValid) {
    throw new Error('A separate reviewer needs a current approval to record completion.');
  }
  if (input?.executionConfirmed !== true) {
    throw new Error('Confirm that you verified successful execution before recording completion.');
  }
  return { ...state, retired: { at: now, actor,
    reference: field(input.execution, 'the execution or pipeline run reference', 250),
    approvalAt: state.approval.at, verification: 'reviewer-attested' } };
}

function evidenceRules(state, migrations, exceptions) {
  const blockers = [];
  const unknown = [];
  const revisions = [];
  for (const migration of migrations) {
    if (migration.available === false) {
      unknown.push('A registered migration issue could not be verified.');
      continue;
    }
    revisions.push(['migration', migration.id, migration.updated, migration.done, migration.verified]);
    if (!migration.done) blockers.push(`Migration ${migration.key} is still open.`);
    else if (migration.requiresVerification && !migration.verified) {
      unknown.push(`Migration ${migration.key} needs reviewer verification for an infrequent consumer.`);
    }
  }
  for (const exception of exceptions) {
    if (exception.available === false || exception.version !== exception.confirmedVersion) {
      unknown.push('A Confluence exception is unavailable or has a new version requiring verification.');
      continue;
    }
    revisions.push(['exception', exception.id, exception.version, exception.until]);
    if (state.request.shutdown < exception.until) blockers.push('A confirmed Confluence extension covers the proposed shutdown.');
  }
  return { blockers, unknown, revision: revisions.length ? JSON.stringify(revisions) : null };
}

module.exports = { configure, parseSnapshot, evaluate, applySnapshot, approve, closeRetirement, evidenceRules, utc, field };
