-- V14__campaign_brief_traffic_audience_lov.sql
-- Adds Owner-aligned TrafficType and AudienceType LOV columns (plus *_other text)
-- to campaign_briefs so traffic and audience are stored, validated, and queried separately.
-- Nullable because DRAFT briefs allow partial completion.
-- Portable across PostgreSQL and H2 (MODE=PostgreSQL).

ALTER TABLE campaign_briefs ADD COLUMN traffic_type        VARCHAR(60);
ALTER TABLE campaign_briefs ADD COLUMN traffic_type_other  VARCHAR(120);
ALTER TABLE campaign_briefs ADD COLUMN audience_type       VARCHAR(60);
ALTER TABLE campaign_briefs ADD COLUMN audience_type_other VARCHAR(120);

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

CREATE INDEX idx_campaign_briefs_traffic_audience ON campaign_briefs (traffic_type, audience_type);
