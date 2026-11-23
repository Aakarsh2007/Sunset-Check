MATCH (page:ConfluencePage)-[:content_entity_links_entity]->(item:JiraWorkItem {ari: $issueAri})
RETURN page
