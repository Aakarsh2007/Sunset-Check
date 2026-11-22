# Sunset Check Devpost draft

**Category** Apps for Software Teams

**One-line pitch** Sunset Check tells API owners when new customer traffic makes an approved shutdown unsafe to proceed without another review.

## The problem

A Jira migration ticket can say Done while an integration still calls the old endpoint. Turning off a billing API at that point can interrupt invoice syncing. Release managers need to know what the traffic shows when they make the shutdown decision.

## What it does

An API owner registers a planned shutdown in Jira and imports aggregated production usage. A separate reviewer can approve the usage review based on a fresh, complete export. If a subsequent export shows that a consumer still depends on the endpoint, Sunset Check marks the approval **Review required** and shows the consumer and last observed use. Stale or incomplete evidence cannot support approval.

## How we built it

Sunset Check runs on Atlassian Forge in a Jira issue panel. Its resolver verifies Jira permissions, stores issue-scoped evidence and decisions, and evaluates readiness with explicit rules. Conditional writes protect the decision from concurrent updates. The app works with aggregated exports containing opaque consumer IDs.

## What to show judges

Use a synthetic billing example to show the transition from **Approved** to **Review required** after a later import. Show the last-seen timestamp and explain what the release manager would do next. Include the install link, the verified setup steps from the judge guide, and the public demo URL once available.

See [Judge Guide](Judge%20Guide.md) for the install walkthrough and video outline.
