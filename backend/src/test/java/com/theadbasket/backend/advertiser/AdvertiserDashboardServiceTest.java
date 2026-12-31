package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardStatus;

class AdvertiserDashboardServiceTest {

    private AdvertiserProfileRepository profileRepo;
    private CampaignBriefRepository briefRepo;
    private SavedBillboardRepository savedRepo;
    private BillboardListingRepository listingRepo;
    private AdvertiserDashboardService service;

    @BeforeEach
    void setUp() {
        profileRepo = mock(AdvertiserProfileRepository.class);
        briefRepo = mock(CampaignBriefRepository.class);
        savedRepo = mock(SavedBillboardRepository.class);
        listingRepo = mock(BillboardListingRepository.class);
        service = new AdvertiserDashboardService(profileRepo, briefRepo, savedRepo, listingRepo, "/api/media");
    }

    private CampaignBriefRepository.StatusCount countRow(CampaignStatus status, long total) {
        return new CampaignBriefRepository.StatusCount() {
            @Override
            public CampaignStatus getStatus() {
                return status;
            }

            @Override
            public long getTotal() {
                return total;
            }
        };
    }

    @Test
    void aggregatesCountsAndCompleteProfile() {
        AdvertiserProfile profile = new AdvertiserProfile();
        profile.setCompanyName("Nimbus Foods");
        profile.setBusinessType("CORPORATE");
        profile.setContactDesignation("CMO");
        profile.setContactEmail("cmo@nimbus.in");
        profile.setIndustries(List.of("FMCG"));
        profile.setAddress(Address.of("Line 1", null, null, "Mumbai", "Maharashtra", "400001"));

        when(profileRepo.findByUserId(10L)).thenReturn(Optional.of(profile));
        when(briefRepo.countByUserIdGroupedByStatus(10L)).thenReturn(List.of(
                countRow(CampaignStatus.DRAFT, 2),
                countRow(CampaignStatus.PENDING_REVIEW, 1),
                countRow(CampaignStatus.ACTIVE, 3)
        ));
        when(briefRepo.findRecentForOverview(eq(10L), any(Pageable.class))).thenReturn(List.of());
        when(savedRepo.countByUserIdAndListingStatus(10L, BillboardStatus.ACTIVE)).thenReturn(4L);
        when(savedRepo.findByUserIdAndListingStatusOrderByCreatedAtDesc(
                eq(10L), eq(BillboardStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(listingRepo.countByStatus(BillboardStatus.ACTIVE)).thenReturn(19L);

        var summary = service.getSummary(10L);

        assertThat(summary.companyName()).isEqualTo("Nimbus Foods");
        assertThat(summary.profileCompleted()).isTrue();
        assertThat(summary.campaignCounts().total()).isEqualTo(6L);
        assertThat(summary.campaignCounts().draft()).isEqualTo(2L);
        assertThat(summary.campaignCounts().pendingReview()).isEqualTo(1L);
        assertThat(summary.campaignCounts().active()).isEqualTo(3L);
        assertThat(summary.savedBillboardsCount()).isEqualTo(4L);
        assertThat(summary.activeMarketplaceBillboardsCount()).isEqualTo(19L);
    }

    @Test
    void degradesGracefullyWhenProfileIsMissing() {
        when(profileRepo.findByUserId(99L)).thenReturn(Optional.empty());
        when(briefRepo.countByUserIdGroupedByStatus(99L)).thenReturn(List.of());
        when(briefRepo.findRecentForOverview(eq(99L), any(Pageable.class))).thenReturn(List.of());
        when(savedRepo.countByUserIdAndListingStatus(99L, BillboardStatus.ACTIVE)).thenReturn(0L);
        when(savedRepo.findByUserIdAndListingStatusOrderByCreatedAtDesc(
                eq(99L), eq(BillboardStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(listingRepo.countByStatus(BillboardStatus.ACTIVE)).thenReturn(0L);

        var summary = service.getSummary(99L);

        assertThat(summary.companyName()).isNull();
        assertThat(summary.profileCompleted()).isFalse();
        assertThat(summary.campaignCounts().total()).isZero();
    }
}
