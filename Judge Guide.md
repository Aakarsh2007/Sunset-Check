# Sunset Check judge guide

**Category** Apps for Software Teams

Sunset Check helps a team catch API consumers that still depend on a retiring endpoint. It runs inside Jira on Atlassian Forge. The Jira issue panel combines a retirement request, imported usage evidence, and a reviewer decision. An approval returns to **Review required** when a newer export shows an active consumer or the approved evidence expires.

## Install and try

Use the signed production installation link supplied with the submission. In the installer, choose an Atlassian site you administer, install for Jira, and connect Confluence. The app's [privacy notice](https://gist.github.com/Aakarsh2007/fb1f6c3ccd85950a7235c65b7164febe) describes the data it stores.

The signed link was tested on December 4, 2026 on a fresh Cloud Developer Bundle site. The installer reported success for Jira and Confluence. On that site, Sunset Check 3.3.0 registered a synthetic retirement, accepted a usage import, required a separate reviewer, blocked a Bitbucket run after approval was invalidated, allowed a subsequent run after fresh approval, and recorded reviewer-confirmed completion. The Bitbucket run executed a sandbox step only. Use the link from **Forge Developer Console → Sunset Check → Distribution → Installation link** in the submission.

Use two Jira accounts with edit access to the same issue. The reviewer also needs permission to administer that project. In the issue, open **Sunset Check** and register a production endpoint, for example `GET /v1/invoices`, with a future shutdown time in UTC.

[See public Bitbucket run evidence](docs/Bitbucket%20Evidence.md) for the failed preflight, successful rerun, and reviewer-confirmed retirement.

## Connect evidence and test the integrations

1. Install Sunset Check for Jira and Confluence on the same test site. Use a Rovo-enabled site if testing the agent. Start with a synthetic Jira retirement issue and a second Jira issue for its migration.
2. Link the migration issue from the retirement in Jira. Create a Confluence page describing a synthetic extension and link back to the retirement issue. Choose **Discover with Teamwork Graph**. Check that the discovered evidence matches the source records. If installing under a separate Forge app registration, follow the [persisted query setup](README.md#set-up-connected-evidence-and-preflight).
3. As owner, link the migration issue in the panel with an opaque consumer ID. As reviewer, confirm the Confluence page ID and a UTC extension date after the planned shutdown. Verify that this blocks retirement. Use a separate fixture without an extension for the approved pipeline test.
4. In **Ask Rovo**, select **Sunset Check** and ask it to read the retirement decision for the Jira issue key. Compare the verdict and reason with the Jira panel. Ask about a nonexistent issue key and check that it returns **Unavailable**.
5. Configure a private Bitbucket sandbox using the [preflight setup](README.md#set-up-connected-evidence-and-preflight). As the reviewer, select **Get Bitbucket setup values** in the Jira panel. Use the returned URL and numeric issue ID as deployment variables. Bind the Test environment and save its token as a secured deployment variable before approving. Run `sunset-check-sandbox` while Jira shows **Approved**, then reopen the linked migration and rerun. The second run should stop before the sandbox retirement step.
6. To test completion, use a separate approved fixture. After confirming successful execution in the sandbox, the reviewer enters the run reference, checks **I verified successful execution for this endpoint**, and records completion. An expired or invalidated approval prevents completion. Execution verification is a reviewer attestation.

## Test approval invalidation with a usage export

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

- [x] Production Forge deployment and signed installation link tested on a separate site for Jira and Confluence
- [ ] Public YouTube demo under five minutes
- [ ] Devpost description, category, technology explanation, and tested setup instructions
- [ ] Teamwork Graph bonus selected only after an actual integration is verified

[Official Codegeist rules](https://codegeist2026.devpost.com/rules)
