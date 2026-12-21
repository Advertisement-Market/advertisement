package com.theadbasket.backend.billboard;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.theadbasket.backend.availability.AvailabilityBlockType;
import com.theadbasket.backend.availability.BillboardAvailabilityBlock;
import com.theadbasket.backend.availability.BillboardAvailabilityBlockRepository;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.address.AddressRepository;
import com.theadbasket.backend.config.DateTimeConfig;
import com.theadbasket.backend.lov.AudienceType;
import com.theadbasket.backend.lov.BillboardType;
import com.theadbasket.backend.lov.BookingDurationUnit;
import com.theadbasket.backend.lov.FacingDirection;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardMedia;
import com.theadbasket.backend.owner.BillboardMediaRepository;
import com.theadbasket.backend.owner.BillboardStatus;
import com.theadbasket.backend.owner.MediaCategory;
import com.theadbasket.backend.security.JwtService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

/**
 * End-to-end coverage of the public HomePage showcase and its admin curation (issue #96):
 * real Flyway schema (V14), security rules, JPQL queries and JSON redaction.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BillboardShowcaseIntegrationTest {

    private static final String STREET = "221B Hidden Street";
    private static final String PINCODE = "400050";
    private static final String OWNER_EMAIL = "showcase.owner@example.com";
    private static final String OWNER_PHONE = "9876500011";

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private BillboardListingRepository listingRepository;
    @Autowired private BillboardMediaRepository mediaRepository;
    @Autowired private AddressRepository addressRepository;
    @Autowired private BillboardAvailabilityBlockRepository availabilityRepository;
    @Autowired private JwtService jwtService;

    private String ownerToken;
    private String adminToken;

    private BillboardListing olderActive;
    private BillboardListing featuredActive;
    private BillboardListing bookedActive;
    private BillboardListing draft;

    @BeforeEach
    void setUp() {
        cleanUp();
        User owner = userRepository.save(
                new User("Kiran", "Shah", OWNER_EMAIL, "pass", OWNER_PHONE, Role.OWNER));
        User admin = userRepository.save(
                new User("Asha", "Admin", "showcase.admin@example.com", "pass", "9876500012", Role.ADMIN));
        ownerToken = jwtService.generateAccessToken(owner);
        adminToken = jwtService.generateAccessToken(admin);

        // Saved oldest → newest, so ids increase with createdAt.
        olderActive = save(owner, "Older Active Unipole", BillboardStatus.ACTIVE, false);
        featuredActive = save(owner, "Featured BKC LED", BillboardStatus.ACTIVE, true);
        bookedActive = save(owner, "Booked Highway Gantry", BillboardStatus.ACTIVE, false);
        draft = save(owner, "Unpublished Draft", BillboardStatus.DRAFT, false);

        // Featured listing: a private ownership deed flagged as cover must NOT become the cover;
        // the daylight photo must.
        mediaRepository.save(new BillboardMedia(featuredActive, MediaCategory.OWNERSHIP_DOC,
                "billboards/" + featuredActive.getId() + "/deed.pdf", "upload-deed", "deed.pdf",
                "application/pdf", 2048L, true, 0));
        mediaRepository.save(new BillboardMedia(featuredActive, MediaCategory.DAY_PHOTO,
                "billboards/" + featuredActive.getId() + "/day.jpg", "upload-day", "day.jpg",
                "image/jpeg", 1024L, false, 1));

        LocalDate today = LocalDate.now(DateTimeConfig.IST_ZONE);
        // Booked today → availableToday=false.
        availabilityRepository.save(new BillboardAvailabilityBlock(bookedActive.getId(),
                today.minusDays(1), today.plusDays(5), AvailabilityBlockType.CONFIRMED_BOOKING, null));
        // An EXPIRED hold covering today must not make the listing unavailable.
        BillboardAvailabilityBlock expiredHold = new BillboardAvailabilityBlock(olderActive.getId(),
                today, today.plusDays(2), AvailabilityBlockType.BOOKING_HOLD, null);
        expiredHold.setExpiryTs(Instant.now().minus(1, ChronoUnit.HOURS));
        availabilityRepository.save(expiredHold);
    }

    @AfterEach
    void tearDown() {
        cleanUp();
    }

    private void cleanUp() {
        availabilityRepository.deleteAll();
        mediaRepository.deleteAll();
        listingRepository.deleteAll();
        addressRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Nested
    @DisplayName("GET /api/billboards/featured (public)")
    class PublicShowcase {

        @Test
        @DisplayName("is public, cacheable, ACTIVE-only and ordered featured-first then newest")
        void publicOrderedActiveOnly() throws Exception {
            mockMvc.perform(get("/api/billboards/featured"))
                    .andExpect(status().isOk())
                    .andExpect(header().string(HttpHeaders.CACHE_CONTROL,
                            "public, max-age=30, stale-while-revalidate=60"))
                    .andExpect(jsonPath("$", hasSize(3)))
                    .andExpect(jsonPath("$[0].id").value(featuredActive.getId()))
                    .andExpect(jsonPath("$[0].featured").value(true))
                    .andExpect(jsonPath("$[1].id").value(bookedActive.getId()))
                    .andExpect(jsonPath("$[2].id").value(olderActive.getId()));
        }

        @Test
        @DisplayName("reports today's availability from confirmed bookings, ignoring expired holds")
        void availableToday() throws Exception {
            mockMvc.perform(get("/api/billboards/featured"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[1].availableToday").value(false))
                    .andExpect(jsonPath("$[2].availableToday").value(true));
        }

        @Test
        @DisplayName("uses the public daylight photo as cover, never the private legal document")
        void coverIsPublicPhoto() throws Exception {
            mockMvc.perform(get("/api/billboards/featured"))
                    .andExpect(jsonPath("$[0].coverPhotoUrl")
                            .value("/api/media/billboards/" + featuredActive.getId() + "/day.jpg"))
                    .andExpect(jsonPath("$[2].coverPhotoUrl").value(nullValue()));
        }

        @Test
        @DisplayName("never exposes owner PII, street address, moderation fields or private media")
        void redactsPrivateData() throws Exception {
            String body = mockMvc.perform(get("/api/billboards/featured"))
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();

            assertThat(body)
                    .doesNotContain(STREET, PINCODE, OWNER_EMAIL, OWNER_PHONE, "deed.pdf", "/raw")
                    .doesNotContain("\"addressLine1\"", "\"addressLine2\"", "\"pincode\"",
                            "\"rejectionReason\"", "\"suspensionReason\"", "\"media\"",
                            "\"user\"", "\"userId\"", "\"status\"");
            assertThat(body).contains("\"city\":\"Mumbai\"", "\"landmark\":\"Near Station\"");
        }

        @Test
        @DisplayName("honours limit, and rejects a non-numeric limit with 400")
        void limitParam() throws Exception {
            mockMvc.perform(get("/api/billboards/featured").param("limit", "1"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(1)))
                    .andExpect(jsonPath("$[0].id").value(featuredActive.getId()));

            mockMvc.perform(get("/api/billboards/featured").param("limit", "abc"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"));
        }

        @Test
        @DisplayName("returns an empty list (not mock data) when nothing is ACTIVE")
        void emptyWhenNoActive() throws Exception {
            availabilityRepository.deleteAll();
            mediaRepository.deleteAll();
            listingRepository.deleteAll();

            mockMvc.perform(get("/api/billboards/featured"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(0)));
        }
    }

    @Nested
    @DisplayName("PATCH /api/admin/listings/{id}/featured")
    class AdminCuration {

        @Test
        @DisplayName("admin can feature an ACTIVE listing; it then leads the showcase")
        void adminFeaturesActive() throws Exception {
            mockMvc.perform(featured(olderActive.getId(), "{\"featured\":true}", adminToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.featured").value(true));

            assertThat(listingRepository.findById(olderActive.getId()).orElseThrow().isFeatured()).isTrue();
            // Two featured listings now lead, newest first; the unfeatured one comes last.
            mockMvc.perform(get("/api/billboards/featured"))
                    .andExpect(jsonPath("$[0].id").value(featuredActive.getId()))
                    .andExpect(jsonPath("$[1].id").value(olderActive.getId()))
                    .andExpect(jsonPath("$[2].id").value(bookedActive.getId()));
        }

        @Test
        @DisplayName("admin can unfeature a listing")
        void adminUnfeatures() throws Exception {
            mockMvc.perform(featured(featuredActive.getId(), "{\"featured\":false}", adminToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.featured").value(false));

            assertThat(listingRepository.findById(featuredActive.getId()).orElseThrow().isFeatured()).isFalse();
        }

        @Test
        @DisplayName("featuring a non-ACTIVE listing is rejected with INVALID_STATUS_TRANSITION")
        void cannotFeatureDraft() throws Exception {
            mockMvc.perform(featured(draft.getId(), "{\"featured\":true}", adminToken))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("INVALID_STATUS_TRANSITION"));

            assertThat(listingRepository.findById(draft.getId()).orElseThrow().isFeatured()).isFalse();
        }

        @Test
        @DisplayName("a missing featured field is a validation error, not an implicit unfeature")
        void featuredRequired() throws Exception {
            mockMvc.perform(featured(featuredActive.getId(), "{}", adminToken))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"));

            assertThat(listingRepository.findById(featuredActive.getId()).orElseThrow().isFeatured()).isTrue();
        }

        @Test
        @DisplayName("unknown listing → 404 BILLBOARD_NOT_FOUND")
        void unknownListing() throws Exception {
            mockMvc.perform(featured(999_999L, "{\"featured\":true}", adminToken))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.errorCode").value("BILLBOARD_NOT_FOUND"));
        }

        @Test
        @DisplayName("requires ADMIN: anonymous → 401, owner → 403")
        void adminOnly() throws Exception {
            mockMvc.perform(patch("/api/admin/listings/{id}/featured", olderActive.getId())
                            .contentType(MediaType.APPLICATION_JSON).content("{\"featured\":true}"))
                    .andExpect(status().isUnauthorized());

            mockMvc.perform(featured(olderActive.getId(), "{\"featured\":true}", ownerToken))
                    .andExpect(status().isForbidden());

            assertThat(listingRepository.findById(olderActive.getId()).orElseThrow().isFeatured()).isFalse();
        }

        @Test
        @DisplayName("suspending a featured listing clears the flag and removes it from the showcase")
        void suspendClearsFeatured() throws Exception {
            mockMvc.perform(post("/api/admin/listings/{id}/suspend", featuredActive.getId())
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"reason\":\"Permit under review\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.featured").value(false));

            assertThat(listingRepository.findById(featuredActive.getId()).orElseThrow().isFeatured()).isFalse();
            mockMvc.perform(get("/api/billboards/featured"))
                    .andExpect(jsonPath("$", hasSize(2)))
                    .andExpect(jsonPath("$[0].id").value(bookedActive.getId()));
        }

        private org.springframework.test.web.servlet.RequestBuilder featured(Long id, String json, String token) {
            return patch("/api/admin/listings/{id}/featured", id)
                    .header("Authorization", "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json);
        }
    }

    private BillboardListing save(User owner, String name, BillboardStatus status, boolean featured) {
        BillboardListing l = new BillboardListing();
        l.setUser(owner);
        l.setName(name);
        l.setAddress(Address.of(STREET, "Floor 2", "Near Station", "Mumbai", "Maharashtra", PINCODE));
        l.setType(BillboardType.LED_DIGITAL);
        l.setWidthFt(new BigDecimal("40.00"));
        l.setHeightFt(new BigDecimal("20.00"));
        l.setFacing(FacingDirection.NORTH);
        l.setTrafficType(TrafficType.COMMERCIAL_ZONE);
        l.setAudienceType(AudienceType.COMMUTERS);
        l.setStartPrice(new BigDecimal("150000.00"));
        l.setMinBookingValue(1);
        l.setMinBookingUnit(BookingDurationUnit.MONTHS);
        l.setMinBookingDays(30);
        l.setStatus(status);
        l.setFeatured(featured);
        return listingRepository.save(l);
    }
}
