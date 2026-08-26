-- Evidence duplication diagnostic query
-- Run before and after the fix to confirm ×2 pattern and its resolution.
-- Usage: psql $DATABASE_URL -f scripts/verify-evidence-dedup.sql
-- Or substitute the session ID manually.

-- 1) Count evidence rows per provider for the most recent session
SELECT
  e.provider_name,
  e.source_name,
  COUNT(*) AS row_count
FROM evidence e
WHERE e.investigation_id = (
  SELECT id FROM research_sessions ORDER BY created_at DESC LIMIT 1
)
GROUP BY e.provider_name, e.source_name
ORDER BY e.provider_name, row_count DESC;

-- 2) Count distinct fact values per provider — these are the "real" findings
SELECT
  e.provider_name,
  kf.category,
  kf.label,
  kf.value,
  COUNT(*) AS duplicate_count
FROM evidence e
JOIN fact_evidence fe ON fe.evidence_id = e.id
JOIN knowledge_facts kf ON kf.id = fe.fact_id
WHERE e.investigation_id = (
  SELECT id FROM research_sessions ORDER BY created_at DESC LIMIT 1
)
GROUP BY e.provider_name, kf.category, kf.label, kf.value
HAVING COUNT(*) > 1
ORDER BY duplicate_count DESC;

-- 3) Total evidence vs distinct findings — should be 1:1 after fix
SELECT
  (SELECT COUNT(*) FROM evidence WHERE investigation_id = (
    SELECT id FROM research_sessions ORDER BY created_at DESC LIMIT 1
  )) AS total_evidence_rows,
  (SELECT COUNT(*) FROM knowledge_facts WHERE subject_id = (
    SELECT id FROM research_sessions ORDER BY created_at DESC LIMIT 1
  )) AS total_knowledge_facts;
