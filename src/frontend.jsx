import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button, Checkbox, Heading, Inline, Label, Link, SectionMessage, Stack, Text, TextArea, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const requestFields = [
  ['service', 'Production service'], ['method', 'HTTP method'], ['route', 'Endpoint path'],
  ['version', 'API version'], ['shutdown', 'Planned shutdown (UTC)'],
];
const snapshotFields = [
  ['source', 'Usage export reference'], ['start', 'Observation start (UTC)'], ['end', 'Observation end (UTC)'],
];
const formatDate = (time) => new Date(time).toISOString();

function Fields({ fields, input, update }) {
  return fields.map(([name, label]) => (
    <Stack key={name} space="space.050">
      <Label labelFor={name}>{label}</Label>
      <Textfield id={name} value={input[name] ?? ''} type={name === 'pipelineToken' ? 'password' : 'text'}
        onChange={(event) => update(name, event.target.value)} />
    </Stack>
  ));
}

function App() {
  const [record, setRecord] = useState(null);
  const [input, setInput] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [discovery, setDiscovery] = useState(null);
  const [pipelineSetup, setPipelineSetup] = useState(null);

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      if (action === 'discover') {
        setDiscovery(await invoke('discover'));
        return;
      }
      if (action === 'pipelineSetup') {
        setPipelineSetup(await invoke('pipelineSetup'));
        return;
      }
      const result = action
        ? await invoke('save', { action, revision: record?.revision ?? 0, input })
        : await invoke('load');
      setRecord(result);
      if (action === 'configure') setInput({});
      if (action === 'pipeline') setInput((previous) => ({ ...previous, pipelineToken: '' }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { run(); }, []);

  const update = (name, value) => setInput((previous) => ({ ...previous, [name]: value }));
  const { state, evaluation, actor, reviewer, evidence } = record ?? {};
  const owner = actor === state?.request.owner;
  const canReview = reviewer && !owner;
  const fields = (definitions) => <Fields fields={definitions} input={input} update={update} />;
  return (
    <Stack space="space.200">
      <Heading size="medium">Sunset Check</Heading>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {record && !state && (
        <Stack space="space.150">
          <Heading size="small">Register an API retirement</Heading>
          {fields(requestFields)}
          <Button appearance="primary" isDisabled={busy} onClick={() => run('configure')}>Register retirement</Button>
        </Stack>
      )}
      {state && (
        <Stack space="space.150">
          <Heading size="small">{evaluation.status}</Heading>
          <Text>{state.request.method} {state.request.route} in {state.request.service} ({state.request.version})</Text>
          <Text>Planned shutdown {formatDate(state.request.shutdown)}</Text>
          {state.snapshot && <Text>Evidence through {formatDate(state.snapshot.end)} from {state.snapshot.source}</Text>}
          {state.approval && <Text>Last usage review approved {formatDate(state.approval.at)}</Text>}
          {state.approval?.approvedObservationEnd && (
            <Text>Original approval evidence through {formatDate(state.approval.approvedObservationEnd)}</Text>
          )}
          {evaluation.usageUnknown && <Text>Provide a complete seven-day export observed within the last 24 hours.</Text>}
          {evaluation.reviewReasons.map((reason) => <Text key={reason}>{reason}</Text>)}
          {evaluation.active.map((consumer) => (
            <Text key={consumer.id}>{consumer.id} made {consumer.count} requests in {consumer.carriedForward ? 'an earlier export' : 'the current export'}.
              Last seen {formatDate(consumer.lastSeen)}.
              {' '}{evidence.migrations.find((item) => item.consumer === consumer.id)?.owner ?? 'API owner to investigate.'}
            </Text>
          ))}
          {evidence.migrations.filter((item) => item.key).map((item) => (
            <Text key={item.id}><Link href={item.link}>{item.key}</Link> · {item.consumer} · {item.owner} · {item.done ? 'Done' : 'Open'}</Text>
          ))}
          {evidence.exceptions.filter((item) => item.link).map((item) => (
            <Text key={item.id}><Link href={item.link}>{item.title}</Link> · Extension through {formatDate(item.until)}</Text>
          ))}
          {canReview && !state.retired && evaluation.readiness === 'Ready for review' && !evaluation.approvalValid && (
            <Button appearance="primary" isDisabled={busy} onClick={() => run('approve')}>Approve usage review</Button>
          )}
          {owner && !state.retired && (
            <Stack space="space.150">
              <Heading size="small">Import production usage</Heading>
              {fields(snapshotFields)}
              <Label labelFor="csv">Aggregated usage CSV</Label>
              <TextArea id="csv" placeholder="consumer_id,request_count,last_seen_utc"
                onChange={(event) => update('csv', event.target.value)} />
              <Checkbox label="Export covers this production endpoint and the entire observation window"
                onChange={(event) => update('complete', event.target.checked)} />
              <Button appearance="primary" isDisabled={busy} onClick={() => run('import')}>Import usage</Button>
              {fields([['shutdown', 'New shutdown time (UTC)']])}
              <Button isDisabled={busy} onClick={() => run('reschedule')}>Reschedule retirement</Button>
            </Stack>
          )}
          {!state.retired && (owner || canReview) && (
            <Stack space="space.150">
              <Heading size="small">Migration evidence</Heading>
              <Button isDisabled={busy} onClick={() => run('discover')}>Discover with Teamwork Graph</Button>
              {discovery && <Text>{discovery.items.length} visible linked records{discovery.truncated ? ' (first page)' : ''}</Text>}
              {discovery?.graphUnavailable && <Text>Some Teamwork Graph evidence is unavailable.</Text>}
              {discovery?.items.map((item, index) => (
                <Button key={index} onClick={() => update(item.type === 'Jira' ? 'migrationKey' : 'pageId',
                  item.type === 'Jira' ? item.label : item.id)}>{item.type} · {item.label} · {item.source}</Button>
              ))}
              {fields([['migrationKey', 'Migration issue key']])}
              {owner && fields([['consumer', 'Consumer ID']])}
              {owner && <Checkbox label="Infrequent consumer needs a verified migration"
                onChange={(event) => update('infrequent', event.target.checked)} />}
              <Button isDisabled={busy} onClick={() => run('migration')}>{owner ? 'Link migration' : 'Confirm replacement migration'}</Button>
            </Stack>
          )}
          {!state.retired && canReview && (
            <Stack space="space.150">
              <Heading size="small">Confirm a Confluence exception</Heading>
              {fields([['pageId', 'Confluence page ID'], ['until', 'Extension valid through (UTC)']])}
              <Button isDisabled={busy} onClick={() => run('exception')}>Confirm exception for this endpoint</Button>
              <Heading size="small">Bitbucket preflight binding</Heading>
              <Button isDisabled={busy} onClick={() => run('pipelineSetup')}>Get Bitbucket setup values</Button>
              {pipelineSetup && (
                <Stack space="space.050">
                  <Label labelFor="preflightUrl">SUNSET_PREFLIGHT_URL</Label>
                  <Textfield id="preflightUrl" value={pipelineSetup.url} isReadOnly />
                  <Label labelFor="preflightIssueId">SUNSET_ISSUE_ID</Label>
                  <Textfield id="preflightIssueId" value={pipelineSetup.issueId} isReadOnly />
                </Stack>
              )}
              {fields([['repository', 'Repository UUID'], ['environment', 'Deployment environment UUID'],
                ['pipelineToken', '64-character preflight secret']])}
              <Button isDisabled={busy} onClick={() => run('pipeline')}>Save pipeline binding</Button>
              {evaluation.approvalValid && (
                <Stack space="space.100">
                  {fields([['execution', 'Execution or pipeline run reference']])}
                  <Checkbox label="I verified successful execution for this endpoint"
                    isChecked={input.executionConfirmed === true}
                    onChange={(event) => update('executionConfirmed', event.target.checked)} />
                  <Button isDisabled={busy || !input.executionConfirmed} onClick={() => run('close')}>
                    Record completed retirement
                  </Button>
                </Stack>
              )}
            </Stack>
          )}
          {state.retired && <Text>Retired {formatDate(state.retired.at)} · {state.retired.reference}
            {state.retired.verification === 'reviewer-attested' ? ' · Execution confirmed by reviewer' : ''}</Text>}
          {!!state.history?.length && <Heading size="small">Recent decisions</Heading>}
          {state.history?.slice(-5).reverse().map((event, index) => (
            <Text key={index}>{formatDate(event.at)} · {event.action} · {event.status}</Text>
          ))}
        </Stack>
      )}
      <Inline><Button isDisabled={busy} onClick={() => run()}>Refresh</Button></Inline>
    </Stack>
  );
}

ForgeReconciler.render(<App />);
