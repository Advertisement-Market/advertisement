package com.theadbasket.backend.owner.dto;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.owner.OwnerProfile;
import com.theadbasket.backend.user.User;

/**
 * Full owner profile view combining {@link User} identity, {@link OwnerProfile} company data and
 * the linked {@link Address}. {@code email} and {@code gstNumber} are read-only (guarded) fields.
 */
public record OwnerProfileResponse(
        String firstName,
        String lastName,
        String email,
        String phone,
        String companyName,
        String companyPhone,
        String gstNumber,
        String companyRegNumber,
        String addressLine1,
        String addressLine2,
        String landmark,
        String city,
        String state,
        String pincode) {

    public static OwnerProfileResponse from(OwnerProfile profile) {
        User user = profile.getUser();
        Address address = profile.getAddress();
        return new OwnerProfileResponse(
                user.getFirstName(),
                user.getLastName(),
                user.getEmail(),
                user.getPhone(),
                profile.getCompanyName(),
                profile.getCompanyPhone(),
                profile.getGstNumber(),
                profile.getCompanyRegNumber(),
                address.getLine1(),
                address.getLine2(),
                address.getLandmark(),
                address.getCity(),
                address.getState(),
                address.getPincode());
    }
}
