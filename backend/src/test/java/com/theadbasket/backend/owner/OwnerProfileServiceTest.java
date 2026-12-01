package com.theadbasket.backend.owner;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import static org.mockito.ArgumentMatchers.any;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.mockito.junit.jupiter.MockitoExtension;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.owner.dto.OwnerNotificationPreferenceDto;
import com.theadbasket.backend.owner.dto.OwnerProfileResponse;
import com.theadbasket.backend.owner.dto.OwnerProfileUpdateRequest;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;

@ExtendWith(MockitoExtension.class)
class OwnerProfileServiceTest {

    @Mock
    private OwnerProfileRepository ownerProfileRepository;

    @Mock
    private OwnerNotificationPreferenceRepository preferenceRepository;

    @InjectMocks
    private OwnerProfileService service;

    private static final Long USER_ID = 42L;

    private OwnerProfile profile;

    @BeforeEach
    void setUp() {
        User user = new User("Anne", "Hathaway", "owner@example.com", "pass", "9876543210", Role.OWNER);
        Address address = Address.of("Plot 10, BKC", null, null, "Mumbai", "Maharashtra", "400051");
        profile = new OwnerProfile();
        profile.setUser(user);
        profile.setCompanyName("Apex Media Ltd");
        profile.setCompanyPhone("9820011223");
        profile.setGstNumber("27AAPFU0939F1Z5");
        profile.setCompanyRegNumber("U74999MH2020PTC000001");
        profile.setAddress(address);
    }

    private static OwnerProfileUpdateRequest request(String firstName, String lastName, String phone,
            String companyName, String companyPhone, String companyRegNumber, String line1,
            String line2, String landmark, String city, String state, String pincode) {
        return new OwnerProfileUpdateRequest(firstName, lastName, phone, companyName, companyPhone,
                companyRegNumber, line1, line2, landmark, city, state, pincode);
    }

    private static OwnerProfileUpdateRequest empty() {
        return request(null, null, null, null, null, null, null, null, null, null, null, null);
    }

    @Test
    @DisplayName("getProfile maps User, OwnerProfile and Address into the response")
    void getProfile_mapsAllFields() {
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        OwnerProfileResponse res = service.getProfile(USER_ID);

        assertThat(res.firstName()).isEqualTo("Anne");
        assertThat(res.lastName()).isEqualTo("Hathaway");
        assertThat(res.email()).isEqualTo("owner@example.com");
        assertThat(res.phone()).isEqualTo("9876543210");
        assertThat(res.companyName()).isEqualTo("Apex Media Ltd");
        assertThat(res.companyPhone()).isEqualTo("9820011223");
        assertThat(res.gstNumber()).isEqualTo("27AAPFU0939F1Z5");
        assertThat(res.companyRegNumber()).isEqualTo("U74999MH2020PTC000001");
        assertThat(res.addressLine1()).isEqualTo("Plot 10, BKC");
        assertThat(res.city()).isEqualTo("Mumbai");
        assertThat(res.state()).isEqualTo("Maharashtra");
        assertThat(res.pincode()).isEqualTo("400051");
    }

    @Test
    @DisplayName("getProfile throws 404 when the owner has no profile")
    void getProfile_missing_throwsNotFound() {
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getProfile(USER_ID))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("updateProfile applies only the fields present; null keeps existing values")
    void updateProfile_partialUpdate_keepsOmittedFields() {
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        OwnerProfileResponse res = service.updateProfile(USER_ID,
                request("Annie", null, "9999988888", "Apex Outdoor Advertising", null, null,
                        null, null, null, "Pune", null, null));

        assertThat(res.firstName()).isEqualTo("Annie");
        assertThat(res.lastName()).isEqualTo("Hathaway"); // untouched
        assertThat(res.phone()).isEqualTo("9999988888");
        assertThat(res.companyName()).isEqualTo("Apex Outdoor Advertising");
        assertThat(res.companyPhone()).isEqualTo("9820011223"); // untouched
        assertThat(res.city()).isEqualTo("Pune");
        assertThat(res.state()).isEqualTo("Maharashtra"); // untouched
        assertThat(res.gstNumber()).isEqualTo("27AAPFU0939F1Z5"); // never mutable here
    }

    @Test
    @DisplayName("updateProfile rejects a blank value for a NOT NULL-backed field with 400")
    void updateProfile_blankRequiredField_throwsBadRequest() {
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        assertThatThrownBy(() -> service.updateProfile(USER_ID,
                request("   ", null, null, null, null, null, null, null, null, null, null, null)))
                .isInstanceOf(BadRequestException.class);
        // The invalid request must not have mutated the entity.
        assertThat(profile.getUser().getFirstName()).isEqualTo("Anne");
    }

    @Test
    @DisplayName("updateProfile clears an optional field when a blank value is sent")
    void updateProfile_blankOptionalField_clearsToNull() {
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        OwnerProfileResponse res = service.updateProfile(USER_ID,
                request(null, "", null, null, "", null, null, null, null, null, null, null));

        assertThat(res.lastName()).isNull();
        assertThat(res.companyPhone()).isNull();
    }

    @Test
    @DisplayName("getNotificationPreferences returns defaults when no row exists and does not write")
    void getPreferences_noRow_returnsDefaults() {
        when(preferenceRepository.findByOwnerUserId(USER_ID)).thenReturn(Optional.empty());

        OwnerNotificationPreferenceDto dto = service.getNotificationPreferences(USER_ID);

        assertThat(dto.newQuoteRequests()).isTrue();
        assertThat(dto.tenderBoardMatches()).isTrue();
        assertThat(dto.paymentConfirmations()).isTrue();
        assertThat(dto.weeklyDigest()).isFalse();
        verify(preferenceRepository, never()).save(any());
    }

    @Test
    @DisplayName("updateNotificationPreferences creates a new row linked to the owner profile")
    void updatePreferences_noRow_createsLinkedRow() {
        when(preferenceRepository.findByOwnerUserId(USER_ID)).thenReturn(Optional.empty());
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));
        when(preferenceRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        OwnerNotificationPreferenceDto dto = service.updateNotificationPreferences(USER_ID,
                new OwnerNotificationPreferenceDto(false, true, false, true));

        assertThat(dto.newQuoteRequests()).isFalse();
        assertThat(dto.weeklyDigest()).isTrue();

        org.mockito.ArgumentCaptor<OwnerNotificationPreference> captor =
                org.mockito.ArgumentCaptor.forClass(OwnerNotificationPreference.class);
        verify(preferenceRepository).save(captor.capture());
        assertThat(captor.getValue().getOwner()).isSameAs(profile);
        assertThat(captor.getValue().isPaymentConfirmations()).isFalse();
    }

    @Test
    @DisplayName("updateNotificationPreferences updates an existing row in place")
    void updatePreferences_existingRow_updatesInPlace() {
        OwnerNotificationPreference existing = new OwnerNotificationPreference();
        existing.setOwner(profile);
        when(preferenceRepository.findByOwnerUserId(USER_ID)).thenReturn(Optional.of(existing));
        when(preferenceRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service.updateNotificationPreferences(USER_ID,
                new OwnerNotificationPreferenceDto(true, false, true, true));

        assertThat(existing.isTenderBoardMatches()).isFalse();
        assertThat(existing.isWeeklyDigest()).isTrue();
        // Existing row path must not look up the profile again.
        verify(ownerProfileRepository, never()).findByUserId(any());
    }

    @Test
    @DisplayName("updateNotificationPreferences throws 404 when creating prefs for a missing profile")
    void updatePreferences_noProfile_throwsNotFound() {
        when(preferenceRepository.findByOwnerUserId(USER_ID)).thenReturn(Optional.empty());
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.updateNotificationPreferences(USER_ID,
                OwnerNotificationPreferenceDto.defaults()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("empty PATCH leaves every field unchanged")
    void updateProfile_emptyRequest_noChange() {
        when(ownerProfileRepository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        OwnerProfileResponse res = service.updateProfile(USER_ID, empty());

        assertThat(res.firstName()).isEqualTo("Anne");
        assertThat(res.companyName()).isEqualTo("Apex Media Ltd");
        assertThat(res.pincode()).isEqualTo("400051");
    }
}
