package com.theadbasket.backend.common.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.theadbasket.backend.auth.AuthCookieService;
import java.sql.SQLException;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.transaction.TransactionSystemException;

/**
 * Verifies {@link GlobalExceptionHandler#handleDataIntegrity} unwraps both
 * {@link DataIntegrityViolationException} and commit-time {@link TransactionSystemException}
 * across Hibernate {@link ConstraintViolationException} and PostgreSQL driver {@link SQLException}
 * message formats.
 */
class GlobalExceptionHandlerConstraintTest {

    private GlobalExceptionHandler handler;
    private MockHttpServletRequest request;

    @BeforeEach
    void setUp() {
        ResourceBundleMessageSource messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        handler = new GlobalExceptionHandler(messages, mock(AuthCookieService.class));
        request = new MockHttpServletRequest("POST", "/api/onboarding/owner");
    }

    @Test
    void postgresDriverEmailViolationWrappedInTransactionSystemException_mapsTo409EmailAlreadyExists() {
        SQLException psql = new SQLException(
                "ERROR: duplicate key value violates unique constraint \"uq_users_email\"\n  Detail: Key (email)=(a@b.com) already exists.",
                "23505");
        TransactionSystemException wrapped = new TransactionSystemException("Could not commit JPA transaction", psql);

        ResponseEntity<ApiError> response = handler.handleDataIntegrity(wrapped, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().errorCode()).isEqualTo("EMAIL_ALREADY_EXISTS");
    }

    @Test
    void hibernateOwnerProfileConstraintViolation_mapsTo409AlreadyRegistered() {
        SQLException psql = new SQLException(
                "ERROR: duplicate key value violates unique constraint \"uq_owner_profiles_user\"",
                "23505");
        ConstraintViolationException cve = new ConstraintViolationException(
                "could not execute statement", psql, "uq_owner_profiles_user");
        DataIntegrityViolationException dive = new DataIntegrityViolationException("constraint", cve);

        ResponseEntity<ApiError> response = handler.handleDataIntegrity(dive, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().errorCode()).isEqualTo("ALREADY_REGISTERED");
    }

    @Test
    void postgresAdvertiserGstViolation_mapsTo409GstAlreadyExists() {
        SQLException psql = new SQLException(
                "ERROR: duplicate key value violates unique constraint \"uq_advertiser_profiles_gst\"\n  Detail: Key (gst_number)=(27AABCN1234F1Z5) already exists.",
                "23505");
        DataIntegrityViolationException dive = new DataIntegrityViolationException("constraint", psql);

        ResponseEntity<ApiError> response = handler.handleDataIntegrity(dive, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().errorCode()).isEqualTo("GST_ALREADY_EXISTS");
    }

    @Test
    void mysqlAdvertiserGstViolation_mapsTo409GstAlreadyExists() {
        SQLException mysql = new SQLException(
                "Duplicate entry '27AABCN1234F1Z5' for key 'advertiser_profiles.uq_advertiser_profiles_gst'",
                "23000", 1062);
        DataIntegrityViolationException dive = new DataIntegrityViolationException("constraint", mysql);

        ResponseEntity<ApiError> response = handler.handleDataIntegrity(dive, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().errorCode()).isEqualTo("GST_ALREADY_EXISTS");
    }

    @Test
    void h2AdvertiserGstViolation_mapsTo409GstAlreadyExists() {
        SQLException h2 = new SQLException(
                "Unique index or primary key violation: \"PUBLIC.UQ_ADVERTISER_PROFILES_GST_INDEX_8 ON PUBLIC.ADVERTISER_PROFILES(GST_NUMBER NULLS FIRST) VALUES ( /* 1 */ '27AABCN1234F1Z5' )\"",
                "23505");
        ConstraintViolationException cve = new ConstraintViolationException(
                "could not execute statement", h2, "uq_advertiser_profiles_gst");
        DataIntegrityViolationException dive = new DataIntegrityViolationException("constraint", cve);

        ResponseEntity<ApiError> response = handler.handleDataIntegrity(dive, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().errorCode()).isEqualTo("GST_ALREADY_EXISTS");
    }
}
