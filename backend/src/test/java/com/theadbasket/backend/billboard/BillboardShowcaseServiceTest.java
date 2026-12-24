package com.theadbasket.backend.billboard;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import com.theadbasket.backend.availability.BillboardAvailabilityBlockRepository;
import com.theadbasket.backend.billboard.dto.PublicShowcaseBillboardDto;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.lov.BillboardType;
import com.theadbasket.backend.lov.BookingDurationUnit;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardMedia;
import com.theadbasket.backend.owner.BillboardStatus;
import com.theadbasket.backend.owner.MediaCategory;

@ExtendWith(MockitoExtension.class)
class BillboardShowcaseServiceTest {

    // 20:00 UTC on 21 Dec is already 01:30 on 22 Dec in IST — "today" must follow IST.
    private static final Instant NOW = Instant.parse("2026-12-21T20:00:00Z");
    private static final LocalDate TODAY_IST = LocalDate.of(2026, 12, 22);

    @Mock
    private BillboardListingRepository listingRepository;

    @Mock
    private BillboardAvailabilityBlockRepository availabilityBlockRepository;

    private BillboardShowcaseService service;

    @BeforeEach
    void setUp() {
        service = new BillboardShowcaseService(listingRepository, availabilityBlockRepository,
                Clock.fixed(NOW, ZoneOffset.UTC), "/api/media");
    }

    // ── Limit handling ─────────────────────────────────────────────────────

    @ParameterizedTest
    @CsvSource({"0,1", "-5,1", "1,1", "4,4", "12,12", "13,12", "500,12"})
    @DisplayName("limit is clamped to 1..12 before it reaches the query")
    void clampsLimit(int requested, int expectedPageSize) {
        when(listingRepository.findShowcaseByStatus(eq(BillboardStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(List.of());

        service.getFeaturedListings(requested);

        ArgumentCaptor<Pageable> page = ArgumentCaptor.forClass(Pageable.class);
        verify(listingRepository).findShowcaseByStatus(eq(BillboardStatus.ACTIVE), page.capture());
        assertThat(page.getValue().getPageSize()).isEqualTo(expectedPageSize);
        assertThat(page.getValue().getPageNumber()).isZero();
    }

    // ── Availability ───────────────────────────────────────────────────────

    @Test
    @DisplayName("skips the availability query entirely when there are no ACTIVE listings")
    void emptyShowcase_noAvailabilityQuery() {
        when(listingRepository.findShowcaseByStatus(eq(BillboardStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(List.of());

        assertThat(service.getFeaturedListings(4)).isEmpty();
        verify(availabilityBlockRepository, never())
                .findUnavailableListingIdsOnDate(anyCollection(), any(), any());
    }

    @Test
    @DisplayName("marks listings blocked today (in IST) as unavailable, in one batched query")
    void availableToday_fromSingleBatchedQueryInIst() {
        BillboardListing free = listing(1L, "Free LED");
        BillboardListing booked = listing(2L, "Booked Unipole");
        when(listingRepository.findShowcaseByStatus(eq(BillboardStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(List.of(free, booked));
        when(availabilityBlockRepository.findUnavailableListingIdsOnDate(List.of(1L, 2L), TODAY_IST, NOW))
                .thenReturn(Set.of(2L));

        List<PublicShowcaseBillboardDto> result = service.getFeaturedListings(4);

        assertThat(result).extracting(PublicShowcaseBillboardDto::id).containsExactly(1L, 2L);
        assertThat(result).extracting(PublicShowcaseBillboardDto::availableToday).containsExactly(true, false);
        verify(availabilityBlockRepository).findUnavailableListingIdsOnDate(List.of(1L, 2L), TODAY_IST, NOW);
    }

    @Test
    @DisplayName("passes the featured flag and public fields through")
    void mapsPublicFields() {
        BillboardListing l = listing(7L, "Highway Gantry");
        l.setFeatured(true);
        when(listingRepository.findShowcaseByStatus(eq(BillboardStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(List.of(l));
        when(availabilityBlockRepository.findUnavailableListingIdsOnDate(anyCollection(), any(), any()))
                .thenReturn(Set.of());

        PublicShowcaseBillboardDto dto = service.getFeaturedListings(4).get(0);

        assertThat(dto.featured()).isTrue();
        assertThat(dto.name()).isEqualTo("Highway Gantry");
        assertThat(dto.city()).isEqualTo("Pune");
        assertThat(dto.type()).isEqualTo("GANTRY");
        assertThat(dto.trafficType()).isEqualTo("HIGHWAY");
        assertThat(dto.minBookingUnit()).isEqualTo("MONTHS");
    }

    // ── Cover photo selection ──────────────────────────────────────────────

    @Test
    @DisplayName("cover = the photo the owner marked as cover")
    void cover_prefersMarkedCover() {
        BillboardListing l = listing(1L, "L");
        addMedia(l, MediaCategory.DAY_PHOTO, "day-1.jpg", false);
        addMedia(l, MediaCategory.NIGHT_PHOTO, "night-cover.jpg", true);

        assertThat(coverOf(l)).isEqualTo("/api/media/night-cover.jpg");
    }

    @Test
    @DisplayName("cover falls back to the first daylight photo when none is marked")
    void cover_fallsBackToFirstDayPhoto() {
        BillboardListing l = listing(1L, "L");
        addMedia(l, MediaCategory.NIGHT_PHOTO, "night.jpg", false);
        addMedia(l, MediaCategory.DAY_PHOTO, "day-1.jpg", false);
        addMedia(l, MediaCategory.DAY_PHOTO, "day-2.jpg", false);

        assertThat(coverOf(l)).isEqualTo("/api/media/day-1.jpg");
    }

    @Test
    @DisplayName("never uses a private legal document or a video as the cover, even if flagged")
    void cover_neverPrivateDocOrVideo() {
        BillboardListing l = listing(1L, "L");
        addMedia(l, MediaCategory.OWNERSHIP_DOC, "deed.pdf", true);
        addMedia(l, MediaCategory.VIDEO, "walkthrough.mp4", true);
        addMedia(l, MediaCategory.DAY_PHOTO, "day-1.jpg", false);

        assertThat(coverOf(l)).isEqualTo("/api/media/day-1.jpg");
    }

    @Test
    @DisplayName("cover is null when the listing has no public photo")
    void cover_nullWithoutPublicPhoto() {
        BillboardListing l = listing(1L, "L");
        addMedia(l, MediaCategory.APPROVAL_DOC, "approval.pdf", true);

        assertThat(coverOf(l)).isNull();
    }

    // ── Entity invariant ───────────────────────────────────────────────────

    @Test
    @DisplayName("leaving ACTIVE clears the featured flag; staying ACTIVE keeps it")
    void leavingActive_clearsFeatured() {
        BillboardListing l = listing(1L, "L");
        l.setFeatured(true);

        l.setStatus(BillboardStatus.ACTIVE);
        assertThat(l.isFeatured()).isTrue();

        l.setStatus(BillboardStatus.PENDING_APPROVAL);
        assertThat(l.isFeatured()).isFalse();

        l.setStatus(BillboardStatus.ACTIVE);
        assertThat(l.isFeatured()).as("re-approval does not silently re-feature").isFalse();
    }

    // ── Fixtures ───────────────────────────────────────────────────────────

    private String coverOf(BillboardListing l) {
        when(listingRepository.findShowcaseByStatus(eq(BillboardStatus.ACTIVE), any(Pageable.class)))
                .thenReturn(List.of(l));
        when(availabilityBlockRepository.findUnavailableListingIdsOnDate(anyCollection(), any(), any()))
                .thenReturn(Set.of());
        return service.getFeaturedListings(4).get(0).coverPhotoUrl();
    }

    private static BillboardListing listing(Long id, String name) {
        BillboardListing l = new BillboardListing();
        ReflectionTestUtils.setField(l, "id", id);
        l.setName(name);
        l.setAddress(Address.of("12 FC Road", null, "Near Metro", "Pune", "Maharashtra", "411004"));
        l.setType(BillboardType.GANTRY);
        l.setTrafficType(TrafficType.HIGHWAY);
        l.setWidthFt(new BigDecimal("40.00"));
        l.setHeightFt(new BigDecimal("20.00"));
        l.setStartPrice(new BigDecimal("150000.00"));
        l.setMinBookingValue(1);
        l.setMinBookingUnit(BookingDurationUnit.MONTHS);
        l.setMinBookingDays(30);
        l.setStatus(BillboardStatus.ACTIVE);
        return l;
    }

    private static void addMedia(BillboardListing l, MediaCategory category, String key, boolean cover) {
        l.getMedia().add(new BillboardMedia(l, category, key, null, key, "image/jpeg", 1024L,
                cover, l.getMedia().size()));
    }
}
