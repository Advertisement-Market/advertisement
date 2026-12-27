package com.theadbasket.backend.owner;

import java.math.BigDecimal;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.address.AddressRepository;
import com.theadbasket.backend.lov.AudienceType;
import com.theadbasket.backend.lov.BillboardType;
import com.theadbasket.backend.lov.BookingDurationUnit;
import com.theadbasket.backend.lov.FacingDirection;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.security.JwtService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

/**
 * Invalid listing status transitions return {@code 400 INVALID_STATUS_TRANSITION} with a readable
 * message built from {@code error.listing.invalidTransition}
 * ("Cannot transition listing from {0} to {1}."). Previously each guard passed a whole sentence as
 * the first argument, producing text such as
 * "Cannot transition listing from Only ACTIVE listings can be featured. ... to {1}.".
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ListingStatusTransitionMessageIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private BillboardListingRepository listingRepository;
    @Autowired private AddressRepository addressRepository;
    @Autowired private JwtService jwtService;

    private String ownerToken;
    private String adminToken;
    private BillboardListing active;
    private BillboardListing draft;
    private BillboardListing suspended;

    @BeforeEach
    void setUp() {
        cleanUp();
        User owner = userRepository.save(
                new User("Tara", "Owner", "transition.owner@example.com", "pass", "9876500201", Role.OWNER));
        User admin = userRepository.save(
                new User("Arun", "Admin", "transition.admin@example.com", "pass", "9876500202", Role.ADMIN));
        ownerToken = jwtService.generateAccessToken(owner);
        adminToken = jwtService.generateAccessToken(admin);
        active = save(owner, "Transition Active Unipole", BillboardStatus.ACTIVE);
        draft = save(owner, "Transition Draft Hoarding", BillboardStatus.DRAFT);
        suspended = save(owner, "Transition Suspended Gantry", BillboardStatus.SUSPENDED);
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    @Test
    @DisplayName("owner submitting a SUSPENDED listing (ACTIVE / PENDING_APPROVAL resubmits are idempotent)")
    void submitSuspended() throws Exception {
        expectTransitionError(post("/api/owner/listings/" + suspended.getId() + "/submit"), ownerToken,
                "Cannot transition listing from SUSPENDED to PENDING_APPROVAL.");
    }

    @Test
    @DisplayName("admin approving a DRAFT listing")
    void approveDraft() throws Exception {
        expectTransitionError(post("/api/admin/listings/" + draft.getId() + "/approve"), adminToken,
                "Cannot transition listing from DRAFT to ACTIVE.");
    }

    @Test
    @DisplayName("admin rejecting an ACTIVE listing")
    void rejectActive() throws Exception {
        expectTransitionError(withBody(post("/api/admin/listings/" + active.getId() + "/reject"),
                        "{\"reason\":\"Blurry photos\"}"), adminToken,
                "Cannot transition listing from ACTIVE to REJECTED.");
    }

    @Test
    @DisplayName("admin suspending a DRAFT listing")
    void suspendDraft() throws Exception {
        expectTransitionError(withBody(post("/api/admin/listings/" + draft.getId() + "/suspend"),
                        "{\"reason\":\"Policy check\"}"), adminToken,
                "Cannot transition listing from DRAFT to SUSPENDED.");
    }

    @Test
    @DisplayName("admin unsuspending an ACTIVE listing")
    void unsuspendActive() throws Exception {
        expectTransitionError(post("/api/admin/listings/" + active.getId() + "/unsuspend"), adminToken,
                "Cannot transition listing from ACTIVE to DRAFT.");
    }

    @Test
    @DisplayName("admin featuring a DRAFT listing")
    void featureDraft() throws Exception {
        expectTransitionError(withBody(patch("/api/admin/listings/" + draft.getId() + "/featured"),
                        "{\"featured\":true}"), adminToken,
                "Cannot transition listing from DRAFT to FEATURED.");
    }

    private void expectTransitionError(MockHttpServletRequestBuilder request, String token, String message)
            throws Exception {
        mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATUS_TRANSITION"))
                .andExpect(jsonPath("$.message").value(message));
    }

    private static MockHttpServletRequestBuilder withBody(MockHttpServletRequestBuilder request, String json) {
        return request.contentType(MediaType.APPLICATION_JSON).content(json);
    }

    private void cleanUp() {
        listingRepository.deleteAll();
        addressRepository.deleteAll();
        userRepository.findByEmailIgnoreCase("transition.owner@example.com").ifPresent(userRepository::delete);
        userRepository.findByEmailIgnoreCase("transition.admin@example.com").ifPresent(userRepository::delete);
    }

    private BillboardListing save(User owner, String name, BillboardStatus status) {
        BillboardListing l = new BillboardListing();
        l.setUser(owner);
        l.setName(name);
        l.setAddress(Address.of("12 Test Road", null, "Near Station", "Pune", "Maharashtra", "411001"));
        l.setType(BillboardType.UNIPOLE);
        l.setWidthFt(new BigDecimal("40.00"));
        l.setHeightFt(new BigDecimal("20.00"));
        l.setFacing(FacingDirection.NORTH);
        l.setTrafficType(TrafficType.HIGHWAY);
        l.setAudienceType(AudienceType.HIGHWAY_TRAVELERS);
        l.setStartPrice(new BigDecimal("3200.00"));
        l.setMinBookingValue(1);
        l.setMinBookingUnit(BookingDurationUnit.MONTHS);
        l.setMinBookingDays(30);
        l.setStatus(status);
        return listingRepository.save(l);
    }
}
