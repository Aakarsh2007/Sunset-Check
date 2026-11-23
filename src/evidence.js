import api, { route } from '@forge/api';
import { evidenceRules } from './retirement';

async function getJson(request) {
  try {
    const response = await request();
    if (response.ok) return await response.json();
  } catch {
    // Unavailable evidence must block approval.
  }
  return null;
}

export function jiraIssue(client, issue) {
  return getJson(() => client.requestJira(
    route`/rest/api/3/issue/${issue}?fields=status,updated,assignee`
  ));
}

export function confluencePage(client, id) {
  return getJson(() => client.requestConfluence(route`/wiki/api/v2/pages/${id}`));
}

export async function readEvidence(state, client) {
  const [migrations, exceptions] = await Promise.all([
    Promise.all((state?.migrations ?? []).map(async (reference) => {
      const issue = await jiraIssue(client, reference.id);
      if (!issue?.fields?.updated || !issue.fields.status?.statusCategory?.key) return { available: false };
      return { ...reference, key: issue.key, updated: issue.fields.updated,
        done: issue.fields.status.statusCategory.key === 'done',
        verified: reference.verifiedAt === issue.fields.updated,
        owner: issue.fields.assignee?.displayName ?? 'Unassigned',
        link: `/browse/${issue.key}` };
    })),
    Promise.all((state?.exceptions ?? []).map(async (reference) => {
      const page = await confluencePage(client, reference.id);
      if (!page || page.status !== 'current' || !Number.isInteger(page.version?.number)) return { available: false };
      return { ...reference, version: page.version.number, title: page.title, link: `/wiki/pages/viewpage.action?pageId=${reference.id}` };
    })),
  ]);
  return { ...evidenceRules(state, migrations, exceptions), migrations, exceptions };
}

export async function discover(cloudId, issueId) {
  const keys = [process.env.SUNSET_GRAPH_QUERY_KEY, process.env.SUNSET_GRAPH_EXCEPTION_QUERY_KEY];
  if (!keys.every(Boolean) || !/^[a-f0-9-]+$/i.test(cloudId ?? '')) {
    throw new Error('Configure the Jira and Confluence Teamwork Graph queries before discovering evidence.');
  }
  const operation = 'sunsetcheck_linkedEvidence';
  const query = `query ${operation}($queryKey: String!, $queryParams: CypherRequestParams) {
    customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25) {
      pageInfo { hasNextPage }
      edges { node { columns { value { ... on CypherQueryResultNode {
        id
        data { __typename ... on JiraWorkItem { key } ... on ConfluencePage { title } }
      } } } } }
    }
  }`;
  const queryParams = { issueAri: `ari:cloud:jira:${cloudId}:issue/${issueId}` };
  const results = await Promise.all(keys.map(async (queryKey, index) => {
    const response = await api.asUser().requestTeamworkGraph(query, { queryKey, queryParams }, operation);
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.errors?.length || !result?.data?.customQuery) {
      console.warn('Teamwork Graph lookup failed', {
        source: index === 0 ? 'Jira' : 'Confluence',
        status: response.status,
        errors: result?.errors?.map(({ extensions, message }) => ({
          code: extensions?.code ?? extensions?.classification,
          reason: message?.replaceAll(queryKey, '[query key]').replaceAll(queryParams.issueAri, '[issue ARI]').slice(0, 200),
        })),
      });
      throw new Error('Teamwork Graph could not verify linked evidence. Try manual linking.');
    }
    return result.data.customQuery;
  }));
  const items = results.flatMap(({ edges }) => edges).flatMap(({ node }) => node.columns.map(({ value }) => {
    const id = value.id?.split('/').pop();
    if (value.data?.__typename === 'JiraWorkItem') return { type: 'Jira', id, label: value.data.key };
    if (value.data?.__typename === 'ConfluencePage') return { type: 'Confluence', id, label: value.data.title };
    return null;
  })).filter(Boolean);
  return { truncated: results.some(({ pageInfo }) => pageInfo.hasNextPage), items };
}
