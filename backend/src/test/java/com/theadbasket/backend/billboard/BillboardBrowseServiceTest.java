package com.theadbasket.backend.billboard;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;

import com.theadbasket.backend.billboard.dto.MarketplaceBillboardDetail;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.lov.BillboardType;
import com.theadbasket.backend.lov.LovService;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardMedia;
import com.theadbasket.backend.owner.BillboardStatus;
import com.theadbasket.backend.owner.MediaCategory;
import com.theadbasket.backend.owner.OwnerProfile;
import com.theadbasket.backend.owner.OwnerProfileRepository;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;

class BillboardBrowseServiceTest {

    private BillboardListingRepository listingRepository;
    private OwnerProfileRepository ownerProfileRepository;
    private LovService lovService;
    private SavedListingLookup savedListingLookup;
    private BillboardBrowseService service;

    @BeforeEach
    void setUp() {
        listingRepository = mock(BillboardListingRepository.class);
        ownerProfileRepository = mock(OwnerProfileRepository.class);
        lovService = mock(LovService.class);
        savedListingLookup = mock(SavedListingLookup.class);
        Clock clock = Clock.fixed(Instant.parse("2026-12-25T10:00:00Z"), ZoneOffset.UTC);
        service = new BillboardBrowseService(
                listingRepository,
                ownerProfileRepository,
                lovService,
                clock,
                "/api/media",
                savedListingLookup
        );
    }

    private BillboardListing activeListing(long id, long ownerId) throws Exception {
        User owner = new User("Own", "Er", "owner@test.local", "hash", "9876543210", Role.OWNER);
        Field userId = User.class.getDeclaredField("id");
        userId.setAccessible(true);
        userId.set(owner, ownerId);

        BillboardListing b = new BillboardListing();
        Field bId = BillboardListing.class.getDeclaredField("id");
        bId.setAccessible(true);
        bId.set(b, id);
        b.setUser(owner);
        b.setName("BKC Screen");
        b.setAddress(Address.of("Plot 1", null, "Jio Drive", "Mumbai", "Maharashtra", "400051"));
        b.setType(BillboardType.LED_DIGITAL);
        b.setTrafficType(TrafficType.COMMERCIAL_ZONE);
        b.setStartPrice(new BigDecimal("500000.00"));
        b.setStatus(BillboardStatus.ACTIVE);
        return b;
    }

    @Test
    void detailFiltersOutPrivateLegalDocsAndExposesOnlyCompanyName() throws Exception {
        BillboardListing listing = activeListing(14L, 7L);
        BillboardMedia publicPhoto = new BillboardMedia();
        publicPhoto.setCategory(MediaCategory.DAY_PHOTO);
        publicPhoto.setStorageKey("billboards/14/day.jpg");
        publicPhoto.setIsCover(Boolean.TRUE);
        BillboardMedia deed = new BillboardMedia();
        deed.setCategory(MediaCategory.OWNERSHIP_DOC);
        deed.setStorageKey("documents/14/deed.pdf");
        listing.getMedia().addAll(List.of(publicPhoto, deed));

        OwnerProfile profile = new OwnerProfile();
        profile.setCompanyName("Skyline Media");

        when(listingRepository.findByIdAndStatus(14L, BillboardStatus.ACTIVE)).thenReturn(Optional.of(listing));
        when(ownerProfileRepository.findByUserId(7L)).thenReturn(Optional.of(profile));
        when(savedListingLookup.isSaved(99L, 14L)).thenReturn(true);

        MarketplaceBillboardDetail detail = service.getActiveBillboardDetail(14L, 99L, Role.ADVERTISER);

        assertThat(detail.media()).hasSize(1);
        assertThat(detail.media().getFirst().category()).isEqualTo("DAY_PHOTO");
        assertThat(detail.owner().companyName()).isEqualTo("Skyline Media");
        assertThat(detail.saved()).isTrue();
    }

    @Test
    void detailThrowsNotFoundWhenListingMissingOrInactive() {
        when(listingRepository.findByIdAndStatus(55L, BillboardStatus.ACTIVE)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getActiveBillboardDetail(55L, null, null))
                .isInstanceOf(ResourceNotFoundException.class)
                .extracting(ex -> ((ResourceNotFoundException) ex).getErrorCode())
                .isEqualTo(ErrorCode.BILLBOARD_NOT_FOUND);
    }

    @Test
    @SuppressWarnings("unchecked")
    void browseSetsSavedFlagsOnlyForAdvertisers() throws Exception {
        BillboardListing l1 = activeListing(1L, 10L);
        BillboardListing l2 = activeListing(2L, 10L);
        when(listingRepository.findAll(any(Specification.class), any(PageRequest.class)))
                .thenReturn(new PageImpl<>(List.of(l1, l2)));
        when(savedListingLookup.findSavedListingIds(99L, List.of(1L, 2L))).thenReturn(Set.of(2L));

        var advPage = service.browseActiveBillboards(
                null, null, null, null, null, null, null, null,
                PageRequest.of(0, 12), 99L, Role.ADVERTISER);
        assertThat(advPage.content().get(0).saved()).isFalse();
        assertThat(advPage.content().get(1).saved()).isTrue();

        var anonPage = service.browseActiveBillboards(
                null, null, null, null, null, null, null, null,
                PageRequest.of(0, 12), null, null);
        assertThat(anonPage.content()).allMatch(item -> !item.saved());
        verify(savedListingLookup).findSavedListingIds(99L, List.of(1L, 2L));
    }

    @Test
    void rejectsInvalidPriceAndDateFilters() {
        assertThatThrownBy(() -> service.browseActiveBillboards(
                null, null, null, null,
                new BigDecimal("500"), new BigDecimal("100"),
                null, null, PageRequest.of(0, 12), null, null))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_PRICE_RANGE);

        assertThatThrownBy(() -> service.browseActiveBillboards(
                null, null, null, null,
                null, null,
                LocalDate.of(2026, 5, 1), null, PageRequest.of(0, 12), null, null))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_AVAILABILITY_FILTER);

        assertThatThrownBy(() -> service.browseActiveBillboards(
                null, null, null, null,
                null, null,
                LocalDate.of(2026, 5, 10), LocalDate.of(2026, 5, 1),
                PageRequest.of(0, 12), null, null))
                .isInstanceOf(BadRequestException.class)
                .extracting(ex -> ((BadRequestException) ex).getErrorCode())
                .isEqualTo(ErrorCode.INVALID_AVAILABILITY_FILTER);
    }
}
