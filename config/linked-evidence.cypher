MATCH (item:JiraWorkItem {ari: $issueAri})-[:jira_work_item_links_jira_work_item]->(migration:JiraWorkItem)
RETURN migration
