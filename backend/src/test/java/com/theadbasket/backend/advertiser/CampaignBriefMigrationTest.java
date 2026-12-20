package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

/**
 * Verifies V13__campaign_brief_lifecycle.sql migrates legacy rows from V12 cleanly:
 * backfills normalized INR amounts without overflowing NUMERIC(14,2), maps unknown units
 * to NULL, sets default status/version/updated_ts, and relaxes NOT NULL for DRAFT briefs.
 */
class CampaignBriefMigrationTest {

    @Test
    void migratesFromV12ToV13WithLegacyEdgeCasesAndAllowsDraftInsert() throws Exception {
        String url = "jdbc:h2:mem:campaign_v13_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";

        Flyway.configure()
                .dataSource(url, "sa", "")
                .locations("classpath:db/migration")
                .target("12")
                .load()
                .migrate();

        try (Connection conn = DriverManager.getConnection(url, "sa", "");
             Statement stmt = conn.createStatement()) {
            stmt.execute("""
                    INSERT INTO users (id, first_name, last_name, email, password, phone, role, auth_provider, is_enabled, is_email_verified, created_ts, updated_ts)
                    VALUES (1, 'Test', 'User', 'mig@example.com', 'hash', '9999999999', 'ADVERTISER', 'LOCAL', TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """);
            // Normal row
            stmt.execute("""
                    INSERT INTO campaign_briefs (id, user_id, title, description, target_audience, target_location, start_date, end_date, duration, budget_min_value, budget_min_unit, budget_max_value, budget_max_unit, flexible_budget, created_ts)
                    VALUES (1, 1, 'Normal', 'Desc', 'Aud', 'Mumbai', DATE '2026-10-01', DATE '2026-10-31', '1 month', 50, 'thousand', 2, 'lakh', TRUE, TIMESTAMP '2026-09-01 10:00:00')
                    """);
            // Unknown unit & overflow crore row
            stmt.execute("""
                    INSERT INTO campaign_briefs (id, user_id, title, description, target_audience, target_location, start_date, end_date, duration, budget_min_value, budget_min_unit, budget_max_value, budget_max_unit, flexible_budget, created_ts)
                    VALUES (2, 1, 'Edge', 'Desc', 'Aud', 'Pune', DATE '2026-10-01', DATE '2026-10-31', '1 month', 10, 'million', 999999, 'crore', FALSE, TIMESTAMP '2026-09-02 10:00:00')
                    """);
        }

        Flyway.configure()
                .dataSource(url, "sa", "")
                .locations("classpath:db/migration")
                .load()
                .migrate();

        try (Connection conn = DriverManager.getConnection(url, "sa", "");
             Statement stmt = conn.createStatement()) {
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT status, version, budget_min_amount, budget_max_amount, created_ts, updated_ts FROM campaign_briefs WHERE id = 1")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getString("status")).isEqualTo("PENDING_REVIEW");
                assertThat(rs.getLong("version")).isZero();
                assertThat(rs.getBigDecimal("budget_min_amount")).isEqualByComparingTo(new BigDecimal("50000.00"));
                assertThat(rs.getBigDecimal("budget_max_amount")).isEqualByComparingTo(new BigDecimal("200000.00"));
                assertThat(rs.getTimestamp("updated_ts")).isEqualTo(rs.getTimestamp("created_ts"));
            }
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT budget_min_amount, budget_max_amount FROM campaign_briefs WHERE id = 2")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getBigDecimal("budget_min_amount")).isNull();
                assertThat(rs.getBigDecimal("budget_max_amount")).isNull();
            }
            // Draft insert with NULL optional fields succeeds
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO campaign_briefs (id, user_id, title, status, flexible_budget, version, created_ts, updated_ts) VALUES (3, 1, 'Draft', 'DRAFT', FALSE, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")) {
                assertThat(ps.executeUpdate()).isEqualTo(1);
            }
        }
    }
}
