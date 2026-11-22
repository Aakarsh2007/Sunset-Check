MATCH (retirement:JiraWorkItem {ari: $issueAri})-[:jira_work_item_links_jira_work_item|content_entity_links_entity]-(evidence)
WHERE evidence:JiraWorkItem OR evidence:ConfluencePage
RETURN DISTINCT evidence
