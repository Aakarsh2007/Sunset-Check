# Sunset Check privacy notice

Effective December 4, 2026. Sunset Check is maintained by Aakarsh Saxena. Contact the maintainer through [Aakarsh2007 on GitHub](https://github.com/Aakarsh2007) for support or privacy requests. See the [published notice](https://gist.github.com/Aakarsh2007/fb1f6c3ccd85950a7235c65b7164febe).

Sunset Check uses Atlassian Forge to help teams review API retirements. It stores records for each Jira issue in Forge storage associated with the installation. These records include endpoint details, aggregated usage supplied by the customer, opaque consumer IDs, migration issue and Confluence page identifiers, decision history, and execution references. Atlassian account IDs identify the people who register, review, confirm, or close a retirement. The decision history keeps up to 50 recorded actions per retirement. Use opaque identifiers and aggregated counts. Keep raw request logs, credentials, and customer contact information out of usage exports and references.

The app reads linked evidence from Jira, Confluence, and Teamwork Graph when those services are configured. Jira and Rovo lookups use the requesting user’s Atlassian permissions. If the user asks the optional Rovo agent to explain a decision, the agent receives the decision and accessible linked evidence to answer the request.

The optional Bitbucket preflight stores a digest of the binding secret in Forge. The bound pipeline sends the secret in an authenticated request and receives the current approval status and revision. The app does not return raw usage records or account IDs to the pipeline.

Retirement records are kept to support review and audit. Forge manages storage and post-uninstall retention under its hosted storage lifecycle. Contact the maintainer with the Atlassian site and Jira issue key to request help with access or deletion. Do not send a pipeline secret or API token with a support request.
