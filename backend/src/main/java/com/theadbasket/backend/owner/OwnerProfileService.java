package com.theadbasket.backend.owner;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Consumer;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.owner.dto.OwnerNotificationPreferenceDto;
import com.theadbasket.backend.owner.dto.OwnerProfileResponse;
import com.theadbasket.backend.owner.dto.OwnerProfileUpdateRequest;
import com.theadbasket.backend.user.User;

/**
 * Reads and updates the signed-in owner's profile (identity + company + address) and notification
 * preferences for the Owner Portal Profile page.
 *
 * <p>Profile fields backed by NOT NULL columns are only overwritten when present and non-blank;
 * {@code email} and {@code gstNumber} are never mutated here. Notification preferences are read
 * with an in-memory default (no row is written on GET) and upserted on update, so concurrent reads
 * cannot race on the {@code uq_owner_notif_prefs} unique constraint.
 */
@Service
public class OwnerProfileService {

    private final OwnerProfileRepository ownerProfileRepository;
    private final OwnerNotificationPreferenceRepository preferenceRepository;

    public OwnerProfileService(OwnerProfileRepository ownerProfileRepository,
            OwnerNotificationPreferenceRepository preferenceRepository) {
        this.ownerProfileRepository = ownerProfileRepository;
        this.preferenceRepository = preferenceRepository;
    }

    @Transactional(readOnly = true)
    public OwnerProfileResponse getProfile(Long userId) {
        return OwnerProfileResponse.from(loadProfile(userId));
    }

    @Transactional
    public OwnerProfileResponse updateProfile(Long userId, OwnerProfileUpdateRequest req) {
        OwnerProfile profile = loadProfile(userId);
        User user = profile.getUser();
        Address address = profile.getAddress();

        // Reject a blank value for any NOT NULL-backed field before mutating anything.
        Map<String, String> errors = new LinkedHashMap<>();
        requireNonBlank(req.firstName(), "firstName", "First name", errors);
        requireNonBlank(req.companyName(), "companyName", "Company name", errors);
        requireNonBlank(req.addressLine1(), "addressLine1", "Address line 1", errors);
        requireNonBlank(req.city(), "city", "City", errors);
        requireNonBlank(req.state(), "state", "State", errors);
        requireNonBlank(req.pincode(), "pincode", "PIN code", errors);
        if (!errors.isEmpty()) {
            throw BadRequestException.forFieldErrors(ErrorCode.VALIDATION_FAILED, errors);
        }

        // Required fields: set only when present (null keeps the existing value).
        setIfPresent(req.firstName(), user::setFirstName);
        setIfPresent(req.companyName(), profile::setCompanyName);
        setIfPresent(req.addressLine1(), address::setLine1);
        setIfPresent(req.city(), address::setCity);
        setIfPresent(req.state(), address::setState);
        setIfPresent(req.pincode(), address::setPincode);

        // Optional fields: present-and-blank clears the column to null.
        setOptional(req.lastName(), user::setLastName);
        setOptional(req.phone(), user::setPhone);
        setOptional(req.companyPhone(), profile::setCompanyPhone);
        setOptional(req.companyRegNumber(), profile::setCompanyRegNumber);
        setOptional(req.addressLine2(), address::setLine2);
        setOptional(req.landmark(), address::setLandmark);

        // Managed entities flush on commit (profile cascades the address); no explicit save needed.
        return OwnerProfileResponse.from(profile);
    }

    @Transactional(readOnly = true)
    public OwnerNotificationPreferenceDto getNotificationPreferences(Long userId) {
        return preferenceRepository.findByOwnerUserId(userId)
                .map(OwnerNotificationPreferenceDto::from)
                .orElseGet(OwnerNotificationPreferenceDto::defaults);
    }

    @Transactional
    public OwnerNotificationPreferenceDto updateNotificationPreferences(
            Long userId, OwnerNotificationPreferenceDto req) {
        OwnerNotificationPreference pref = preferenceRepository.findByOwnerUserId(userId)
                .orElseGet(() -> {
                    OwnerNotificationPreference created = new OwnerNotificationPreference();
                    created.setOwner(loadProfile(userId));
                    return created;
                });
        pref.setNewQuoteRequests(req.newQuoteRequests());
        pref.setTenderBoardMatches(req.tenderBoardMatches());
        pref.setPaymentConfirmations(req.paymentConfirmations());
        pref.setWeeklyDigest(req.weeklyDigest());
        return OwnerNotificationPreferenceDto.from(preferenceRepository.save(pref));
    }

    private OwnerProfile loadProfile(Long userId) {
        return ownerProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.OWNER_PROFILE_NOT_FOUND));
    }

    private static void requireNonBlank(String value, String field, String label,
            Map<String, String> errors) {
        if (value != null && value.trim().isEmpty()) {
            errors.put(field, label + " cannot be blank.");
        }
    }

    private static void setIfPresent(String value, Consumer<String> setter) {
        if (value != null) {
            setter.accept(value.trim());
        }
    }

    private static void setOptional(String value, Consumer<String> setter) {
        if (value != null) {
            String trimmed = value.trim();
            setter.accept(trimmed.isEmpty() ? null : trimmed);
        }
    }
}
