const { SUNSET_PREFLIGHT_URL, SUNSET_PREFLIGHT_TOKEN, SUNSET_ISSUE_ID,
  BITBUCKET_REPO_UUID, BITBUCKET_DEPLOYMENT_ENVIRONMENT_UUID } = process.env;

async function check() {
  if (!SUNSET_PREFLIGHT_URL) {
    throw new Error('Preflight configuration is incomplete.');
  }
  const endpoint = new URL(SUNSET_PREFLIGHT_URL);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password
    || !/^[a-f0-9]{64}$/i.test(SUNSET_PREFLIGHT_TOKEN ?? '')
    || !/^\d+$/.test(SUNSET_ISSUE_ID ?? '') || !BITBUCKET_REPO_UUID || !BITBUCKET_DEPLOYMENT_ENVIRONMENT_UUID) {
    throw new Error('Preflight configuration is incomplete.');
  }
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SUNSET_PREFLIGHT_TOKEN}` },
    body: JSON.stringify({ issueId: SUNSET_ISSUE_ID,
      repository: BITBUCKET_REPO_UUID, environment: BITBUCKET_DEPLOYMENT_ENVIRONMENT_UUID }),
  });
  const verdict = await response.json();
  if (!response.ok || verdict.allowed !== true || verdict.status !== 'Approved'
    || !Number.isInteger(verdict.revision)) {
    throw new Error('Sunset Check did not confirm a current approval.');
  }
  console.log(`Sunset Check approved revision ${verdict.revision}.`);
}

try {
  await check();
} catch (error) {
  console.error(error instanceof SyntaxError || error instanceof TypeError
    ? 'Sunset Check preflight was unavailable or misconfigured.' : error.message);
  process.exitCode = 1;
}
