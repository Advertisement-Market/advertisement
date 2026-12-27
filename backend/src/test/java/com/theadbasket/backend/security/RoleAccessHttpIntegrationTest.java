package com.theadbasket.backend.security;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

/**
 * Role checks over real HTTP against an embedded server.
 *
 * <p>MockMvc does not perform the servlet container's error dispatch, so it could not catch the
 * original bug: Spring Security's default access-denied handling called {@code sendError(403)},
 * the container re-dispatched to {@code /error} without authentication, and clients received
 * {@code 401 AUTHENTICATION_REQUIRED} for {@code /error} instead of {@code 403} for the real path.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class RoleAccessHttpIntegrationTest {

    private static final String ADMIN_FEATURED = "/api/admin/listings/999999/featured";

    @LocalServerPort private int port;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;

    private final HttpClient http = HttpClient.newHttpClient();
    private final List<Long> createdUserIds = new ArrayList<>();

    private String ownerToken;
    private String memberToken;
    private String adminToken;

    @BeforeEach
    void setUp() {
        ownerToken = tokenFor("role.http.owner@example.com", "9876500101", Role.OWNER);
        memberToken = tokenFor("role.http.member@example.com", "9876500102", Role.MEMBER);
        adminToken = tokenFor("role.http.admin@example.com", "9876500103", Role.ADMIN);
    }

    @AfterEach
    void tearDown() {
        userRepository.deleteAllById(createdUserIds);
        createdUserIds.clear();
    }

    @Test
    @DisplayName("signed-in owner on an admin endpoint gets 403 ACCESS_DENIED for the real path")
    void ownerOnAdminEndpointIsForbidden() throws Exception {
        HttpResponse<String> res = patchFeatured(ownerToken);

        assertThat(res.statusCode()).isEqualTo(403);
        assertThat(res.headers().firstValue("Content-Type")).hasValueSatisfying(
                ct -> assertThat(ct).startsWith("application/json"));
        assertThat(res.body())
                .contains("\"status\":403")
                .contains("\"error\":\"Forbidden\"")
                .contains("\"errorCode\":\"ACCESS_DENIED\"")
                .contains("\"message\":\"You do not have permission to access this resource.\"")
                .contains("\"path\":\"" + ADMIN_FEATURED + "\"");
    }

    @Test
    @DisplayName("role-less member on an owner endpoint gets 403, not 401")
    void memberOnOwnerEndpointIsForbidden() throws Exception {
        HttpResponse<String> res = send(HttpRequest.newBuilder(uri("/api/owner/listings"))
                .header("Authorization", "Bearer " + memberToken)
                .GET());

        assertThat(res.statusCode()).isEqualTo(403);
        assertThat(res.body()).contains("\"errorCode\":\"ACCESS_DENIED\"");
    }

    @Test
    @DisplayName("anonymous caller still gets 401 AUTHENTICATION_REQUIRED")
    void anonymousIsUnauthorized() throws Exception {
        HttpResponse<String> res = patchFeatured(null);

        assertThat(res.statusCode()).isEqualTo(401);
        assertThat(res.body())
                .contains("\"errorCode\":\"AUTHENTICATION_REQUIRED\"")
                .contains("\"path\":\"" + ADMIN_FEATURED + "\"");
    }

    @Test
    @DisplayName("admin passes the role check and reaches the endpoint (404 for an unknown listing)")
    void adminPassesRoleCheck() throws Exception {
        HttpResponse<String> res = patchFeatured(adminToken);

        assertThat(res.statusCode()).isEqualTo(404);
        assertThat(res.body()).contains("\"errorCode\":\"BILLBOARD_NOT_FOUND\"");
    }

    private String tokenFor(String email, String phone, Role role) {
        User user = userRepository.save(new User("Role", "Check", email, "pass", phone, role));
        createdUserIds.add(user.getId());
        return jwtService.generateAccessToken(user);
    }

    private HttpResponse<String> patchFeatured(String token) throws IOException, InterruptedException {
        HttpRequest.Builder req = HttpRequest.newBuilder(uri(ADMIN_FEATURED))
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString("{\"featured\":true}"));
        if (token != null) {
            req.header("Authorization", "Bearer " + token);
        }
        return send(req);
    }

    private HttpResponse<String> send(HttpRequest.Builder req) throws IOException, InterruptedException {
        return http.send(req.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
