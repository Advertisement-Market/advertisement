package com.theadbasket.backend.owner;

import java.math.BigDecimal;
import java.time.LocalDate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.availability.AvailabilityBlockType;
import com.theadbasket.backend.availability.BillboardAvailabilityBlock;
import com.theadbasket.backend.availability.BillboardAvailabilityBlockRepository;
import com.theadbasket.backend.common.address.Address;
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
 * End-to-end coverage for GET /api/owner/onboarding (issue #107): each checklist flag is derived from
 * real account state — profile GST, listings, day photos and owner-set availability blocks — and the
 * completed count reflects the actual totals. Also validates the custom media / availability queries.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class OwnerOnboardingControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private OwnerProfileRepository ownerProfileRepository;

    @Autowired
    private BillboardListingRepository billboardListingRepository;

    @Autowired
    private BillboardMediaRepository billboardMediaRepository;

    @Autowired
    private BillboardAvailabilityBlockRepository availabilityBlockRepository;

    @Autowired
    private JwtService jwtService;

    private String fullOwnerToken;
    private String partialOwnerToken;
    private String advertiserToken;

    @BeforeEach
    @SuppressWarnings("unused")
    void setUp() {
        // Owner who has completed every step.
        User fullOwner = userRepository.save(
                new User("Full", "Owner", "full.owner@example.com", "pass", "9876540001", Role.OWNER));
        OwnerProfile fullProfile = new OwnerProfile();
        fullProfile.setUser(fullOwner);
        fullProfile.setCompanyName("Apex Media Ltd");
        fullProfile.setGstNumber("27AAPFU0939F1Z5");
        fullProfile.setAddress(Address.of("Plot 10, BKC", null, null, "Mumbai", "Maharashtra", "400051"));
        ownerProfileRepository.save(fullProfile);

        BillboardListing listing = new BillboardListing();
        listing.setUser(fullOwner);
        listing.setName("BKC LED Screen");
        listing.setAddress(Address.of("Plot 59, BKC", null, null, "Mumbai", "Maharashtra", "400051"));
        listing.setType(BillboardType.DIGITAL_SCREEN);
        listing.setWidthFt(new BigDecimal("30.00"));
        listing.setHeightFt(new BigDecimal("15.00"));
        listing.setFacing(FacingDirection.NORTH);
        listing.setTrafficType(TrafficType.COMMERCIAL_ZONE);
        listing.setAudienceType(AudienceType.COMMUTERS);
        listing.setStartPrice(new BigDecimal("100000.00"));
        listing.setMinBookingValue(1);
        listing.setMinBookingUnit(BookingDurationUnit.DAYS);
        listing.setMinBookingDays(1);
        listing.setStatus(BillboardStatus.DRAFT);
        listing = billboardListingRepository.save(listing);

        billboardMediaRepository.save(new BillboardMedia(
                listing, MediaCategory.DAY_PHOTO, "key/day1.jpg", "up-1", "day1.jpg",
                "image/jpeg", 1024L, true, 0));

        LocalDate today = LocalDate.now();
        availabilityBlockRepository.save(new BillboardAvailabilityBlock(
                listing.getId(), today.plusDays(3), today.plusDays(6),
                AvailabilityBlockType.OWNER_BLOCKED, fullOwner.getId()));

        fullOwnerToken = jwtService.generateAccessToken(fullOwner);

        // Owner who has only registered: profile exists but without GST, no listings/photos/availability.
        User partialOwner = userRepository.save(
                new User("New", "Owner", "new.owner@example.com", "pass", "9876540002", Role.OWNER));
        OwnerProfile partialProfile = new OwnerProfile();
        partialProfile.setUser(partialOwner);
        partialProfile.setCompanyName("Fresh Hoardings");
        partialProfile.setAddress(Address.of("1 MG Road", null, null, "Pune", "Maharashtra", "411001"));
        ownerProfileRepository.save(partialProfile);
        partialOwnerToken = jwtService.generateAccessToken(partialOwner);

        User advertiser = userRepository.save(
                new User("Amit", "Patel", "adv.onboard@example.com", "pass", "9876540003", Role.ADVERTISER));
        advertiserToken = jwtService.generateAccessToken(advertiser);
    }

    @Test
    @DisplayName("GET /api/owner/onboarding unauthenticated returns 401")
    void unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/owner/onboarding"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/owner/onboarding with non-OWNER role returns 403")
    void nonOwner_returns403() throws Exception {
        mockMvc.perform(get("/api/owner/onboarding")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("All steps complete when the owner has GST, a listing, a day photo and an owner block")
    void fullyOnboardedOwner_allStepsComplete() throws Exception {
        mockMvc.perform(get("/api/owner/onboarding")
                        .header("Authorization", "Bearer " + fullOwnerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountRegistered").value(true))
                .andExpect(jsonPath("$.identityDocsUploaded").value(true))
                .andExpect(jsonPath("$.firstListingAdded").value(true))
                .andExpect(jsonPath("$.photosUploaded").value(true))
                .andExpect(jsonPath("$.availabilityConfigured").value(true))
                .andExpect(jsonPath("$.completedSteps").value(5))
                .andExpect(jsonPath("$.totalSteps").value(5));
    }

    @Test
    @DisplayName("Only account step is done for a freshly registered owner without GST/listings")
    void freshOwner_onlyAccountStepDone() throws Exception {
        mockMvc.perform(get("/api/owner/onboarding")
                        .header("Authorization", "Bearer " + partialOwnerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountRegistered").value(true))
                .andExpect(jsonPath("$.identityDocsUploaded").value(false))
                .andExpect(jsonPath("$.firstListingAdded").value(false))
                .andExpect(jsonPath("$.photosUploaded").value(false))
                .andExpect(jsonPath("$.availabilityConfigured").value(false))
                .andExpect(jsonPath("$.completedSteps").value(1));
    }
}
