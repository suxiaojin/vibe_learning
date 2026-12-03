-- Keep region IDs and their existing relationships while updating the display names.
UPDATE "regions"
SET "name" = CASE "province"
    WHEN '江苏' THEN '江苏专转本-三年制'
    WHEN '河南' THEN '河南专升本-三年制'
  END,
  "studySystem" = CASE "province"
    WHEN '江苏' THEN '专转本-三年制'
    WHEN '河南' THEN '专升本-三年制'
  END,
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "province" IN ('江苏', '河南') AND "studySystem" = '三年制';

-- A rule without a province previously covered all three-year regions.
-- Retain it and add the two renamed values in the same relative order.
UPDATE "system_settings" AS settings
SET "buddyFollowRecommendations" = (
  SELECT COALESCE(jsonb_agg(expanded.rule ORDER BY entries.ordinality, expanded.position), '[]'::jsonb)
  FROM jsonb_array_elements(settings."buddyFollowRecommendations") WITH ORDINALITY AS entries(rule, ordinality)
  CROSS JOIN LATERAL (
    SELECT entries.rule AS rule, 0 AS position
    WHERE entries.rule->>'studySystem' IS DISTINCT FROM '三年制'
       OR COALESCE(entries.rule->>'province', '') NOT IN ('江苏', '河南')
    UNION ALL
    SELECT jsonb_set(entries.rule, '{studySystem}', '"专转本-三年制"'::jsonb), 1
    WHERE entries.rule->>'studySystem' = '三年制'
      AND COALESCE(entries.rule->>'province', '') IN ('', '江苏')
    UNION ALL
    SELECT jsonb_set(entries.rule, '{studySystem}', '"专升本-三年制"'::jsonb), 2
    WHERE entries.rule->>'studySystem' = '三年制'
      AND COALESCE(entries.rule->>'province', '') IN ('', '河南')
  ) AS expanded
)
WHERE jsonb_typeof("buddyFollowRecommendations") = 'array';
