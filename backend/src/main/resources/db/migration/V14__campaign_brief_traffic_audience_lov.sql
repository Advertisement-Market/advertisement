-- V14__campaign_brief_traffic_audience_lov.sql
-- Adds Owner-aligned TrafficType and AudienceType LOV columns (plus *_other text)
-- and authoritative numeric duration_days (inclusive: end_date - start_date + 1)
-- to campaign_briefs so traffic, audience, and duration are stored and queried separately.
-- Nullable because DRAFT briefs allow partial completion.
-- Portable across PostgreSQL and H2 (MODE=PostgreSQL).

ALTER TABLE campaign_briefs ADD COLUMN traffic_type        VARCHAR(60);
ALTER TABLE campaign_briefs ADD COLUMN traffic_type_other  VARCHAR(120);
ALTER TABLE campaign_briefs ADD COLUMN audience_type       VARCHAR(60);
ALTER TABLE campaign_briefs ADD COLUMN audience_type_other VARCHAR(120);
ALTER TABLE campaign_briefs ADD COLUMN duration_days       INTEGER;
ALTER TABLE campaign_briefs ADD COLUMN coverage_scope      VARCHAR(20);
ALTER TABLE campaign_briefs ADD COLUMN target_area_note    VARCHAR(300);

CREATE TABLE campaign_brief_target_states (
    brief_id   BIGINT       NOT NULL,
    state_name VARCHAR(100) NOT NULL,
    CONSTRAINT fk_campaign_brief_states FOREIGN KEY (brief_id) REFERENCES campaign_briefs (id) ON DELETE CASCADE
);

CREATE TABLE campaign_brief_target_cities (
    brief_id  BIGINT       NOT NULL,
    city_name VARCHAR(100) NOT NULL,
    CONSTRAINT fk_campaign_brief_cities FOREIGN KEY (brief_id) REFERENCES campaign_briefs (id) ON DELETE CASCADE
);

CREATE INDEX idx_campaign_brief_states_brief ON campaign_brief_target_states (brief_id);
CREATE INDEX idx_campaign_brief_cities_brief ON campaign_brief_target_cities (brief_id);
CREATE INDEX idx_campaign_briefs_coverage_scope ON campaign_briefs (coverage_scope);

ALTER TABLE campaign_briefs
    ADD CONSTRAINT chk_campaign_duration_days_positive
    CHECK (duration_days IS NULL OR duration_days > 0);

-- Backfill audience_type from legacy free-text target_audience where present.
-- Known preset labels map to canonical AudienceType codes; everything else maps to OTHER.
UPDATE campaign_briefs
SET audience_type = CASE TRIM(LOWER(target_audience))
        WHEN 'it crowd / tech professionals' THEN 'IT_TECH_PROFESSIONALS'
        WHEN 'it_tech_professionals'         THEN 'IT_TECH_PROFESSIONALS'
        WHEN 'commuters'                     THEN 'COMMUTERS'
        WHEN 'highway travelers'             THEN 'HIGHWAY_TRAVELERS'
        WHEN 'highway_travelers'             THEN 'HIGHWAY_TRAVELERS'
        WHEN 'local residents'               THEN 'LOCAL_RESIDENTS'
        WHEN 'local_residents'               THEN 'LOCAL_RESIDENTS'
        WHEN 'shoppers'                      THEN 'SHOPPERS'
        WHEN 'students'                      THEN 'STUDENTS'
        WHEN 'mixed'                         THEN 'MIXED'
        WHEN 'other'                         THEN 'OTHER'
        ELSE 'OTHER'
    END,
    audience_type_other = CASE
        WHEN TRIM(LOWER(target_audience)) IN (
            'it crowd / tech professionals', 'it_tech_professionals',
            'commuters', 'highway travelers', 'highway_travelers',
            'local residents', 'local_residents', 'shoppers',
            'students', 'mixed', 'other'
        ) THEN NULL
        ELSE SUBSTRING(TRIM(target_audience), 1, 120)
    END
WHERE target_audience IS NOT NULL AND TRIM(target_audience) <> '';

-- Backfill duration_days for rows with valid date ranges.
UPDATE campaign_briefs
SET duration_days = CAST(end_date - start_date AS INTEGER) + 1
WHERE start_date IS NOT NULL
  AND end_date IS NOT NULL
  AND end_date >= start_date;

CREATE INDEX idx_campaign_briefs_traffic_audience ON campaign_briefs (traffic_type, audience_type);
