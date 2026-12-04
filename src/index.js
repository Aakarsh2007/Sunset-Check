import api, { route, webTrigger } from '@forge/api';
import { Filter, FilterConditions, kvs } from '@forge/kvs';
import Resolver from '@forge/resolver';
import { createHash, timingSafeEqual } from 'node:crypto';
import { confluencePage, discover, jiraIssue, readEvidence } from './evidence';
import { applySnapshot, approve, closeRetirement, configure, evaluate, field, parseSnapshot, utc } from './retirement';

const resolver = new Resolver();
const entityName = 'retirement';

async function access(context) {
  const issueId = String(context.extension?.issue?.id ?? '');
  if (!context.accountId || !/^\d+$/.test(issueId ?? '')) throw new Error('Open Sunset Check from a Jira issue.');
  const permissions = 'BROWSE_PROJECTS,EDIT_ISSUES,ADMINISTER_PROJECTS';
  const response = await api.asUser().requestJira(
    route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=${permissions}`
  );
  if (!response.ok) throw new Error('Could not verify Jira permissions.');
  const result = await response.json();
  if (!result.permissions.BROWSE_PROJECTS?.havePermission || !result.permissions.EDIT_ISSUES?.havePermission) {
    throw new Error('You need access to edit this Jira issue.');
  }
  return {
    issueId,
    key: `issue:${issueId}`,
    actor: context.accountId,
    reviewer: Boolean(result.permissions.ADMINISTER_PROJECTS?.havePermission),
  };
}

function present(record, access, now, evidence) {
  const state = record?.state;
  return { revision: record?.revision, state: state && {
    request: state.request, snapshot: state.snapshot, approval: state.approval,
    history: state.history, retired: state.retired,
  }, evidence, evaluation: evaluate(state, now, evidence), actor: access.actor, reviewer: access.reviewer };
}

resolver.define('load', async ({ context }) => {
  const user = await access(context);
  const record = await kvs.entity(entityName).get(user.key);
  return present(record, user, Date.now(), await readEvidence(record?.state, api.asUser()));
});

resolver.define('discover', async ({ context }) => {
  const user = await access(context);
  return discover(context.cloudId, user.issueId);
});

resolver.define('pipelineSetup', async ({ context }) => {
  const user = await access(context);
  const record = await kvs.entity(entityName).get(user.key);
  if (!record || record.state.retired || !user.reviewer || record.state.request.owner === user.actor) {
    throw new Error('A separate Jira project administrator must configure pipeline access on an open retirement.');
  }
  try {
    return { url: await webTrigger.getUrl('sunset-pipeline-preflight'), issueId: user.issueId };
  } catch {
    throw new Error('Could not generate the Bitbucket preflight URL. Try again.');
  }
});

resolver.define('save', async ({ context, payload }) => {
  const user = await access(context);
  const current = await kvs.entity(entityName).get(user.key);
  if ((current?.revision ?? 0) !== payload.revision) {
    throw new Error('The request changed. Refresh the panel before trying again.');
  }

  const client = api.asUser();
  const evidence = await readEvidence(current?.state, client);
  const now = Date.now();
  const owner = current?.state.request.owner === user.actor;
  const reviewer = user.reviewer && !owner;
  if (current?.state.retired) throw new Error('This retirement is closed.');
  let state;
  switch (payload.action) {
    case 'configure':
      if (current) throw new Error('This issue already has a retirement request.');
      state = { request: configure(payload.input, user.actor, now) };
      break;
    case 'import':
      if (!owner) throw new Error('Only the retirement owner can import usage.');
      state = applySnapshot(current.state, parseSnapshot(payload.input, now), now, evidence);
      if (state === current.state) return present(current, user, now, evidence);
      break;
    case 'approve':
      if (!reviewer) throw new Error('A separate Jira project administrator must review.');
      state = approve(current?.state, user.actor, now, evidence);
      break;
    case 'migration': {
      if (!owner && !reviewer) throw new Error('Only the owner or reviewer can manage migration evidence.');
      const key = field(payload.input.migrationKey, 'a migration issue key').toUpperCase();
      if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(key)) throw new Error('Enter a Jira issue key.');
      const issue = await jiraIssue(client, key);
      if (!issue?.id || issue.id === user.issueId) throw new Error('Choose a different, accessible Jira issue.');
      const migrations = current.state.migrations ?? [];
      const existing = migrations.find((item) => item.id === issue.id);
      if (!owner && !existing) throw new Error('The owner must link this migration first.');
      if (migrations.length >= 20 && !existing) throw new Error('A retirement can contain at most 20 migration links.');
      const consumer = owner ? field(payload.input.consumer, 'an opaque consumer ID', 80) : existing.consumer;
      if (!/^[a-zA-Z0-9_.-]+$/.test(consumer)) throw new Error('Use an opaque consumer ID.');
      if (migrations.some((item) => item.id !== issue.id && item.consumer === consumer)) {
        throw new Error('This consumer already has a migration issue.');
      }
      const requiresVerification = owner ? payload.input.infrequent === true : existing.requiresVerification;
      if (!owner && issue.fields.status.statusCategory.key !== 'done') throw new Error('Complete the migration issue first.');
      const reference = { id: issue.id, consumer, requiresVerification,
        verifiedAt: reviewer ? issue.fields.updated : null };
      state = { ...current.state, migrations: [...migrations.filter((item) => item.id !== issue.id), reference] };
      break;
    }
    case 'exception': {
      if (!current || !reviewer) throw new Error('A separate Jira project administrator must confirm exceptions.');
      const id = field(payload.input.pageId, 'a Confluence page ID');
      if (!/^\d+$/.test(id)) throw new Error('Enter a numeric Confluence page ID.');
      const page = await confluencePage(client, id);
      if (page?.status !== 'current' || !Number.isInteger(page.version?.number)) throw new Error('Open a current, accessible Confluence page.');
      const exceptions = current.state.exceptions ?? [];
      if (exceptions.length >= 20 && !exceptions.some((item) => item.id === id)) throw new Error('A retirement can contain at most 20 exceptions.');
      const reference = { id, confirmedVersion: page.version.number, until: utc(payload.input.until), reviewer: user.actor };
      state = { ...current.state, exceptions: [...exceptions.filter((item) => item.id !== id), reference] };
      break;
    }
    case 'pipeline': {
      if (!current || !reviewer) throw new Error('A separate Jira project administrator must configure pipeline access.');
      const token = field(payload.input.pipelineToken, 'a random pipeline token', 128);
      if (!/^[a-f0-9]{64}$/i.test(token)) throw new Error('Use a randomly generated 64-character hexadecimal token.');
      const repository = field(payload.input.repository, 'a Bitbucket repository UUID');
      const environment = field(payload.input.environment, 'a deployment environment UUID');
      state = { ...current.state, pipeline: { repository, environment, digest: hash(token) } };
      break;
    }
    case 'reschedule':
      if (!owner) throw new Error('Only the retirement owner can reschedule.');
      state = { ...current.state, request: { ...current.state.request, shutdown: utc(payload.input.shutdown) } };
      if (state.request.shutdown <= now) throw new Error('Choose a shutdown time in the future.');
      break;
    case 'close':
      if (!reviewer) throw new Error('A separate Jira project administrator must record completion.');
      state = closeRetirement(current?.state, user.actor, now, evidence, payload.input);
      break;
    default:
      throw new Error('Unknown retirement action.');
  }

  if (['migration', 'exception', 'reschedule', 'pipeline'].includes(payload.action) && state.approval) {
    state.approval = { ...state.approval, validUntil: Math.min(state.approval.validUntil, now) };
  }
  const updatedEvidence = ['migration', 'exception', 'reschedule'].includes(payload.action)
    ? await readEvidence(state, client) : evidence;
  const decision = evaluate(state, now, updatedEvidence);
  state.history = [...(current?.state.history ?? []).slice(-49), {
    action: payload.action, actor: user.actor, at: now, status: decision.status,
    observedThrough: state.snapshot?.end ?? null,
    activeConsumerCount: decision.active.length,
    evidenceDigest: updatedEvidence.revision ? hash(updatedEvidence.revision) : null,
  }];
  const next = { revision: (current?.revision ?? 0) + 1, state };
  try {
    if (!current) {
      await kvs.entity(entityName).set(user.key, next, { keyPolicy: 'FAIL_IF_EXISTS' });
    } else {
      const conditions = new Filter().and('revision', FilterConditions.equalTo(current.revision));
      await kvs.transact().set(user.key, next, { entityName, conditions }).execute();
    }
  } catch (error) {
    console.error('Retirement storage write failed', error.code);
    throw new Error('The change could not be saved. Refresh the panel before trying again.');
  }
  return present(next, user, now, updatedEvidence);
});

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

export async function rovoDecision(payload, context) {
  const accountId = context?.principal?.accountId ?? context?.accountId;
  if (!accountId || !/^[A-Z][A-Z0-9_]*-\d+$/i.test(payload?.issueKey ?? '')) {
    return { status: 'Unavailable' };
  }
  const client = api.asUser();
  const issue = await jiraIssue(client, payload.issueKey);
  if (!issue) return { status: 'Unavailable' };
  let user;
  try {
    user = await access({ accountId, extension: { issue } });
  } catch {
    return { status: 'Unavailable' };
  }
  const record = await kvs.entity(entityName).get(user.key);
  if (!record) return { status: 'No retirement registered' };
  const evidence = await readEvidence(record.state, client);
  return { issue: `/browse/${issue.key}`, evidenceThrough: record.state.snapshot?.end,
    ...evaluate(record.state, Date.now(), evidence), migrations: evidence.migrations, exceptions: evidence.exceptions };
}

function respond(statusCode, body) {
  return { statusCode, headers: { 'Content-Type': ['application/json'], 'Cache-Control': ['no-store'] }, body: JSON.stringify(body) };
}

export async function pipelinePreflight(request) {
  if (request.method !== 'POST' || typeof request.body !== 'string' || request.body.length > 2048) {
    return respond(400, { allowed: false });
  }
  try {
    const input = JSON.parse(request.body);
    const token = Object.entries(request.headers ?? {}).find(([name]) => name.toLowerCase() === 'authorization')?.[1]?.[0];
    if (!/^Bearer [a-f0-9]{64}$/i.test(token ?? '') || !/^\d+$/.test(input.issueId ?? '')) {
      return respond(403, { allowed: false });
    }
    const key = `issue:${input.issueId}`;
    const store = kvs.entity(entityName);
    const record = await store.get(key);
    const binding = record?.state.pipeline;
    if (!binding || !timingSafeEqual(Buffer.from(binding.digest), Buffer.from(hash(token.slice(7))))
      || binding.repository !== input.repository || binding.environment !== input.environment) {
      return respond(403, { allowed: false });
    }
    const client = api.asApp();
    if (!await jiraIssue(client, input.issueId)) return respond(409, { allowed: false, status: 'Unknown' });
    const evidence = await readEvidence(record.state, client);
    const latest = await store.get(key);
    if (latest?.revision !== record.revision) return respond(409, { allowed: false, status: 'Review required' });
    const verdict = evaluate(record.state, Date.now(), evidence);
    const allowed = verdict.approvalValid;
    return respond(allowed ? 200 : 409, { allowed, status: verdict.status, revision: record.revision });
  } catch {
    return respond(503, { allowed: false, status: 'Unknown' });
  }
}

export const handler = resolver.getDefinitions();
