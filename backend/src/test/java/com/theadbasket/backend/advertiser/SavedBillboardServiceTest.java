package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.owner.BillboardListing;
import com.theadbasket.backend.owner.BillboardListingRepository;
import com.theadbasket.backend.owner.BillboardStatus;

class SavedBillboardServiceTest {

    private SavedBillboardRepository savedRepo;
    private BillboardListingRepository listingRepo;
    private SavedBillboardService service;

    @BeforeEach
    void setUp() {
        savedRepo = mock(SavedBillboardRepository.class);
        listingRepo = mock(BillboardListingRepository.class);
        service = new SavedBillboardService(savedRepo, listingRepo, "/api/media");
    }

    private BillboardListing activeListing(long id) throws Exception {
        BillboardListing b = new BillboardListing();
        Field f = BillboardListing.class.getDeclaredField("id");
        f.setAccessible(true);
        f.set(b, id);
        b.setName("Test Hoarding");
        b.setAddress(Address.of("Line 1", null, "Mall", "Pune", "Maharashtra", "411001"));
        b.setStartPrice(new BigDecimal("100000.00"));
        b.setStatus(BillboardStatus.ACTIVE);
        return b;
    }

    @Test
    void saveReturnsCreatedOnFirstInsertAndNotCreatedOnDuplicate() throws Exception {
        when(listingRepo.findByIdAndStatus(10L, BillboardStatus.ACTIVE))
                .thenReturn(Optional.of(activeListing(10L)));
        when(savedRepo.insertIgnoreDuplicate(5L, 10L)).thenReturn(1, 0);

        var first = service.save(5L, 10L);
        var repeat = service.save(5L, 10L);

        assertThat(first.created()).isTrue();
        assertThat(first.summary().saved()).isTrue();
        assertThat(repeat.created()).isFalse();
        assertThat(repeat.summary().saved()).isTrue();
    }

    @Test
    void saveRejectsMissingOrInactiveListing() {
        when(listingRepo.findByIdAndStatus(99L, BillboardStatus.ACTIVE)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.save(5L, 99L))
                .isInstanceOf(ResourceNotFoundException.class)
                .extracting(ex -> ((ResourceNotFoundException) ex).getErrorCode())
                .isEqualTo(ErrorCode.BILLBOARD_NOT_FOUND);
    }

    @Test
    void unsaveDeletesScopedToUserAndListing() {
        service.unsave(5L, 10L);
        verify(savedRepo).deleteByUserIdAndListingId(5L, 10L);
    }
}
