package com.theadbasket.backend.registration.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;

import com.theadbasket.backend.common.validation.RequiredOtherTextValidator;
import com.theadbasket.backend.lov.LovService;
import com.theadbasket.backend.owner.dto.BillboardListingCreateRequest;
import com.theadbasket.backend.owner.dto.BillboardListingUpdateRequest;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorFactory;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

class BillboardDimensionsValidationTest {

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

    private BillboardListingRequest regRequest(BigDecimal widthFt, BigDecimal heightFt, BigDecimal groundHeightFt) {
        return new BillboardListingRequest(
                "Prime Unipole", "Highway Road", null, null, "Pune", "Maharashtra", "411001",
                "Unipole", null, widthFt, heightFt, groundHeightFt,
                "North", "Highway", null, "Commuters", null, "50k/day",
                BigDecimal.valueOf(100000), 1, "MONTHS", "10% off"
        );
    }

    private BillboardListingCreateRequest createRequest(BigDecimal widthFt, BigDecimal heightFt, BigDecimal groundHeightFt) {
        return new BillboardListingCreateRequest(
                "Prime Unipole", "Highway Road", null, null, "Pune", "Maharashtra", "411001",
                "Unipole", null, widthFt, heightFt, groundHeightFt,
                "North", "Highway", null, "Commuters", null, "50k/day",
                BigDecimal.valueOf(100000), 1, "MONTHS", "10% off",
                List.of(), List.of()
        );
    }

    private BillboardListingUpdateRequest updateRequest(BigDecimal widthFt, BigDecimal heightFt, BigDecimal groundHeightFt) {
        return new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null, null, null,
                widthFt, heightFt, groundHeightFt,
                null, null, null, null, null, null, null, null, null, null
        );
    }

    @Test
    @DisplayName("BillboardListingRequest accepts boundary values and rejects out-of-range dimensions")
    void registrationRequest_enforcesDimensionBounds() {
        assertThat(validator.validate(regRequest(BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO))).isEmpty();
        assertThat(validator.validate(regRequest(BigDecimal.valueOf(200), BigDecimal.valueOf(100), BigDecimal.valueOf(300)))).isEmpty();

        Set<ConstraintViolation<BillboardListingRequest>> widthLow =
                validator.validate(regRequest(new BigDecimal("0.99"), BigDecimal.TEN, BigDecimal.TEN));
        assertThat(widthLow).extracting(ConstraintViolation::getMessage)
                .containsExactly("Width must be at least 1 ft.");

        Set<ConstraintViolation<BillboardListingRequest>> widthHigh =
                validator.validate(regRequest(new BigDecimal("200.01"), BigDecimal.TEN, BigDecimal.TEN));
        assertThat(widthHigh).extracting(ConstraintViolation::getMessage)
                .containsExactly("Width cannot exceed 200 ft.");

        Set<ConstraintViolation<BillboardListingRequest>> heightLow =
                validator.validate(regRequest(BigDecimal.TEN, BigDecimal.ZERO, BigDecimal.TEN));
        assertThat(heightLow).extracting(ConstraintViolation::getMessage)
                .containsExactly("Height must be at least 1 ft.");

        Set<ConstraintViolation<BillboardListingRequest>> heightHigh =
                validator.validate(regRequest(BigDecimal.TEN, new BigDecimal("100.01"), BigDecimal.TEN));
        assertThat(heightHigh).extracting(ConstraintViolation::getMessage)
                .containsExactly("Height cannot exceed 100 ft.");

        Set<ConstraintViolation<BillboardListingRequest>> groundLow =
                validator.validate(regRequest(BigDecimal.TEN, BigDecimal.TEN, new BigDecimal("-1")));
        assertThat(groundLow).extracting(ConstraintViolation::getMessage)
                .containsExactly("Ground height cannot be negative.");

        Set<ConstraintViolation<BillboardListingRequest>> groundHigh =
                validator.validate(regRequest(BigDecimal.TEN, BigDecimal.TEN, new BigDecimal("300.01")));
        assertThat(groundHigh).extracting(ConstraintViolation::getMessage)
                .containsExactly("Ground height must be at most 300 ft.");
    }

    @Test
    @DisplayName("BillboardListingCreateRequest and UpdateRequest enforce the same dimension bounds")
    void createAndUpdateRequests_enforceDimensionBounds() {
        assertThat(validator.validate(createRequest(BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ZERO))).isEmpty();
        assertThat(validator.validate(createRequest(BigDecimal.valueOf(200), BigDecimal.valueOf(100), BigDecimal.valueOf(300)))).isEmpty();
        assertThat(validator.validate(updateRequest(null, null, null))).isEmpty();

        assertThat(validator.validate(createRequest(BigDecimal.ZERO, BigDecimal.TEN, BigDecimal.TEN)))
                .extracting(ConstraintViolation::getMessage)
                .containsExactly("Width must be at least 1 ft.");
        assertThat(validator.validate(createRequest(BigDecimal.valueOf(201), BigDecimal.TEN, BigDecimal.TEN)))
                .extracting(ConstraintViolation::getMessage)
                .containsExactly("Width cannot exceed 200 ft.");
        assertThat(validator.validate(createRequest(BigDecimal.TEN, BigDecimal.valueOf(101), BigDecimal.TEN)))
                .extracting(ConstraintViolation::getMessage)
                .containsExactly("Height cannot exceed 100 ft.");

        assertThat(validator.validate(updateRequest(BigDecimal.ZERO, null, null)))
                .extracting(ConstraintViolation::getMessage)
                .containsExactly("Width must be at least 1 ft.");
        assertThat(validator.validate(updateRequest(null, BigDecimal.valueOf(101), null)))
                .extracting(ConstraintViolation::getMessage)
                .containsExactly("Height cannot exceed 100 ft.");
    }
}
