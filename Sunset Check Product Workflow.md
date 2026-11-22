# Sunset Check product workflow

## Product decision

Sunset Check helps API owners decide whether to retire an endpoint before a customer integration breaks. A team uses its existing gateway usage export, Jira migration tickets, and Confluence exceptions. The app records the evidence a reviewer approved and requests a fresh review when relevant evidence changes.

The competition release covers one production endpoint per retirement request and one supported gateway export format. It includes onboarding, permissions, review history, and an installable sample scenario. Jira, Confluence, Teamwork Graph, Rovo, and Bitbucket Pipelines are committed deliverables. The application reports **Approved**, **Review required**, or **Retired** in Jira. A Bitbucket preflight prevents the sample retirement pipeline from proceeding without a current approval. The team retains control of executing the shutdown.

The business hypothesis is that a team can catch a dependency while the API is still available and spend less time reconciling records. This depends on the team's telemetry coverage and ability to identify consumers. Infrequent jobs may require positive migration evidence even when recent traffic is zero. [Atlassian’s public shutdown process](https://developer.atlassian.com/cloud/bitbucket/changelog/)

## What past winners change in this plan

- **Compass Whiteboard, 2024 Software Development winner.** Make dependencies visible where the decision happens. Put affected consumers, migration owners, blockers, and source links in the Jira review panel. [2024 winners](https://www.atlassian.com/blog/developers/codegeist-2024-winners)
- **Secure Notes for Jira, 2025 Software Teams winner.** Give the reviewer a specific action in Jira and enforce who may take it. Show the evidence revision, the reviewer, and exactly why a previous approval became invalid. [2025 winners](https://www.atlassian.com/blog/development/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition)
- **FleetOps, 2025 Specialized Industries winner.** Turn an incoming signal into work someone can act on. Match a consumer ID to its migration issue, show the assigned owner, and keep unresolved identities visible for the API owner. [2025 winners](https://www.atlassian.com/blog/development/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition)

## Who does what

| Role | Responsibilities |
| --- | --- |
| Site admin | Installs the app, configures permitted Jira projects, reviewer access, and evidence defaults. |
| API owner | Creates the retirement, links migrations and exceptions, and imports telemetry. |
| Migration owner | Updates their Jira task and records evidence that the integration works on the replacement. |
| Reviewer | Reviews the evidence, approves an eligible request, and confirms retirement after execution. |

An owner can view and manage only requests in projects they can access. Restrict approval to authorized reviewers and require someone other than the request owner. Show restricted source material only to users who can access it.

## End-to-end workflow

1. **Set up.** The admin opens the app from Jira and chooses a project, reviewer group, and policy defaults. Onboarding offers a sample scenario with synthetic data and a blank production workflow.
2. **Register a retirement.** From a Jira change issue, the owner records the production service, API version, HTTP method, route template, replacement, proposed shutdown time, and accountable owner. The app records the endpoint identity and confirms the review window and permitted source.
3. **Link migration work.** Teamwork Graph retrieves linked Jira tasks and Confluence pages from the retirement issue. The owner confirms stable consumer IDs and identifies longer-running jobs. Missing access or unavailable retrieval must be visible.
4. **Record exceptions.** A reviewer verifies the linked Confluence decision, including affected consumer, endpoint, valid-through timestamp, approver, and reason. If shutdown would fall inside the extension, that retirement is blocked. An expired extension does not clear continuing traffic.
5. **Import usage.** The owner uploads a complete snapshot for the endpoint and time window. Preview accepted and rejected rows, unmatched consumer IDs, and coverage metadata before committing. Show the latest accepted snapshot and last successful check on the Jira panel.
6. **Evaluate readiness.** Check actual old-endpoint traffic, telemetry freshness and coverage, migration evidence, and active extensions. Display each finding with its source, observed time, and owner. A Jira task marked Done must not cancel contradictory telemetry.
7. **Approve.** An authorized reviewer approves the current evidence revision. Record the actor, time, policy, endpoint, planned shutdown time, evidence references, and verdict. Recheck before execution. If a new blocker appears, relevant scope changes, or evidence becomes stale, set the request to **Review required**. When the blocker clears, require a new approval.
8. **Explain and preflight.** The Rovo agent reads the same verdict and evidence as Jira and explains the next action with source links. Bitbucket Pipelines requests a fresh, read-only preflight for the exact retirement immediately before the sample retirement step. Proceed only on a current matching approval.
9. **Close.** After execution, a reviewer records completion time and links the pipeline run. Preserve history. Allow a new linked request for rollback or rescheduling.

## Readiness and approval rules

Readiness is computed from evidence. Approval is a separate human decision. A known blocker takes precedence over unknown coverage, but the panel displays both.

| Readiness | Conditions | Action |
| --- | --- | --- |
| Blocked | Traffic to the old production endpoint inside the review window, an open required migration, or a verified extension that conflicts with the retirement date. | Route each blocker to an owner. |
| Unknown | Missing or stale snapshot, incomplete coverage, missing access to required evidence, unmatched consumer activity that cannot be resolved, or no positive migration evidence for a known infrequent integration. | Collect or verify evidence. Approval stays unavailable. |
| Ready for review | Required evidence is current and complete and all blockers are resolved under the configured policy. | Reviewer can approve the current evidence revision. |

The app re-evaluates after imports and relevant edits, on a schedule for evidence expiry, and synchronously before approval or recording execution. A newer clean snapshot can preserve approval if it covers the required window and the approved policy, scope, and material evidence remain valid. A change to endpoint, shutdown time, or policy requires fresh approval. Distinguish **data observed through** from **data imported at**. Defaults and lookback are product decisions to confirm with an API owner before implementation. The lookback should reflect job cadence and retention. Example freshness for discussion is 24 hours.

## Data and integration design

| Record | Minimum data |
| --- | --- |
| Retirement request | Site and Jira issue IDs, service and environment IDs, method, normalized route, API version, proposed shutdown UTC time, owner, policy revision. |
| Usage snapshot | Source, observed window start and end in UTC, declared completeness or known gaps, import time, uploader, content hash. Rows carry stable consumer ID, endpoint identity, request count, and last seen UTC time. |
| Migration evidence | Stable consumer ID, Jira issue ID, required status and verification link or reviewer-confirmed test, cadence when relevant. |
| Exception | Consumer ID, scope, verified Confluence page reference and version, valid-through time, approving reviewer. |
| Decision | Approval state, reviewer, evaluation revision, timestamp, reason, and source references. History records subsequent changes. |

Store aggregated facts and source links. Exclude request bodies, tokens, raw headers, and unrelated endpoints from imports. Use site-scoped storage and permission checks at read and write. Keep the Jira change summary free of restricted customer or document content. Confluence holds the documented decision or waiver. Gateway tooling remains the source of usage data.

Use one Forge decision engine for Jira, Rovo, and pipeline preflight. Store decision revisions atomically and recheck source permissions at the point of access. Verify integration access, scopes, scheduling, storage limits, and clean-site installation early.

| Integration | Build deliverable | Acceptance check |
| --- | --- | --- |
| Jira | Issue panel, migration task evidence, owner mapping, human approval, and decision history. | A Done issue with new old-endpoint traffic shows both conflicting sources and moves to Review required. |
| Confluence | Linked and versioned shutdown exceptions with scope, approver, and UTC expiry. | A valid extension blocks an earlier planned shutdown. A changed page sends the decision back for review. Restricted content stays restricted. |
| Teamwork Graph | Retrieve linked Jira and Confluence evidence with a curated or registered persisted query. Verify decision-critical fields and source access before approval. | A clean installation retrieves real linked records, and a changed record affects the decision. Missing required evidence becomes Unknown. |
| Rovo | Forge `rovo:agent` with a read-only decision lookup action that answers why retirement is blocked and who owns follow-up. | Rovo matches the Jira verdict and links the sources visible to the requester. An inaccessible issue or source yields an access-aware response. |
| Bitbucket Pipelines | Authenticate a preflight call to the Forge decision engine for a configured repository, environment, Jira issue, and endpoint. Use a sandbox pipeline that demonstrates the result without shutting down a live service. | Approved permits the sample step. New traffic, expired evidence, identity mismatch, or an unavailable decision stops it. Recheck immediately before execution and log the evaluated revision. |

Jira Service Management already supports deployment gating. Sunset Check adds the API-specific evidence behind the decision, including consumer traffic, migration work, and approved extensions. Verify the supported Forge authentication path before wiring the pipeline, bind credentials to the installation and repository, and keep them in secured variables. [Forge app REST access](https://developer.atlassian.com/platform/forge/access-rest-apis-exposed-by-a-forge-app/) · [Teamwork Graph API](https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/) · [Bitbucket integration](https://developer.atlassian.com/cloud/bitbucket/) · [JSM deployment gating](https://support.atlassian.com/jira-service-management-cloud/docs/set-up-deployment-gating/)

## Edge cases and acceptance checks

| Scenario | Required behavior |
| --- | --- |
| Ticket says Done but latest snapshot shows production calls | Show Blocked, link both records, and mark any existing approval Review required. |
| Snapshot is fresh but empty | Treat as Unknown unless the source explicitly confirms complete coverage for the required endpoint, window, and environments in scope. |
| Snapshot is stale, partial, sampled, or has a window gap | Mark coverage Unknown and invalidate approval if required evidence is no longer current. |
| Job runs monthly or on demand | Require evidence of migration, such as a successful run on the replacement, or a reviewer-verified retirement of the integration. |
| Same path in staging and production, or GET and POST | Keep scopes distinct. A staging hit or different HTTP method does not block the production endpoint under review. |
| Retries or error responses to the old endpoint | Treat real production attempts as dependency signals. Only explicitly documented sources such as synthetic probes may be filtered under the review policy. |
| Consumer ID missing, ambiguous, or changed | Surface unmatched calls and assign the API owner to resolve identity. If calls to the old production endpoint are confirmed, show Blocked even without a named customer. |
| Duplicate, corrected, or older upload | Identical content has no effect. Timestamp order follows the observed window, not upload time. Corrections are explicit, versioned, and trigger evaluation. |
| Bad CSV, unexpected route, negative count, future timestamp, or oversized upload | Validate before commit. Preserve the prior accepted snapshot and provide actionable errors. |
| Extension has expired, is edited, or access is removed | Re-evaluate the linked evidence. Treat unverifiable required exceptions as Unknown. An extension never hides traffic. |
| Shutdown moves earlier, timezone is ambiguous, or exact expiry is reached | Require a timezone, normalize to UTC, display local time, and re-evaluate the new date. A snapshot at the freshness limit is stale. |
| Approval and upload happen together | Use a revision check so a reviewer cannot approve an obsolete evaluation. On conflict, reload the latest decision. |
| Event is duplicated, late, or fails halfway | Retry idempotently from the latest accepted revision. Show stale or failed evaluation and recheck before approval. A retry cannot restore an invalidated approval. |
| Jira issue is moved or deleted, or reviewer permission is revoked | Resolve by stable issue ID where available. Block new actions when access or approval permission cannot be verified. Keep history according to the configured retention policy. |
| Teamwork Graph is unavailable | Signal which evidence could not be retrieved. Allow explicit links to be verified through supported product access where possible. Required evidence stays Unknown until verified. |
| Evidence arrives after recorded retirement | Preserve the retirement history, surface a follow-up for the owner, and link any rollback or incident through the existing Jira process. |

## Implementation order and finish criteria

| Days | Work and exit check |
| --- | --- |
| 1–4 | Verify the existing Jira install with two users. Prove Graph access, Confluence permissions, the Rovo action, and pipeline authentication in test environments. Replay a real retirement with an API owner and confirm usable exports. |
| 5–12 | Complete Jira owner mapping, Graph discovery, Confluence exceptions, review history, and revision-bound approval. Exercise blocked, unknown, and ready outcomes. |
| 13–20 | Complete the Rovo explanation and Bitbucket preflight. Test invalidation, stale data, access denial, dependency outages, and concurrent writes. |
| 21–26 | Test all integrations on a clean second site using only the judge guide. Compare manual and app-assisted review using the same evidence. Report time to decision, whether the decision changed, and sample size. |
| 27–30 | Record the demo, verify the installation link again, and submit. Preserve buffer by aiming for December 20 ahead of the official deadline on December 23 at 1:30 a.m. IST. |

The demo starts with an approved Jira retirement and a passing sandbox pipeline preflight. Import a fresh snapshot showing a customer whose migration ticket says Done still calling the old API. The panel changes to **Review required** and shows who owns the issue, last observed use, and the source records. Rovo explains the same verdict. Run the pipeline again and show it stop before the sample retirement step. Give judges a second scenario where Confluence records an active extension and the usage export is stale.

Enter **Apps for Software Teams** and target the **Teamwork Graph** and **Rovo agent** bonuses. Verify both bonus flows on the judge installation. Submit the working installation link, all setup steps, the technology explanation, and a public YouTube demo under five minutes. The finish criteria cover working integrations, a clear review panel, a measured migration replay, a distinct evidence-driven approval decision, and a reproducible end-to-end demo. Report avoided disruption as a potential outcome unless demonstrated in a real deployment. [Codegeist official rules](https://codegeist2026.devpost.com/rules)
