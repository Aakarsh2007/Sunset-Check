# Sunset Check judge guide

**Category** Apps for Software Teams

Sunset Check helps a team catch API consumers that still depend on a retiring endpoint. It runs inside Jira on Atlassian Forge. The Jira issue panel combines a retirement request, imported usage evidence, and a reviewer decision. An approval returns to **Review required** when a newer export shows an active consumer or the approved evidence expires.

## Install and try

The production installation link will be added after the app is deployed, shared, and tested on a clean Jira Cloud site.

Use two Jira accounts with edit access to the same issue. The reviewer also needs permission to administer that project. In the issue, open **Sunset Check** and register a production endpoint, for example `GET /v1/invoices`, with a future shutdown time in UTC.

1. Under **Import production usage**, enter a source reference such as **Synthetic gateway export**. Set the observation start at least eight days ago and the observation end within the last hour. Paste the header below and confirm the sample covers the entire selected window.
2. Open the same issue from the reviewer account. Refresh the panel and choose **Approve usage review**. The panel should show **Approved**.
3. From the owner account, import a second snapshot with a later observation end that is still in the past. Add the sample row below and replace its timestamp with a UTC timestamp inside the new window and within the past hour.
4. Verify that the panel shows **Review required** and the consumer's last observed use. Refresh as the reviewer to see the same result.

```csv
consumer_id,request_count,last_seen_utc
invoice-sync-customer,12,2026-12-01T09:00:00Z
```

For the first import, paste only the header. This synthetic example assumes complete telemetry. A partial or stale export returns **Unknown** and cannot support approval.

## Demo outline

- **0:00–0:30** Explain how retiring a billing endpoint can interrupt an invoice integration.
- **0:30–1:15** Open the Jira issue. Show the endpoint, proposed shutdown, usage window, and the approved decision.
- **1:15–2:15** Import the later usage snapshot. Show the resulting **Review required** status, the consumer, and last observed use.
- **2:15–3:00** Explain why the reviewer can act while the endpoint is still available. Show how incomplete evidence is handled.
- **3:00–3:30** Explain the Forge and Jira integration. Show any additional integrations only after verifying them in the judge installation.

## Submission checklist

- [ ] Production Forge deployment and installation link tested on a separate Jira site
- [ ] Public YouTube demo under five minutes
- [ ] Devpost description, category, technology explanation, and tested setup instructions
- [ ] Teamwork Graph bonus selected only after an actual integration is verified

[Official Codegeist rules](https://codegeist2026.devpost.com/rules)
