package com.theadbasket.backend.registration.dto;

import java.math.BigDecimal;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import org.springframework.context.support.ResourceBundleMessageSource;

import com.theadbasket.backend.common.validation.RequiredOtherTextValidator;
import com.theadbasket.backend.common.validation.ValidationPatterns;
import com.theadbasket.backend.lov.LovService;
import com.theadbasket.backend.owner.dto.BillboardListingCreateRequest;
import com.theadbasket.backend.owner.dto.BillboardListingUpdateRequest;
import com.theadbasket.backend.owner.dto.OwnerProfileUpdateRequest;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorFactory;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

/**
 * Server-side free-text format validation for owner flows (issue #114): billboard
 * name, address, city, state and footfall, plus owner account name/company fields.
 * Garbage like "City123!@#" or an all-symbol name must be rejected server-side even
 * though the value is non-blank and within the length limit.
 */
class FreeTextFormatValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ResourceBundleMessageSource messages = new ResourceBundleMessageSource();
        messages.setBasename("messages");
        messages.setDefaultEncoding("UTF-8");
        messages.setUseCodeAsDefaultMessage(true);
        LovService lovService = new LovService(messages);

        try (ValidatorFactory factory = Validation.byDefaultProvider()
                .configure()
                .constraintValidatorFactory(new ConstraintValidatorFactory() {
                    @Override
                    @SuppressWarnings("unchecked")
                    public <T extends ConstraintValidator<?, ?>> T getInstance(Class<T> key) {
                        if (key.equals(RequiredOtherTextValidator.class)) {
                            return (T) new RequiredOtherTextValidator(lovService);
                        }
                        try {
                            return key.getDeclaredConstructor().newInstance();
                        } catch (Exception e) {
                            throw new RuntimeException(e);
                        }
                    }

                    @Override
                    public void releaseInstance(ConstraintValidator<?, ?> instance) {
                    }
                })
                .buildValidatorFactory()) {
            validator = factory.getValidator();
        }
    }

    // ── Fixtures ────────────────────────────────────────────────────────────

    private BillboardListingRequest billboard(String name, String city, String state, String footfall) {
        return new BillboardListingRequest(
                name, "12 MG Road", null, null, city, state, "411001",
                "Unipole", null, BigDecimal.valueOf(40), BigDecimal.valueOf(20), BigDecimal.valueOf(10),
                "North", "Highway", null, "Commuters", null, footfall,
                BigDecimal.valueOf(100000), 1, "MONTHS", "10% off");
    }

    private OwnerRegistrationRequest owner(String firstName, String lastName, String companyName) {
        return new OwnerRegistrationRequest(
                firstName, lastName, "owner@example.com", "9876543210", "Passw0rd!",
                companyName, "9876543210", "REG987654", "27AAAAA0000A1Z5",
                "Plot 4", "Phase 1", "Near Toll", "Pune", "Maharashtra", "411001",
                "LIC1234", "Direct Owner", "Municipal Approval",
                billboard("Prime Unipole", "Pune", "Maharashtra", "50k/day"),
                true);
    }

    private OwnerRegistrationRequest ownerWithReg(String companyRegNumber) {
        return new OwnerRegistrationRequest(
                "Rajesh", "Patel", "owner@example.com", "9876543210", "Passw0rd!",
                "Patel Hoardings", "9876543210", companyRegNumber, "27AAAAA0000A1Z5",
                "Plot 4", "Phase 1", "Near Toll", "Pune", "Maharashtra", "411001",
                "LIC1234", "Direct Owner", "Municipal Approval",
                billboard("Prime Unipole", "Pune", "Maharashtra", "50k/day"),
                true);
    }

    private BillboardListingCreateRequest createListing(String name, String city, String state, String footfall) {
        return new BillboardListingCreateRequest(
                name, "12 MG Road", null, null, city, state, "411001",
                "Unipole", null, BigDecimal.valueOf(40), BigDecimal.valueOf(20), BigDecimal.valueOf(10),
                "North", "Highway", null, "Commuters", null, footfall,
                BigDecimal.valueOf(100000), 1, "MONTHS", "10% off");
    }

    // ── Positive cases ──────────────────────────────────────────────────────

    @Test
    @DisplayName("A fully valid owner registration passes")
    void validOwner_passes() {
        assertThat(validator.validate(owner("Rajesh", "Patel", "Patel Hoardings"))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "St. John's", "New Delhi", "Jammu", "Thiruvananthapuram", "D'Souza Nagar"
    })
    @DisplayName("Legitimate city/state names with spaces, dots and apostrophes pass")
    void legitCityNames_pass(String place) {
        assertThat(validator.validate(billboard("Prime Unipole", place, place, "50k/day"))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "O'Brien & Sons Pvt. Ltd.", "Highway 42 Hoardings", "LED Screen (Phase-1)", "A/C Market Board"
    })
    @DisplayName("Legitimate business/billboard names with digits and punctuation pass")
    void legitDisplayNames_pass(String name) {
        assertThat(validator.validate(billboard(name, "Pune", "Maharashtra", "50k/day"))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"50000", "1,50,000/day", "~50k", "approx 2 lakh"})
    @DisplayName("Reasonable footfall estimates pass")
    void legitFootfall_pass(String footfall) {
        assertThat(validator.validate(billboard("Prime Unipole", "Pune", "Maharashtra", footfall))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"REG987654", "U72200MH2020PTC123456", "ABC-1234567"})
    @DisplayName("Valid company registration / CIN numbers pass")
    void legitCompanyReg_pass(String reg) {
        assertThat(validator.validate(ownerWithReg(reg))).isEmpty();
    }

    // ── Negative cases ──────────────────────────────────────────────────────

    @ParameterizedTest
    @ValueSource(strings = {"City123!@#", "Pune123", "###", "12345", "Mumbai!"})
    @DisplayName("City with digits or symbols is rejected with CITY_MESSAGE")
    void garbageCity_fails(String city) {
        assertThat(validator.validate(billboard("Prime Unipole", city, "Maharashtra", "50k/day")))
                .anyMatch(v -> v.getPropertyPath().toString().equals("city")
                        && v.getMessage().equals(ValidationPatterns.CITY_MESSAGE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"State123", "Maha@rashtra", "999"})
    @DisplayName("State with digits or symbols is rejected with STATE_MESSAGE")
    void garbageState_fails(String state) {
        assertThat(validator.validate(billboard("Prime Unipole", "Pune", state, "50k/day")))
                .anyMatch(v -> v.getPropertyPath().toString().equals("state")
                        && v.getMessage().equals(ValidationPatterns.STATE_MESSAGE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"!@#$%", "***", "<<<>>>", "===="})
    @DisplayName("All-symbol billboard name is rejected with DISPLAY_NAME_MESSAGE")
    void garbageName_fails(String name) {
        assertThat(validator.validate(billboard(name, "Pune", "Maharashtra", "50k/day")))
                .anyMatch(v -> v.getPropertyPath().toString().equals("name")
                        && v.getMessage().equals(ValidationPatterns.DISPLAY_NAME_MESSAGE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"lots!!!", "@home", "#$%"})
    @DisplayName("Footfall with disallowed symbols is rejected with FOOTFALL_MESSAGE")
    void garbageFootfall_fails(String footfall) {
        assertThat(validator.validate(billboard("Prime Unipole", "Pune", "Maharashtra", footfall)))
                .anyMatch(v -> v.getPropertyPath().toString().equals("footfall")
                        && v.getMessage().equals(ValidationPatterns.FOOTFALL_MESSAGE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"John123", "R@jesh", "Ravi99"})
    @DisplayName("Owner first name with digits or symbols is rejected")
    void garbageFirstName_fails(String firstName) {
        assertThat(validator.validate(owner(firstName, "Patel", "Patel Hoardings")))
                .anyMatch(v -> v.getPropertyPath().toString().equals("firstName")
                        && v.getMessage().equals(ValidationPatterns.PERSON_NAME_MESSAGE));
    }

    @Test
    @DisplayName("Owner company name made only of symbols is rejected")
    void garbageCompanyName_fails() {
        assertThat(validator.validate(owner("Rajesh", "Patel", "@#$%^")))
                .anyMatch(v -> v.getPropertyPath().toString().equals("companyName")
                        && v.getMessage().equals(ValidationPatterns.DISPLAY_NAME_MESSAGE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"!@#$", "123", "has space 1", "waytoolongregistrationnumber12345"})
    @DisplayName("Company registration number with bad characters or length is rejected")
    void garbageCompanyReg_fails(String reg) {
        assertThat(validator.validate(ownerWithReg(reg)))
                .anyMatch(v -> v.getPropertyPath().toString().equals("companyRegNumber")
                        && v.getMessage().equals(ValidationPatterns.COMPANY_REG_MESSAGE));
    }

    @Test
    @DisplayName("Owner profile update: present garbage company registration number fails")
    void profileUpdate_garbageCompanyReg_fails() {
        OwnerProfileUpdateRequest badReg = new OwnerProfileUpdateRequest(
                null, null, null, null, null, "!@#$", null, null, null, null, null, null);
        assertThat(validator.validate(badReg))
                .anyMatch(v -> v.getPropertyPath().toString().equals("companyRegNumber")
                        && v.getMessage().equals(ValidationPatterns.COMPANY_REG_MESSAGE));
    }

    @Test
    @DisplayName("Same format rules apply to the owner listing create DTO")
    void createListing_garbageCity_fails() {
        assertThat(validator.validate(createListing("Prime Unipole", "City123!@#", "Maharashtra", "50k/day")))
                .anyMatch(v -> v.getPropertyPath().toString().equals("city")
                        && v.getMessage().equals(ValidationPatterns.CITY_MESSAGE));
    }

    // ── PATCH DTOs: null means "unchanged", present value must be valid ────────

    @Test
    @DisplayName("Billboard update: null fields pass; a present garbage city fails")
    void updateListing_nullPasses_garbageCityFails() {
        BillboardListingUpdateRequest allNull = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null);
        assertThat(validator.validate(allNull)).isEmpty();

        BillboardListingUpdateRequest badCity = new BillboardListingUpdateRequest(
                null, null, null, null, "City123", null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null);
        assertThat(validator.validate(badCity))
                .anyMatch(v -> v.getPropertyPath().toString().equals("city")
                        && v.getMessage().equals(ValidationPatterns.CITY_MESSAGE));
    }

    @Test
    @DisplayName("Owner profile update: present garbage city fails, blank clear-able fields pass")
    void profileUpdate_garbageCityFails() {
        OwnerProfileUpdateRequest badCity = new OwnerProfileUpdateRequest(
                null, null, null, null, null, null, null, null, null, "City123!@#", null, null);
        assertThat(validator.validate(badCity))
                .anyMatch(v -> v.getPropertyPath().toString().equals("city")
                        && v.getMessage().equals(ValidationPatterns.CITY_MESSAGE));
    }
}
