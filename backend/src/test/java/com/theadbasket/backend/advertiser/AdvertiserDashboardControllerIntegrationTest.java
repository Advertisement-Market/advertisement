package com.theadbasket.backend.advertiser;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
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
class AdvertiserDashboardControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AdvertiserProfileRepository profileRepository;

    @Autowired
    private CampaignBriefRepository briefRepository;

    @Autowired
    private BillboardListingRepository listingRepository;

    @Autowired
    private SavedBillboardRepository savedRepo;

    private User advA;
    private User advB;
    private User owner;

    @BeforeEach
    void setUp() {
        savedRepo.deleteAll();
        briefRepository.deleteAll();
        listingRepository.deleteAll();
        profileRepository.deleteAll();
        userRepository.deleteAll();

        owner = userRepository.saveAndFlush(
                new User("Own", "Er", "dash.owner@local", "h", "9000000001", Role.OWNER));
        advA = userRepository.saveAndFlush(
                new User("Adv", "A", "adv.a@local", "h", "9000000002", Role.ADVERTISER));
        advB = userRepository.saveAndFlush(
                new User("Adv", "B", "adv.b@local", "h", "9000000003", Role.ADVERTISER));
    }

    private UsernamePasswordAuthenticationToken authAs(User u) {
        AuthenticatedUser principal = new AuthenticatedUser(u.getId(), u.getEmail(), u.getRole());
        return new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + u.getRole().name())));
    }

    private CampaignBrief saveBrief(User u, String title, CampaignStatus status) {
        CampaignBrief b = new CampaignBrief();
        b.setUser(u);
        b.setTitle(title);
        b.setStatus(status);
        return briefRepository.saveAndFlush(b);
    }

    private BillboardListing saveListing(String name, BillboardStatus status) {
        BillboardListing l = new BillboardListing();
        l.setUser(owner);
        l.setName(name);
        l.setAddress(Address.of("Line 1", null, null, "Mumbai", "Maharashtra", "400001"));
        l.setType(BillboardType.LED_DIGITAL);
        l.setWidthFt(new BigDecimal("40"));
        l.setHeightFt(new BigDecimal("20"));
        l.setFacing(FacingDirection.NORTH);
        l.setTrafficType(TrafficType.COMMERCIAL_ZONE);
        l.setAudienceType(AudienceType.COMMUTERS);
        l.setStartPrice(new BigDecimal("200000.00"));
        l.setMinBookingValue(1);
        l.setMinBookingUnit(BookingDurationUnit.MONTHS);
        l.setMinBookingDays(30);
        l.setStatus(status);
        return listingRepository.saveAndFlush(l);
    }

    @Test
    void enforcesAuthAndRoleAndIsolatesDataBetweenAdvertisersAndRanksActiveFirst() throws Exception {
        mockMvc.perform(get("/api/advertiser/dashboard/summary"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/advertiser/dashboard/summary")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(owner))))
                .andExpect(status().isForbidden());

        // Older ACTIVE campaign for A, followed by 3 newer DRAFTs -> ACTIVE must stay in top 3
        saveBrief(advA, "Older Active Campaign", CampaignStatus.ACTIVE);
        saveBrief(advA, "Draft 1", CampaignStatus.DRAFT);
        saveBrief(advA, "Draft 2", CampaignStatus.DRAFT);
        saveBrief(advA, "Draft 3", CampaignStatus.DRAFT);
        // B's brief must never leak into A's summary
        saveBrief(advB, "Secret B Brief", CampaignStatus.ACTIVE);

        BillboardListing active = saveListing("Live Board", BillboardStatus.ACTIVE);
        BillboardListing draft = saveListing("Hidden Board", BillboardStatus.DRAFT);
        savedRepo.insertIgnoreDuplicate(advA.getId(), active.getId());
        savedRepo.insertIgnoreDuplicate(advB.getId(), draft.getId());

        mockMvc.perform(get("/api/advertiser/dashboard/summary")
                        .with(SecurityMockMvcRequestPostProcessors.authentication(authAs(advA))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.campaignCounts.total").value(4))
                .andExpect(jsonPath("$.campaignCounts.active").value(1))
                .andExpect(jsonPath("$.campaignCounts.draft").value(3))
                .andExpect(jsonPath("$.savedBillboardsCount").value(1))
                .andExpect(jsonPath("$.activeMarketplaceBillboardsCount").value(1))
                .andExpect(jsonPath("$.recentCampaigns", hasSize(3)))
                .andExpect(jsonPath("$.recentCampaigns[0].title").value("Older Active Campaign"))
                .andExpect(jsonPath("$.recentSavedBillboards", hasSize(1)))
                .andExpect(jsonPath("$.recentSavedBillboards[0].name").value("Live Board"));
    }
}
