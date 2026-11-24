# Sunset Check

Sunset Check is a Forge Jira issue panel for reviewing evidence before retiring an API endpoint. It combines usage exports with Jira migration issues and Confluence exceptions, and shares the decision with Rovo and a Bitbucket sandbox preflight.

## Install on a development site

1. Install the Forge CLI, log in with your Atlassian account, and run `npm ci` from this directory.
2. Use the existing app registration in the manifest. Run `forge lint`, then deploy to development and upgrade the existing Jira installation to grant the new scopes.
3. Connect Confluence for the same site through Atlassian Administration and ensure Rovo is enabled.
4. Open a Jira issue you can edit and open **Sunset Check**. A separate Jira project administrator acts as reviewer.

## Set up connected evidence and preflight

- **Teamwork Graph.** Save [the Jira query](config/linked-evidence.cypher) and [the Confluence query](config/linked-exceptions.cypher) against the registered app using the [persisted query workflow](https://developer.atlassian.com/platform/teamwork-graph/persisted-cypher-queries/). For both, declare `issueAri` as a required ARI. Set the respective query keys as `SUNSET_GRAPH_QUERY_KEY` and `SUNSET_GRAPH_EXCEPTION_QUERY_KEY` before deploying. Add an outgoing Jira link from the retirement issue to a migration issue, and a link from the Confluence page back to the retirement issue. Run **Discover with Teamwork Graph**, then confirm the evidence in Jira.
- **Migrations and exceptions.** Link each migration issue with an opaque consumer ID. Mark infrequent integrations for separate reviewer verification. Review the exception in Confluence and use the panel to attest its expiry for this endpoint. A page change requires verification again.
- **Rovo.** Select **Sunset Check** in Rovo and ask why a specific Jira issue's retirement is blocked. Compare the returned verdict and linked evidence with the Jira panel.
- **Bitbucket.** Create a Forge web trigger for `sunset-pipeline-preflight` on the Jira installation. In the panel, the reviewer binds a generated 32-byte hexadecimal secret to the target repository UUID and test deployment environment UUID. Mirror the pipeline files into an authorized Bitbucket sandbox repo. Add deployment variables `SUNSET_PREFLIGHT_URL`, `SUNSET_ISSUE_ID` (numeric Jira issue ID), and secured `SUNSET_PREFLIGHT_TOKEN`. Use a unique secret per retirement, and restrict access to the test deployment environment. The Forge app identity needs read access to the linked Jira and Confluence sources for preflight to return a decision. Run the custom **sunset-check-sandbox** pipeline once while approved and again after later usage invalidates that approval.

## Try the first workflow

1. Register a production endpoint with a future UTC shutdown time.
2. Paste an export containing the following header. Provide a source and a UTC window spanning at least seven days and ending less than 24 hours ago. Confirm completeness only if the export covers the full endpoint and time window. A header-only export represents zero observed calls.

   ```csv
   consumer_id,request_count,last_seen_utc
   ```

3. Have the reviewer open the issue panel and approve the usage review.
4. Import a snapshot with a later observation end and a row for a real or synthetic consumer. Use a last-seen time within the new observation window. Verify that the panel shows **Review required** and identifies the caller.

Use opaque consumer IDs and aggregated counts. The supported CSV is comma-delimited, with one row per consumer, a simple unquoted ID, a positive integer count, and a UTC timestamp such as `2026-12-01T09:00:00Z`. Each accepted import retains positive observations from earlier exports until they leave the rolling seven-day review window. A later export that omits a recent caller therefore keeps the retirement blocked, and the reviewer can distinguish earlier observations from current ones. The panel records up to 50 app actions. Connected sources are rechecked when the app reads a decision or a pipeline calls preflight. A deployment attempt must pass preflight immediately before its retirement step.

Run the local rules tests with `npm test`.
