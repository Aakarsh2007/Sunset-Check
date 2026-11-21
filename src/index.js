import api, { route } from '@forge/api';
import { Filter, FilterConditions, kvs } from '@forge/kvs';
import Resolver from '@forge/resolver';
import { applySnapshot, approve, configure, evaluate, parseSnapshot } from './retirement';

const resolver = new Resolver();
const entityName = 'retirement';

async function access(context) {
  const issueId = context.extension?.issue?.id;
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
    key: `issue:${issueId}`,
    actor: context.accountId,
    reviewer: Boolean(result.permissions.ADMINISTER_PROJECTS?.havePermission),
  };
}

function present(record, access, now) {
  return { ...record, evaluation: evaluate(record?.state, now), actor: access.actor, reviewer: access.reviewer };
}

resolver.define('load', async ({ context }) => {
  const user = await access(context);
  return present(await kvs.entity(entityName).get(user.key), user, Date.now());
});

resolver.define('save', async ({ context, payload }) => {
  const user = await access(context);
  const current = await kvs.entity(entityName).get(user.key);
  if ((current?.revision ?? 0) !== payload.revision) {
    throw new Error('The request changed. Refresh the panel before trying again.');
  }

  const now = Date.now();
  let state;
  switch (payload.action) {
    case 'configure':
      if (current) throw new Error('This issue already has a retirement request.');
      state = { request: configure(payload.input, user.actor, now) };
      break;
    case 'import':
      if (current?.state.request.owner !== user.actor) throw new Error('Only the retirement owner can import usage.');
      state = applySnapshot(current.state, parseSnapshot(payload.input, now), now);
      if (state === current.state) return present(current, user, now);
      break;
    case 'approve':
      if (!user.reviewer) throw new Error('Only a Jira project administrator can review.');
      state = approve(current?.state, user.actor, now);
      break;
    default:
      throw new Error('Unknown retirement action.');
  }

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
  return present(next, user, now);
});

export const handler = resolver.getDefinitions();
