# Sunset Check

**Catch active API consumers before shutdown.** Sunset Check reopens the review when new evidence makes a Jira approval stale. A Bitbucket preflight checks the current decision and stops the configured retirement step when approval no longer holds.

Built by **Team Last Call** for **Codegeist 2026 · Apps for Software Teams**.

[Watch the demo](https://www.youtube.com/watch?v=wlvyXatEKWU) · [View the Devpost submission](https://devpost.com/software/sunset-check) · [Install for Jira and Confluence](https://developer.atlassian.com/console/install/63d77a25-a746-407a-8d8c-f626c4a39b26?signature=AYABeKG3jofNDby9v2xCZk2XXtUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBiY9EuXLXKmToWA741%2B5a4wAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDFuYGYPk7zliX069PgIBEIA7LJz7vd0BSt5qGBHqSpXH6qGwXcpparBJ3AiFE8L09d4IZIXGzb7psAOqpN079fo5pI5OVm%2FSk9VknqgAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHSQUB%2BPIZ%2BRgu5wEivuJ8sAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMlyy5SmphhcVKUBHyAgEQgDtxTkLm%2FGJAG3UEDIBZuK3QqVaBT6YnuqpOazBt75dMvaCOfST2%2BjhnNb34t8Auqevrv97lVOKjDnVBCgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAaEnCK1ydRsRwuc1O%2F0jVugAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzT5VT9Gpjjc7L3kiYCARCAOxO5YR8GDJPW3QY3u%2B16UAHc2P8UYrz8GybEH0zpCW17v9A7ss7ATU3eU0PTYnuYWGIECPxThKtN0SkUAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGriSbf74EoDT%2F62hXHc7pX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLk4CA%2FHa6VoyasJ%2BIo%2FC7ovqfIqxVoT7Yen%2BPn%2FmJOmEDqL8G0uW2WW4vwslY6mb6BtUJLMDgRV8aRHJY6rCo4dE4%3D&product=jira&product=confluence) · [Follow the judge testing guide](Judge%20Guide.md) · [Read the privacy notice](https://gist.github.com/Aakarsh2007/fb1f6c3ccd85950a7235c65b7164febe)

## Try it as a judge

Install the signed production build on an Atlassian Cloud site you administer. Open Sunset Check on a test Jira issue. The [judge guide](Judge%20Guide.md#test-approval-invalidation-with-a-usage-export) walks through the shortest test with two accounts and synthetic CSV data. Approve a complete zero-call export, then import a newer report with 12 requests from one caller. Verify that Jira changes from **Approved** to **Review required** and identifies the caller.

| Atlassian capability | What to look for |
| --- | --- |
| Forge and Jira | Register a retirement, review usage evidence, and record the decision on the issue. |
| Confluence and Teamwork Graph | Discover a linked customer extension and verify that a confirmed extension covering the shutdown blocks retirement. |
| Rovo | Ask the Sunset Check agent for the current verdict and why it was reached. |
| Bitbucket Pipelines | Observe preflight stop a sandbox run after approval is invalidated and pass after fresh approval. |

The production installer was tested on a fresh Atlassian site. The [demo](https://www.youtube.com/watch?v=wlvyXatEKWU) shows the failed and successful Bitbucket runs and the reviewer recording completion. Review the [public Bitbucket run evidence](docs/Bitbucket%20Evidence.md) for the blocked run, the successful rerun, and the final Jira record. To reproduce the check, use the [pipeline definition](bitbucket-pipelines.yml), [preflight script](scripts/preflight.mjs), and sandbox setup below. The sandbox leaves real endpoints untouched.

## Develop and deploy

1. Install the Forge CLI, log in with your Atlassian account, and run `npm ci` from this directory.
2. Use the existing app registration in the manifest. Run `forge lint`, then deploy to development and upgrade the existing Jira installation to grant the new scopes.
3. Connect Confluence for the same site through Atlassian Administration and ensure Rovo is enabled.
4. Open a Jira issue you can edit and open **Sunset Check**. A separate Jira project administrator acts as reviewer.

## Set up connected evidence and preflight

- **Teamwork Graph.** Save [the Jira query](config/linked-evidence.cypher) and [the Confluence query](config/linked-exceptions.cypher) against the registered app using the [persisted query workflow](https://developer.atlassian.com/platform/teamwork-graph/persisted-cypher-queries/). For both, declare `issueAri` as a required ARI. Set the respective query keys as `SUNSET_GRAPH_QUERY_KEY` and `SUNSET_GRAPH_EXCEPTION_QUERY_KEY` before deploying. Add an outgoing Jira link from the retirement issue to a migration issue, and a link from the Confluence page back to the retirement issue. Run **Discover with Teamwork Graph**, then confirm the evidence in Jira.
- **Migrations and exceptions.** Link each migration issue with an opaque consumer ID. Mark infrequent integrations for separate reviewer verification. Review the exception in Confluence and use the panel to attest its expiry for this endpoint. A page change requires verification again.
- **Rovo.** Select **Sunset Check** in Rovo and ask why a specific Jira issue's retirement is blocked. Compare the returned verdict and linked evidence with the Jira panel.
- **Bitbucket.** As the reviewer, select **Get Bitbucket setup values** in the Jira panel to get the installation-specific preflight URL and numeric issue ID. In the panel, the reviewer binds a generated 32-byte hexadecimal secret to the target repository UUID and test deployment environment UUID. Mirror the pipeline files into an authorized Bitbucket sandbox repo. Add deployment variables `SUNSET_PREFLIGHT_URL`, `SUNSET_ISSUE_ID` (numeric Jira issue ID), and secured `SUNSET_PREFLIGHT_TOKEN`. Use a unique secret per retirement, and restrict access to the test deployment environment. The Forge app identity needs read access to the linked Jira and Confluence sources for preflight to return a decision. Run the custom **sunset-check-sandbox** pipeline once while approved and again after later usage invalidates that approval.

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
