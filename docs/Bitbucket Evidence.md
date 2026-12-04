# Bitbucket sandbox verification

On a fresh Atlassian test site, we installed Sunset Check, registered a synthetic retirement in Jira, imported a complete zero-call report, and obtained approval from a separate reviewer. Changing the Bitbucket binding invalidated that approval. The next run stopped at preflight. After fresh approval, the following run reached the sandbox execution step, and the reviewer recorded completion in Jira.

These captures show the original Bitbucket and Jira screens. The sandbox step did not change a real endpoint. The original Pipelines pages require access to the QA repository.

| Evidence | Expected result |
| --- | --- |
| [Run #4](bitbucket/run-4-blocked.jpg) | Preflight did not confirm a current approval. The run stopped before the sandbox action. |
| [Run #5](bitbucket/run-5-passed.jpg) | The run passed after fresh approval, reaching the sandbox action. |
| [Jira retirement record](bitbucket/jira-retirement.jpg) | The reviewer referenced successful run #5 and recorded the synthetic retirement as **Retired**. |

[Watch the Bitbucket segment in the demo](https://www.youtube.com/watch?v=wlvyXatEKWU&t=117s)

## Reproduce in your sandbox

Use the [Bitbucket setup](../README.md#set-up-connected-evidence-and-preflight), [pipeline definition](../bitbucket-pipelines.yml), and [preflight script](../scripts/preflight.mjs). As the reviewer, click **Get Bitbucket setup values** in Jira to get the preflight URL and numeric issue ID for your installation. The approval-change test in the [Judge Guide](../Judge%20Guide.md) also works directly in Jira without setting up a pipeline.
