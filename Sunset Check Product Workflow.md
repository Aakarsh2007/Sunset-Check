# Sunset Check product workflow

## Product decision

Sunset Check helps API owners decide whether to retire an endpoint before a customer integration breaks. A team uses its existing gateway usage export, Jira migration tickets, and Confluence exceptions. The app records the evidence a reviewer approved and requests a fresh review when relevant evidence changes.

The first release covers one production endpoint per retirement request and one supported CSV format. It includes onboarding, permissions, review history, and an installable sample scenario. The team executes the shutdown through its existing process. The product reports **Approved**, **Review required**, or **Retired** in Jira. It never changes the API or triggers a deployment.

The business hypothesis is that a team can catch a dependency while the API is still available and spend less time reconciling records. This depends on the team's telemetry coverage and ability to identify consumers. Infrequent jobs may require positive migration evidence even when recent traffic is zero. [Atlassian’s public shutdown process](https://developer.atlassian.com/cloud/bitbucket/changelog/)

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
3. **Link migration work.** The owner associates stable consumer IDs with Jira migration tasks and identifies longer-running jobs. Use Teamwork Graph to find linked work and Confluence pages where available. Allow the owner to confirm links explicitly. Missing access or unavailable retrieval must be visible.
4. **Record exceptions.** A reviewer verifies the linked Confluence decision, including affected consumer, endpoint, valid-through timestamp, approver, and reason. If shutdown would fall inside the extension, that retirement is blocked. An expired extension does not clear continuing traffic.
5. **Import usage.** The owner uploads a complete snapshot for the endpoint and time window. Preview accepted and rejected rows, unmatched consumer IDs, and coverage metadata before committing. Show the latest accepted snapshot and last successful check on the Jira panel.
6. **Evaluate readiness.** Check actual old-endpoint traffic, telemetry freshness and coverage, migration evidence, and active extensions. Display each finding with its source, observed time, and owner. A Jira task marked Done must not cancel contradictory telemetry.
7. **Approve.** An authorized reviewer approves the current evidence revision. Record the actor, time, policy, endpoint, planned shutdown time, evidence references, and verdict. Recheck before execution. If a new blocker appears, relevant scope changes, or evidence becomes stale, set the request to **Review required**. When the blocker clears, require a new approval.
8. **Close.** After the team executes the retirement, a reviewer records completion time and the execution reference. Preserve history. Allow a new linked request if a rollback or a rescheduled shutdown needs another review.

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

Proposed architecture is a Forge Jira issue panel for review, an admin configuration screen, Forge storage, and a rule engine called after an accepted write. Confirm scheduling, storage limits, permission behavior, and available Teamwork Graph queries before selecting exact modules and scopes. Use Teamwork Graph to bring linked Jira and Confluence evidence into the decision when verified. [Forge issue panel](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/) · [Teamwork Graph API](https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/) · [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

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
| 1–4 | Replay a real retirement with an API owner. Confirm usable usage exports, consumer IDs, and whether a late blocker would change a decision. On a dev site verify Forge install, source permissions, link discovery, and reviewer access before locking architecture. |
| 5–12 | Build setup, request registration, import, and rule evaluation. Run the same sample through blocked, unknown, and ready outcomes. |
| 13–20 | Add approval, revision checks, expiry, history, and onboarding. Exercise the edge-case table, including errors and reloads. |
| 21–26 | Test on a clean second site. Have a tester install with only the written instructions. Compare manual review time and app-assisted review time using the same evidence and report the sample size. |
| 27–30 | Record the demo, verify the installation link again, and submit. Preserve buffer by aiming for December 20 ahead of the official deadline on December 23 at 1:30 a.m. IST. |

The demo starts from an approved Jira retirement. Import a fresh snapshot showing a formerly migrated customer still calling the old API. The panel changes to **Review required**, names the owner, and links the original approval and new evidence. Give judges a second scenario with stale evidence and a documented extension to test the rules independently.

Enter **Apps for Software Teams**. Submit a working installation link, setup instructions, a product and technical description, and a public YouTube demo under five minutes. Claim the Teamwork Graph bonus if the judge installation can exercise the integration. Measure time to decision and blockers surfaced before shutdown. Report avoided disruption as a potential outcome unless a real deployment demonstrates it. [Codegeist official rules](https://codegeist2026.devpost.com/rules)
