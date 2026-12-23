-- Migration: V16__billboard_showcase_featured.sql
-- Description: Editorial "featured" flag for the public HomePage billboard showcase (issue #96),
--              plus indexes for the public showcase query. Portable across PostgreSQL and H2
--              (PostgreSQL mode).
--
-- A listing may only be featured while it is ACTIVE; the application clears the flag whenever a
-- listing leaves ACTIVE (BillboardListing#setStatus), so the default of FALSE is always safe.

ALTER TABLE billboard_listings
    ADD COLUMN is_featured BOOLEAN NOT NULL DEFAULT FALSE;

-- GET /api/billboards/featured: WHERE status = 'ACTIVE' ORDER BY is_featured DESC, created_ts DESC.
CREATE INDEX IF NOT EXISTS idx_billboard_listings_status_featured
    ON billboard_listings (status, is_featured, created_ts DESC);

-- Newest ACTIVE listings (featured-slot fallback, and the upcoming HomePage activity ticker).
CREATE INDEX IF NOT EXISTS idx_billboard_listings_status_created
    ON billboard_listings (status, created_ts DESC);
