-- V13__campaign_brief_lifecycle.sql
-- Adds lifecycle status, audit timestamp, normalized INR budget columns, optimistic
-- locking version, and relaxes NOT NULL on fields optional in DRAFT briefs.
-- Portable across PostgreSQL and H2 (MODE=PostgreSQL).

ALTER TABLE campaign_briefs ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'PENDING_REVIEW';
ALTER TABLE campaign_briefs ADD COLUMN updated_ts TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE campaign_briefs ADD COLUMN budget_min_amount NUMERIC(14, 2);
ALTER TABLE campaign_briefs ADD COLUMN budget_max_amount NUMERIC(14, 2);
ALTER TABLE campaign_briefs ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

-- Relax NOT NULL constraints on columns that may be blank in DRAFT briefs.
-- Title remains NOT NULL because even a draft requires a title.
ALTER TABLE campaign_briefs ALTER COLUMN description DROP NOT NULL;
ALTER TABLE campaign_briefs ALTER COLUMN target_audience DROP NOT NULL;
ALTER TABLE campaign_briefs ALTER COLUMN target_location DROP NOT NULL;
ALTER TABLE campaign_briefs ALTER COLUMN start_date DROP NOT NULL;
ALTER TABLE campaign_briefs ALTER COLUMN end_date DROP NOT NULL;
ALTER TABLE campaign_briefs ALTER COLUMN duration DROP NOT NULL;

-- Backfill normalized INR amounts safely without overflowing NUMERIC(14, 2)
-- (max 12 integer digits = 999,999,999,999.99). Unknown/null units become NULL.
UPDATE campaign_briefs
SET budget_min_amount = CASE
        WHEN budget_min_value IS NULL THEN NULL
        WHEN LOWER(budget_min_unit) = 'thousand' AND budget_min_value <= 999999999.99 THEN budget_min_value * 1000
        WHEN LOWER(budget_min_unit) = 'lakh'     AND budget_min_value <= 9999999.99   THEN budget_min_value * 100000
        WHEN LOWER(budget_min_unit) = 'crore'    AND budget_min_value <= 99999.99     THEN budget_min_value * 10000000
        ELSE NULL
    END,
    budget_max_amount = CASE
        WHEN budget_max_value IS NULL THEN NULL
        WHEN LOWER(budget_max_unit) = 'thousand' AND budget_max_value <= 999999999.99 THEN budget_max_value * 1000
        WHEN LOWER(budget_max_unit) = 'lakh'     AND budget_max_value <= 9999999.99   THEN budget_max_value * 100000
        WHEN LOWER(budget_max_unit) = 'crore'    AND budget_max_value <= 99999.99     THEN budget_max_value * 10000000
        ELSE NULL
    END,
    updated_ts = created_ts;

CREATE INDEX idx_campaign_briefs_user_status ON campaign_briefs (user_id, status);
