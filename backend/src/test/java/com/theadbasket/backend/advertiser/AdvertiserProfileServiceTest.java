package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.support.ResourceBundleMessageSource;

import com.theadbasket.backend.advertiser.dto.AdvertiserProfileResponse;
import com.theadbasket.backend.advertiser.dto.AdvertiserProfileUpdateRequest;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ConflictException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.lov.LovService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;

@ExtendWith(MockitoExtension.class)
class AdvertiserProfileServiceTest {

    @Mock
    private AdvertiserProfileRepository repository;

    private AdvertiserProfileService service;

    private static final Long USER_ID = 42L;
    private User user;
    private AdvertiserProfile profile;

    @BeforeEach
    void setUp() {
        ResourceBundleMessageSource messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        service = new AdvertiserProfileService(repository, new LovService(messages));
        user = new User("Aarav", "Mehta", "founder@nimbusfoods.in", "hashed", "9876543210", Role.ADVERTISER);
        Address address = Address.of("Plot 42", "Vashi", "Near Mall", "Navi Mumbai", "Maharashtra", "400703");
        profile = new AdvertiserProfile();
        profile.setUser(user);
        profile.setCompanyName("Nimbus Foods Pvt. Ltd.");
        profile.setBusinessType("Corporate");
        profile.setWebsite("https://nimbusfoods.in");
        profile.setGstNumber("27AABCN1234F1Z5");
        profile.setPanNumber("AABCN1234F");
        profile.setContactDesignation("Marketing Director");
        profile.setContactEmail("marketing@nimbusfoods.in");
        profile.setAddress(address);
        profile.setIndustries(new ArrayList<>(List.of("FMCG", "Retail")));
    }

    private static AdvertiserProfileUpdateRequest validRequest() {
        return new AdvertiserProfileUpdateRequest(
                "Aarav", "Mehta", "9876543210",
                "Nimbus Foods Pvt. Ltd.", "Corporate", "https://nimbusfoods.in",
                "27aabcn1234f1z5", "aabcn1234f", "Marketing Director",
                "Marketing@NimbusFoods.IN", List.of("FMCG", "Fashion"),
                "Plot 42", "Vashi", "Near Mall", "Navi Mumbai", "Maharashtra", "400703");
    }

    @Test
    void getProfile_returnsMappedResponse() {
        when(repository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        AdvertiserProfileResponse res = service.getProfile(USER_ID);

        assertThat(res.accountEmail()).isEqualTo("founder@nimbusfoods.in");
        assertThat(res.role()).isEqualTo("ADVERTISER");
        assertThat(res.authProvider()).isEqualTo("LOCAL");
        assertThat(res.industries()).containsExactly("FMCG", "Retail");
        assertThat(res.address().city()).isEqualTo("Navi Mumbai");
    }

    @Test
    void getProfile_missing_throwsNotFound() {
        when(repository.findByUserId(USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getProfile(USER_ID))
                .isInstanceOf(ResourceNotFoundException.class)
                .satisfies(ex -> assertThat(((ResourceNotFoundException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.ADVERTISER_PROFILE_NOT_FOUND));
    }

    @Test
    void updateProfile_normalizesFieldsAndUpdatesAddressInPlace() {
        Address originalAddress = profile.getAddress();
        when(repository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));
        when(repository.existsByGstNumberAndUserIdNot("27AABCN1234F1Z5", USER_ID)).thenReturn(false);
        when(repository.saveAndFlush(any(AdvertiserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        AdvertiserProfileUpdateRequest req = new AdvertiserProfileUpdateRequest(
                "Vikram", "   ", "9988776655",
                "Nimbus Foods", "SME", "   ",
                "27aabcn1234f1z5", "aabcn1234f", "VP Marketing",
                "VP@NimbusFoods.IN", List.of("FMCG", "<b>FMCG</b>", "Technology", "  "),
                "New Line 1", " ", "", "Pune", "Maharashtra", "411001");

        AdvertiserProfileResponse res = service.updateProfile(USER_ID, req);

        assertThat(res.accountEmail()).isEqualTo("founder@nimbusfoods.in");
        assertThat(res.role()).isEqualTo("ADVERTISER");
        assertThat(res.firstName()).isEqualTo("Vikram");
        assertThat(res.lastName()).isNull();
        assertThat(res.website()).isNull();
        assertThat(res.gstNumber()).isEqualTo("27AABCN1234F1Z5");
        assertThat(res.panNumber()).isEqualTo("AABCN1234F");
        assertThat(res.contactEmail()).isEqualTo("vp@nimbusfoods.in");
        assertThat(res.industries()).containsExactly("FMCG", "Technology");
        assertThat(profile.getAddress()).isSameAs(originalAddress);
        assertThat(res.address().line2()).isNull();
        assertThat(res.address().landmark()).isNull();
        assertThat(res.address().city()).isEqualTo("Pune");
    }

    @Test
    void updateProfile_nullAddressGuard_createsAddress() {
        profile.setAddress(null);
        when(repository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));
        when(repository.existsByGstNumberAndUserIdNot("27AABCN1234F1Z5", USER_ID)).thenReturn(false);
        when(repository.saveAndFlush(any(AdvertiserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        AdvertiserProfileResponse res = service.updateProfile(USER_ID, validRequest());

        assertThat(profile.getAddress()).isNotNull();
        assertThat(res.address().city()).isEqualTo("Navi Mumbai");
    }

    @Test
    void updateProfile_rejectsInvalidWebsiteUris() {
        when(repository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        for (String badUrl : List.of("http://bad host.com", "ftp://example.com", "https://", "http://my_site.com")) {
            AdvertiserProfileUpdateRequest req = new AdvertiserProfileUpdateRequest(
                    "Aarav", "Mehta", "9876543210",
                    "Nimbus", "Corporate", badUrl,
                    "", "", "Director", "a@b.com", List.of("FMCG"),
                    "Line 1", "", "", "Mumbai", "Maharashtra", "400001");

            assertThatThrownBy(() -> service.updateProfile(USER_ID, req))
                    .isInstanceOf(BadRequestException.class)
                    .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors()).containsKey("website"));
        }
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void updateProfile_rejectsEmptySanitizedIndustries() {
        when(repository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));

        AdvertiserProfileUpdateRequest req = new AdvertiserProfileUpdateRequest(
                "Aarav", "Mehta", "9876543210",
                "Nimbus", "Corporate", "",
                "", "", "Director", "a@b.com", List.of("<b></b>", "   "),
                "Line 1", "", "", "Mumbai", "Maharashtra", "400001");

        assertThatThrownBy(() -> service.updateProfile(USER_ID, req))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> assertThat(((BadRequestException) ex).getFieldErrors()).containsKey("industries"));
    }

    @Test
    void updateProfile_duplicateGst_throwsConflict() {
        when(repository.findByUserId(USER_ID)).thenReturn(Optional.of(profile));
        when(repository.existsByGstNumberAndUserIdNot("27AABCN1234F1Z5", USER_ID)).thenReturn(true);

        assertThatThrownBy(() -> service.updateProfile(USER_ID, validRequest()))
                .isInstanceOf(ConflictException.class)
                .satisfies(ex -> assertThat(((ConflictException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.GST_ALREADY_EXISTS));
        verify(repository, never()).saveAndFlush(any());
    }
}
