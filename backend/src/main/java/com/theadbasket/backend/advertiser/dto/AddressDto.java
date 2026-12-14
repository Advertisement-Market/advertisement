package com.theadbasket.backend.advertiser.dto;

import com.theadbasket.backend.common.address.Address;

/**
 * Address details returned inside {@link AdvertiserProfileResponse}.
 */
public record AddressDto(
        String line1,
        String line2,
        String landmark,
        String city,
        String state,
        String pincode) {

    public static AddressDto from(Address address) {
        if (address == null) {
            return null;
        }
        return new AddressDto(
                address.getLine1(),
                address.getLine2(),
                address.getLandmark(),
                address.getCity(),
                address.getState(),
                address.getPincode());
    }
}
