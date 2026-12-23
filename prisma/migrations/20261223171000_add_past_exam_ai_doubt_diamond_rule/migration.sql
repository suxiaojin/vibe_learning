INSERT INTO "diamond_rule_configs" ("key", "direction", "amount", "enabled", "version", "updatedAt")
VALUES ('past_exam_ai_doubt', 'consume', 5, true, 1, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
