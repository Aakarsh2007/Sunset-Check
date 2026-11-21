# Sunset Check

Sunset Check is a Forge Jira issue panel for reviewing production usage before retiring an API endpoint. This first implementation registers a retirement, accepts aggregated usage evidence, and requires a fresh review when traffic reappears or evidence expires.

## Install on a development site

1. Install the Forge CLI, log in with your Atlassian account, and run `npm ci` from this directory.
2. Run `forge register` to register the app and write its ID into the manifest. Use your existing app ID if your team already registered this app.
3. Run `forge lint`, `forge deploy`, and `forge install`. Select Jira on your development site.
4. Open a Jira issue you can edit and open **Sunset Check**. A separate Jira project administrator acts as reviewer.

## Try the first workflow

1. Register a production endpoint with a future UTC shutdown time.
2. Paste an export containing the following header. Provide a source and a UTC window spanning at least seven days and ending less than 24 hours ago. Confirm completeness only if the export covers the full endpoint and time window. A header-only export represents zero observed calls.

   ```csv
   consumer_id,request_count,last_seen_utc
   ```

3. Have the reviewer open the issue panel and approve the usage review.
4. Import a snapshot with a later observation end and a row for a real or synthetic consumer. Use a last-seen time within the new observation window. Verify that the panel shows **Review required** and identifies the caller.

Use opaque consumer IDs and aggregated counts. The supported CSV is comma-delimited, with one row per consumer, a simple unquoted ID, a positive integer count, and a UTC timestamp such as `2026-12-01T09:00:00Z`. Usage approval covers only the uploaded telemetry. Jira migration verification, Confluence exceptions, Teamwork Graph integration, persistent decision history, and the final retirement workflow are pending.

Run the local rules tests with `npm test`.
