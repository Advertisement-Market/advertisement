package com.theadbasket.backend.migration;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.postgresql.ds.PGSimpleDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Verifies V13__campaign_brief_lifecycle.sql against real PostgreSQL 16 (matching prod).
 * Covers legacy row backfill (normal, null budget, unknown unit, over-cap crore),
 * DROP NOT NULL for DRAFT briefs, and NULLS LAST ordering on budget_max_amount.
 * Gracefully skipped if Docker is unavailable locally; runs in CI on ubuntu-latest.
 */
@Testcontainers(disabledWithoutDocker = true)
class V13MigrationPostgresTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("testdb")
            .withUsername("sa")
            .withPassword("sa");

    @Test
    @DisplayName("V13 migration against PostgreSQL 16: backfills budgets safely, relaxes NOT NULL, and orders NULLS LAST")
    void testV13MigrationOnRealPostgreSql() throws Exception {
        PGSimpleDataSource ds = new PGSimpleDataSource();
        ds.setUrl(POSTGRES.getJdbcUrl());
        ds.setUser(POSTGRES.getUsername());
        ds.setPassword(POSTGRES.getPassword());

        Flyway.configure()
                .dataSource(ds)
                .locations("classpath:db/migration")
                .target("12")
                .load()
                .migrate();

        try (Connection conn = ds.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("""
                    INSERT INTO users (id, first_name, last_name, email, password, phone, role, auth_provider, is_enabled, is_email_verified, created_ts, updated_ts)
                    VALUES (1, 'Test', 'User', 'pg-mig@example.com', 'hash', '9999999999', 'ADVERTISER', 'LOCAL', TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """);
            // Normal row
            stmt.execute("""
                    INSERT INTO campaign_briefs (id, user_id, title, description, target_audience, target_location, start_date, end_date, duration, budget_min_value, budget_min_unit, budget_max_value, budget_max_unit, flexible_budget, created_ts)
                    VALUES (1, 1, 'Normal', 'Desc', 'Aud', 'Mumbai', DATE '2026-10-01', DATE '2026-10-31', '1 month', 50, 'thousand', 2, 'lakh', TRUE, TIMESTAMP '2026-09-01 10:00:00')
                    """);
            // Null budget row
            stmt.execute("""
                    INSERT INTO campaign_briefs (id, user_id, title, description, target_audience, target_location, start_date, end_date, duration, budget_min_value, budget_min_unit, budget_max_value, budget_max_unit, flexible_budget, created_ts)
                    VALUES (2, 1, 'NullBudget', 'Desc', 'Aud', 'Delhi', DATE '2026-10-01', DATE '2026-10-31', '1 month', NULL, NULL, NULL, NULL, FALSE, TIMESTAMP '2026-09-02 10:00:00')
                    """);
            // Unknown unit & over-cap crore row
            stmt.execute("""
                    INSERT INTO campaign_briefs (id, user_id, title, description, target_audience, target_location, start_date, end_date, duration, budget_min_value, budget_min_unit, budget_max_value, budget_max_unit, flexible_budget, created_ts)
                    VALUES (3, 1, 'OverflowEdge', 'Desc', 'Aud', 'Pune', DATE '2026-10-01', DATE '2026-10-31', '1 month', 10, 'million', 999999, 'crore', FALSE, TIMESTAMP '2026-09-03 10:00:00')
                    """);
        }

        Flyway.configure()
                .dataSource(ds)
                .locations("classpath:db/migration")
                .load()
                .migrate();

        try (Connection conn = ds.getConnection();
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
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT budget_min_amount, budget_max_amount FROM campaign_briefs WHERE id = 3")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getBigDecimal("budget_min_amount")).isNull();
                assertThat(rs.getBigDecimal("budget_max_amount")).isNull();
            }
            // Verify DROP NOT NULL allows title-only draft insert on real Postgres
            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO campaign_briefs (id, user_id, title, status, flexible_budget, version, created_ts, updated_ts) VALUES (4, 1, 'DraftOnly', 'DRAFT', FALSE, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")) {
                assertThat(ps.executeUpdate()).isEqualTo(1);
            }
            // Verify NULLS LAST ordering on DESC sort on real Postgres
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT title FROM campaign_briefs ORDER BY budget_max_amount DESC NULLS LAST, id DESC")) {
                assertThat(rs.next()).isTrue();
                assertThat(rs.getString("title")).isEqualTo("Normal");
            }
        }
    }
}
