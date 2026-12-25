package com.theadbasket.backend.advertiser;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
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
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardStatus;
import com.theadbasket.backend.security.AuthenticatedUser;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SavedBillboardAndBrowseIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private BillboardListingRepository listingRepository;

    @Autowired
    private BillboardAvailabilityBlockRepository blockRepository;

    @Autowired
    private SavedBillboardRepository savedRepo;

    private User owner;
    private User advertiser;
    private BillboardListing mumbaiActive;
    private BillboardListing puneActive;
    private BillboardListing draftListing;

    @BeforeEach
    void setUp() {
        savedRepo.deleteAll();
        blockRepository.deleteAll();
        listingRepository.deleteAll();
        userRepository.deleteAll();

        owner = new User("Own", "Er", "owner@test.local", "hash", "9876543210", Role.OWNER);
        owner = userRepository.saveAndFlush(owner);

        advertiser = new User("Adv", "User", "adv@test.local", "hash", "9876543211", Role.ADVERTISER);
        advertiser = userRepository.saveAndFlush(advertiser);

        mumbaiActive = saveListing("Mumbai LED", "Mumbai", new BigDecimal("500000.00"), BillboardStatus.ACTIVE);
        puneActive = saveListing("Pune Hoarding", "Pune", new BigDecimal("200000.00"), BillboardStatus.ACTIVE);
        draftListing = saveListing("Draft Delhi", "Delhi", new BigDecimal("100000.00"), BillboardStatus.DRAFT);
    }

    private BillboardListing saveListing(String name, String city, BigDecimal price, BillboardStatus status) {
        BillboardListing b = new BillboardListing();
        b.setUser(owner);
        b.setName(name);
        b.setAddress(Address.of("Main Rd", null, "Landmark", city, "Maharashtra", "400001"));
        b.setType(BillboardType.LED_DIGITAL);
        b.setWidthFt(new BigDecimal("40"));
        b.setHeightFt(new BigDecimal("20"));
        b.setFacing(FacingDirection.NORTH);
        b.setTrafficType(TrafficType.COMMERCIAL_ZONE);
        b.setAudienceType(AudienceType.COMMUTERS);
        b.setStartPrice(price);
        b.setMinBookingValue(1);
        b.setMinBookingUnit(BookingDurationUnit.MONTHS);
        b.setMinBookingDays(30);
        b.setStatus(status);
        return listingRepository.saveAndFlush(b);
    }

    private UsernamePasswordAuthenticationToken authAs(User user) {
        AuthenticatedUser principal = new AuthenticatedUser(user.getId(), user.getEmail(), user.getRole());
        return new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())));
    }

    @Test
    void anonymousBrowseCitiesAndDetailReturnOnlyActiveWithSavedFalse() throws Exception {
        mockMvc.perform(get("/api/billboards/cities"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", contains("Mumbai", "Pune")));

        mockMvc.perform(get("/api/billboards").param("sort", "startPrice,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].name").value("Pune Hoarding"))
                .andExpect(jsonPath("$.content[0].saved").value(false))
                .andExpect(jsonPath("$.content[1].name").value("Mumbai LED"));

        mockMvc.perform(get("/api/billboards/" + draftListing.getId()))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/billboards").param("sort", "invalidField,asc"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void saveReturns201ThenIdempotent200AndEnforcesAuthAndActiveStatus() throws Exception {
        mockMvc.perform(get("/api/advertiser/saved-billboards"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/advertiser/saved-billboards")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(owner))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/advertiser/saved-billboards/" + draftListing.getId())
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(advertiser))))
                .andExpect(status().isNotFound());

        // First save -> 201 Created
        mockMvc.perform(post("/api/advertiser/saved-billboards/" + mumbaiActive.getId())
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(advertiser))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.saved").value(true));

        // Repeat save (H2 MODE=PostgreSQL ON CONFLICT DO NOTHING) -> 200 OK
        mockMvc.perform(post("/api/advertiser/saved-billboards/" + mumbaiActive.getId())
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(advertiser))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.saved").value(true));

        // Public browse reflects saved=true for signed-in advertiser
        mockMvc.perform(get("/api/billboards")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(advertiser))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.name=='Mumbai LED')].saved", contains(true)))
                .andExpect(jsonPath("$.content[?(@.name=='Pune Hoarding')].saved", contains(false)));

        // Unsave -> 204 No Content (idempotent)
        mockMvc.perform(delete("/api/advertiser/saved-billboards/" + mumbaiActive.getId())
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(advertiser))))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/advertiser/saved-billboards/" + mumbaiActive.getId())
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(advertiser))))
                .andExpect(status().isNoContent());
    }

    @Test
    void availabilityFilterHandlesBoundariesExpiredHoldsAndLiveBlocks() throws Exception {
        LocalDate from = LocalDate.now().plusDays(10);
        LocalDate to = LocalDate.now().plusDays(15);

        // Live OWNER_BLOCKED overlapping exact boundary (endDate == availableFrom) excludes Mumbai
        BillboardAvailabilityBlock liveBlock = new BillboardAvailabilityBlock();
        liveBlock.setBillboardId(mumbaiActive.getId());
        liveBlock.setStartDate(from.minusDays(2));
        liveBlock.setEndDate(from);
        liveBlock.setBlockType(AvailabilityBlockType.OWNER_BLOCKED);
        blockRepository.saveAndFlush(liveBlock);

        // Expired BOOKING_HOLD on Pune must NOT exclude Pune
        BillboardAvailabilityBlock expiredHold = new BillboardAvailabilityBlock();
        expiredHold.setBillboardId(puneActive.getId());
        expiredHold.setStartDate(from);
        expiredHold.setEndDate(to);
        expiredHold.setBlockType(AvailabilityBlockType.BOOKING_HOLD);
        expiredHold.setExpiryTs(Instant.now().minus(1, ChronoUnit.HOURS));
        blockRepository.saveAndFlush(expiredHold);

        mockMvc.perform(get("/api/billboards")
                        .param("availableFrom", from.toString())
                        .param("availableTo", to.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].name").value("Pune Hoarding"));

        // Make Pune hold live -> now zero listings match
        expiredHold.setExpiryTs(Instant.now().plus(2, ChronoUnit.HOURS));
        blockRepository.saveAndFlush(expiredHold);

        mockMvc.perform(get("/api/billboards")
                        .param("availableFrom", from.toString())
                        .param("availableTo", to.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)));
    }
}
