import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button, Checkbox, Heading, Inline, Label, SectionMessage, Stack, Text, TextArea, Textfield,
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

function Fields({ fields, update }) {
  return fields.map(([name, label]) => (
    <Stack key={name} space="space.050">
      <Label labelFor={name}>{label}</Label>
      <Textfield id={name} onChange={(event) => update(name, event.target.value)} />
    </Stack>
  ));
}

function App() {
  const [record, setRecord] = useState(null);
  const [input, setInput] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  async function run(action) {
    setError('');
    setBusy(true);
    try {
      const result = action
        ? await invoke('save', { action, revision: record?.revision ?? 0, input })
        : await invoke('load');
      setRecord(result);
      if (action === 'configure') setInput({});
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { run(); }, []);

  const update = (name, value) => setInput((previous) => ({ ...previous, [name]: value }));
  const { state, evaluation, actor, reviewer } = record ?? {};
  return (
    <Stack space="space.200">
      <Heading size="medium">Sunset Check</Heading>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {record && !state && (
        <Stack space="space.150">
          <Heading size="small">Register an API retirement</Heading>
          <Fields fields={requestFields} update={update} />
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
          {evaluation.unknown && <Text>Provide a complete seven-day export observed within the last 24 hours.</Text>}
          {evaluation.active.map((consumer) => (
            <Text key={consumer.id}>{consumer.id} made {consumer.count} requests in the export.
              Last seen {formatDate(consumer.lastSeen)}.
            </Text>
          ))}
          {reviewer && actor !== state.request.owner && evaluation.readiness === 'Ready for review'
            && !evaluation.approvalValid && (
            <Button appearance="primary" isDisabled={busy} onClick={() => run('approve')}>Approve usage review</Button>
          )}
          {actor === state.request.owner && (
            <Stack space="space.150">
              <Heading size="small">Import production usage</Heading>
              <Fields fields={snapshotFields} update={update} />
              <Label labelFor="csv">Aggregated usage CSV</Label>
              <TextArea id="csv" placeholder="consumer_id,request_count,last_seen_utc"
                onChange={(event) => update('csv', event.target.value)} />
              <Checkbox label="Export covers this production endpoint and the entire observation window"
                onChange={(event) => update('complete', event.target.checked)} />
              <Button appearance="primary" isDisabled={busy} onClick={() => run('import')}>Import usage</Button>
            </Stack>
          )}
        </Stack>
      )}
      <Inline><Button isDisabled={busy} onClick={() => run()}>Refresh</Button></Inline>
    </Stack>
  );
}

ForgeReconciler.render(<App />);
