package com.theadbasket.backend.owner;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.hamcrest.Matchers.nullValue;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.theadbasket.backend.availability.dto.AvailabilityRangeRequest;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.common.address.AddressRepository;
import com.theadbasket.backend.common.validation.ValidationPatterns;
import com.theadbasket.backend.lov.AudienceType;
import com.theadbasket.backend.lov.BillboardType;
import com.theadbasket.backend.lov.BookingDurationUnit;
import com.theadbasket.backend.lov.FacingDirection;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.notification.Notification;
import com.theadbasket.backend.notification.NotificationCategory;
import com.theadbasket.backend.notification.NotificationRepository;
import com.theadbasket.backend.notification.NotificationTone;
import com.theadbasket.backend.owner.dto.BillboardListingCreateRequest;
import com.theadbasket.backend.owner.dto.BillboardListingUpdateRequest;
import com.theadbasket.backend.security.JwtService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class OwnerListingControllerTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private BillboardListingRepository billboardListingRepository;

    @Autowired
    private AddressRepository addressRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private JwtService jwtService;

    private User owner1;
    private User owner2;
    private User advertiser;
    private String owner1Token;
    private String advertiserToken;

    @BeforeEach
    @SuppressWarnings("unused")
    void setUp() {
        owner1 = userRepository.save(new User("Vikram", "Kumar", "owner1.listings@example.com", "pass", "9876543210", Role.OWNER));
        owner2 = userRepository.save(new User("Rajesh", "Sharma", "owner2.listings@example.com", "pass", "9876543211", Role.OWNER));
        advertiser = userRepository.save(new User("Amit", "Patel", "advertiser.listings@example.com", "pass", "9876543212", Role.ADVERTISER));

        owner1Token = jwtService.generateAccessToken(owner1);
        advertiserToken = jwtService.generateAccessToken(advertiser);
    }

    private BillboardListing createListing(User user, String name) {
        Address address = Address.of("100 Bandra West", "Hill Road", "Near Station", "Mumbai", "Maharashtra", "400050");
        BillboardListing listing = new BillboardListing();
        listing.setUser(user);
        listing.setName(name);
        listing.setAddress(address);
        listing.setType(BillboardType.LED_DIGITAL);
        listing.setWidthFt(new BigDecimal("40.00"));
        listing.setHeightFt(new BigDecimal("20.00"));
        listing.setFacing(FacingDirection.NORTH);
        listing.setTrafficType(TrafficType.CITY_URBAN);
        listing.setAudienceType(AudienceType.COMMUTERS);
        listing.setStartPrice(new BigDecimal("350000.00"));
        listing.setMinBookingValue(1);
        listing.setMinBookingUnit(BookingDurationUnit.MONTHS);
        listing.setMinBookingDays(30);
        return billboardListingRepository.save(listing);
    }

    @Test
    @DisplayName("GET /api/owner/listings unauthenticated returns 401")
    void getListings_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/owner/listings"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/owner/listings with non-OWNER role returns 403")
    void getListings_nonOwnerRole_returns403() throws Exception {
        mockMvc.perform(get("/api/owner/listings")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/owner/listings returns owner listings ordered by createdAt desc")
    void getListings_authenticatedOwner_returnsListings() throws Exception {
        createListing(owner1, "Listing 1");
        createListing(owner1, "Listing 2");
        createListing(owner2, "Other Owner Listing");

        mockMvc.perform(get("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").exists())
                .andExpect(jsonPath("$[0].addressLine1").value("100 Bandra West"))
                .andExpect(jsonPath("$[0].city").value("Mumbai"))
                .andExpect(jsonPath("$[0].minBookingValue").value(1))
                .andExpect(jsonPath("$[0].minBookingUnit").value("MONTHS"));
    }

    @Test
    @DisplayName("GET /api/owner/listings/{id} returns listing detail")
    void getListing_ownedListing_returns200() throws Exception {
        BillboardListing listing = createListing(owner1, "Bandra Prime Screen");

        mockMvc.perform(get("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(listing.getId()))
                .andExpect(jsonPath("$.name").value("Bandra Prime Screen"))
                .andExpect(jsonPath("$.pincode").value("400050"))
                .andExpect(jsonPath("$.type").value("LED_DIGITAL"));
    }

    @Test
    @DisplayName("GET /api/owner/listings/{id} for another owner's listing returns 404")
    void getListing_otherOwnerListing_returns404() throws Exception {
        BillboardListing listing = createListing(owner2, "Other Owner Listing");

        mockMvc.perform(get("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("BILLBOARD_NOT_FOUND"));
    }

    @Test
    @DisplayName("POST /api/owner/listings with valid data creates listing and returns 201")
    void createListing_validRequest_returns201() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Powai IT Park LED",
                "Central Avenue",
                "Building 4",
                "Hiranandani",
                "Mumbai",
                "Maharashtra",
                "400076",
                "LED Digital",
                null,
                new BigDecimal("35.00"),
                new BigDecimal("18.00"),
                new BigDecimal("8.00"),
                "East",
                "City / Urban",
                null,
                "Commuters",
                null,
                "40,000/day",
                new BigDecimal("220000.00"),
                1,
                "Months",
                "10% off for 3+ months"
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.name").value("Powai IT Park LED"))
                .andExpect(jsonPath("$.addressLine1").value("Central Avenue"))
                .andExpect(jsonPath("$.city").value("Mumbai"))
                .andExpect(jsonPath("$.pincode").value("400076"))
                .andExpect(jsonPath("$.type").value("LED_DIGITAL"))
                .andExpect(jsonPath("$.minBookingValue").value(1))
                .andExpect(jsonPath("$.minBookingUnit").value("MONTHS"))
                .andExpect(jsonPath("$.minBookingDays").value(30));

        List<Notification> notifs = notificationRepository.findTop50ByUserIdOrderByCreatedTsDesc(owner1.getId());
        assertThat(notifs).isNotEmpty();
        Notification latest = notifs.get(0);
        assertThat(latest.getTitle()).isEqualTo("New Billboard Listed");
        assertThat(latest.getMessage()).contains("Powai IT Park LED");
        assertThat(latest.getCategory()).isEqualTo(NotificationCategory.ONBOARDING);
        assertThat(latest.getTone()).isEqualTo(NotificationTone.TEAL);
        assertThat(latest.getTargetUrl()).isEqualTo("/owners/dashboard?tab=listings");
        assertThat(latest.isRead()).isFalse();
    }

    @Test
    @DisplayName("POST /api/owner/listings with invalid pincode returns 400 VALIDATION_FAILED")
    void createListing_invalidPincode_returns400() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Invalid Pin Listing",
                "Central Avenue",
                null,
                null,
                "Mumbai",
                "Maharashtra",
                "123", // invalid
                "LED Digital",
                null,
                new BigDecimal("35.00"),
                new BigDecimal("18.00"),
                null,
                "East",
                "City / Urban",
                null,
                "Commuters",
                null,
                null,
                new BigDecimal("220000.00"),
                1,
                "Months",
                null
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.pincode").value(ValidationPatterns.PINCODE_MESSAGE));
    }

    @Test
    @DisplayName("POST /api/owner/listings with leading-zero pincode (012345) returns 400 VALIDATION_FAILED")
    void createListing_leadingZeroPincode_returns400() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Invalid Pin Listing",
                "Central Avenue",
                null,
                null,
                "Mumbai",
                "Maharashtra",
                "012345", // leading zero
                "LED Digital",
                null,
                new BigDecimal("35.00"),
                new BigDecimal("18.00"),
                null,
                "East",
                "City / Urban",
                null,
                "Commuters",
                null,
                null,
                new BigDecimal("220000.00"),
                1,
                "Months",
                null
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.pincode").value(ValidationPatterns.PINCODE_MESSAGE));
    }

    @Test
    @DisplayName("POST /api/owner/listings with minBookingValue = 1000 succeeds at upper boundary")
    void createListing_minBookingValueBoundary1000_returns201() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Powai IT Park LED Boundary",
                "Central Avenue",
                "Building 4",
                "Hiranandani",
                "Mumbai",
                "Maharashtra",
                "400076",
                "LED Digital",
                null,
                new BigDecimal("35.00"),
                new BigDecimal("18.00"),
                new BigDecimal("8.00"),
                "East",
                "City / Urban",
                null,
                "Commuters",
                null,
                "40,000/day",
                new BigDecimal("220000.00"),
                1000,
                "Months",
                null
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.minBookingValue").value(1000))
                .andExpect(jsonPath("$.minBookingDays").value(30000));
    }

    @Test
    @DisplayName("POST /api/owner/listings with minBookingValue = 1001 returns 400 VALIDATION_FAILED")
    void createListing_minBookingValueExceeds1000_returns400() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Powai IT Park LED Too Large",
                "Central Avenue",
                "Building 4",
                "Hiranandani",
                "Mumbai",
                "Maharashtra",
                "400076",
                "LED Digital",
                null,
                new BigDecimal("35.00"),
                new BigDecimal("18.00"),
                new BigDecimal("8.00"),
                "East",
                "City / Urban",
                null,
                "Commuters",
                null,
                "40,000/day",
                new BigDecimal("220000.00"),
                1001,
                "Months",
                null
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.minBookingValue").value("Minimum booking duration is too large."));
    }

    @Test
    @DisplayName("POST /api/owner/listings with all three OTHER fields lacking companion text returns 400 with all three fieldErrors")
    void createListing_allThreeOtherFieldsMissingCompanionText_returns400WithAllFieldErrors() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Triple Other Billboard",
                "Central Avenue",
                null,
                null,
                "Mumbai",
                "Maharashtra",
                "400076",
                "OTHER",
                null,
                new BigDecimal("35.00"),
                new BigDecimal("18.00"),
                null,
                "East",
                "OTHER",
                "   ", // whitespace only
                "OTHER",
                "",    // empty string
                null,
                new BigDecimal("220000.00"),
                1,
                "Months",
                null
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.typeOther").exists())
                .andExpect(jsonPath("$.fieldErrors.trafficTypeOther").exists())
                .andExpect(jsonPath("$.fieldErrors.audienceTypeOther").exists());
    }

    @Test
    @DisplayName("POST /api/owner/listings with type=OTHER and valid companion text succeeds (201)")
    void createListing_typeOtherWithValidCompanionText_returns201() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Skywalk Prime",
                "Western Express Highway",
                null,
                "Near Airport Junction",
                "Mumbai",
                "Maharashtra",
                "400099",
                "OTHER",
                "Skywalk Gantry",
                new BigDecimal("40.00"),
                new BigDecimal("20.00"),
                new BigDecimal("15.00"),
                "North",
                "City / Urban",
                null,
                "Commuters",
                null,
                "80,000/day",
                new BigDecimal("350000.00"),
                1,
                "Months",
                null
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("OTHER"))
                .andExpect(jsonPath("$.typeOther").value("Skywalk Gantry"));
    }

    @Test
    @DisplayName("POST /api/owner/listings with unparseable type returns 400 INVALID_BILLBOARD_TYPE rather than companion text error")
    void createListing_unparseableType_returnsInvalidBillboardTypeError() throws Exception {
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Invalid Type Billboard",
                "Central Avenue",
                null,
                null,
                "Mumbai",
                "Maharashtra",
                "400076",
                "GARBAGE_TYPE",
                null,
                new BigDecimal("35.00"),
                new BigDecimal("18.00"),
                null,
                "East",
                "City / Urban",
                null,
                "Commuters",
                null,
                null,
                new BigDecimal("220000.00"),
                1,
                "Months",
                null
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_BILLBOARD_TYPE"))
                .andExpect(jsonPath("$.fieldErrors.typeOther").doesNotExist());
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} partially updates listing")
    void updateListing_validPartialUpdate_returns200() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Name");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                "Updated Unipole Name",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                new BigDecimal("500000.00"),
                null,
                null,
                "Special festive discount"
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(listing.getId()))
                .andExpect(jsonPath("$.name").value("Updated Unipole Name"))
                .andExpect(jsonPath("$.startPrice").value(500000.00))
                .andExpect(jsonPath("$.discountNote").value("Special festive discount"))
                // Untouched fields unchanged:
                .andExpect(jsonPath("$.type").value("LED_DIGITAL"))
                .andExpect(jsonPath("$.addressLine1").value("100 Bandra West"));
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} with blank name returns 400 VALIDATION_FAILED")
    void updateListing_blankName_returns400() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Name");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                "   ",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.name").exists());
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} with minBookingValue = 1000 succeeds at upper boundary")
    void updateListing_minBookingValueBoundary1000_returns200() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Name");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null,
                1000, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.minBookingValue").value(1000))
                .andExpect(jsonPath("$.minBookingDays").value(30000));
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} with minBookingValue = 1001 returns 400 VALIDATION_FAILED")
    void updateListing_minBookingValueExceeds1000_returns400() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Name");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null,
                1001, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.minBookingValue").value("Minimum booking duration is too large."));
    }

    @Test
    @DisplayName("DELETE /api/owner/listings/{id} deletes listing and cascades to Address with zero orphans")
    void deleteListing_ownListing_deletesListingAndAddress() throws Exception {
        // Owner must keep at least one listing, so start with two and delete one.
        BillboardListing keeper = createListing(owner1, "Listing To Keep");
        BillboardListing listing = createListing(owner1, "Listing To Delete");
        Long listingId = listing.getId();
        Long addressId = listing.getAddress().getId();

        mockMvc.perform(delete("/api/owner/listings/" + listingId)
                        .header("Authorization", "Bearer " + owner1Token))
                .andExpect(status().isNoContent());

        assertThat(billboardListingRepository.findById(listingId)).isEmpty();
        assertThat(addressRepository.findById(addressId)).isEmpty();
        assertThat(billboardListingRepository.findById(keeper.getId())).isPresent();
    }

    @Test
    @DisplayName("DELETE /api/owner/listings/{id} blocks deleting the owner's only remaining listing")
    void deleteListing_lastListing_returns400AndKeepsListing() throws Exception {
        BillboardListing only = createListing(owner1, "Only Listing");

        mockMvc.perform(delete("/api/owner/listings/" + only.getId())
                        .header("Authorization", "Bearer " + owner1Token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("LISTING_MIN_REQUIRED"));

        assertThat(billboardListingRepository.findById(only.getId())).isPresent();
    }

    @Test
    @DisplayName("DELETE /api/owner/listings/{id} on other owner's listing returns 404")
    void deleteListing_otherOwnerListing_returns404() throws Exception {
        BillboardListing listing = createListing(owner2, "Other Owner Listing");

        mockMvc.perform(delete("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("BILLBOARD_NOT_FOUND"));

        assertThat(billboardListingRepository.findById(listing.getId())).isPresent();
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} resending type=OTHER preserves existing typeOther (wipe bug guard)")
    void updateListing_resendingOtherType_preservesExistingCompanionText() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Name");
        listing.setType(BillboardType.OTHER);
        listing.setTypeOther("Skywalk");
        listing = billboardListingRepository.save(listing);

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "OTHER", null,
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("OTHER"))
                .andExpect(jsonPath("$.typeOther").value("Skywalk"));

        BillboardListing reloaded = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(reloaded.getType()).isEqualTo(BillboardType.OTHER);
        assertThat(reloaded.getTypeOther()).isEqualTo("Skywalk");
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} transitioning to OTHER without text returns 400 VALIDATION_FAILED")
    void updateListing_transitionToOtherWithoutText_returns400() throws Exception {
        BillboardListing listing = createListing(owner1, "Standard Listing"); // LED_DIGITAL

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "OTHER", null,
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.typeOther").value("A description is required when the selection is 'Other'."));
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} on legacy row with pincode=000000 succeeds and preserves pincode when omitted")
    void updateListing_legacyPincode000000_omittedOnPatch_preservesStoredValue() throws Exception {
        BillboardListing listing = createListing(owner1, "Legacy Pin Listing");
        Address legacyAddress = Address.of("100 Bandra West", null, null, "Mumbai", "Maharashtra", "000000");
        listing.setAddress(legacyAddress);
        listing = billboardListingRepository.save(listing);

        // Send PATCH omitting pincode (only updating startPrice)
        String patchJson = "{\"startPrice\": 450000.00}";

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(patchJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startPrice").value(450000.00))
                .andExpect(jsonPath("$.pincode").value("000000"));

        // Assert directly against the persisted entity in the real database
        BillboardListing updated = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(updated.getAddress().getPincode()).isEqualTo("000000");
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} explicitly sending pincode=000000 returns 400 VALIDATION_FAILED")
    void updateListing_pincode000000_explicitlySent_rejectsWith400() throws Exception {
        BillboardListing listing = createListing(owner1, "Valid Pin Listing");

        String patchJson = "{\"pincode\": \"000000\"}";

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(patchJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.pincode").value(ValidationPatterns.PINCODE_MESSAGE));
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} transitioning from OTHER to standard nulls typeOther")
    void updateListing_transitionFromOtherToStandard_nullsCompanionText() throws Exception {
        BillboardListing listing = createListing(owner1, "Other Listing");
        listing.setType(BillboardType.OTHER);
        listing.setTypeOther("Skywalk");
        listing = billboardListingRepository.save(listing);

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "STATIC_HOARDING", null,
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("STATIC_HOARDING"))
                .andExpect(jsonPath("$.typeOther").doesNotExist());

        BillboardListing reloaded = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(reloaded.getType()).isEqualTo(BillboardType.STATIC_HOARDING);
        assertThat(reloaded.getTypeOther()).isNull();
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} with typeOther on non-OTHER listing returns 200 and leaves typeOther null (intentional discard)")
    void updateListing_typeOtherOnNonOtherListing_discardsText() throws Exception {
        BillboardListing listing = createListing(owner1, "Standard Listing"); // LED_DIGITAL

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                null, "Spurious Text",
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("LED_DIGITAL"))
                .andExpect(jsonPath("$.typeOther").doesNotExist());

        BillboardListing reloaded = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(reloaded.getTypeOther()).isNull();
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} on legacy OTHER row with null text succeeds on unrelated field update")
    void updateListing_legacyOtherRow_succeedsOnUnrelatedUpdate() throws Exception {
        BillboardListing listing = createListing(owner1, "Legacy Row");
        listing.setType(BillboardType.OTHER);
        listing.setTypeOther(null); // legacy row with missing text
        listing = billboardListingRepository.save(listing);

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                null, null,
                null, null, null, null, null, null, null, null, null,
                new BigDecimal("420000.00"),
                null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startPrice").value(420000.00))
                .andExpect(jsonPath("$.type").value("OTHER"))
                .andExpect(jsonPath("$.typeOther").doesNotExist());
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} on legacy OTHER row resending type=OTHER returns 400 VALIDATION_FAILED")
    void updateListing_legacyOtherRow_resendingTypeRequiresDescription() throws Exception {
        BillboardListing listing = createListing(owner1, "Legacy Row");
        listing.setType(BillboardType.OTHER);
        listing.setTypeOther(null);
        listing = billboardListingRepository.save(listing);

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "OTHER", null,
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.typeOther").value("A description is required when the selection is 'Other'."));
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} with zero-width space companion text returns 400 VALIDATION_FAILED")
    void updateListing_zeroWidthSpaceText_returns400() throws Exception {
        BillboardListing listing = createListing(owner1, "Standard Listing");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "OTHER", "\u200B",
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.typeOther").exists());
    }

    @Test
    @DisplayName("Rejected PATCH leaves persisted entity completely unchanged in database (including name)")
    void updateListing_whenValidationFails_leavesEntityUnchanged() throws Exception {
        BillboardListing listing = createListing(owner1, "Original Untouched Name");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                "Mutated Name Should Roll Back", null, null, null, null, null, null,
                "OTHER", "   ",
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"));

        BillboardListing reloaded = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(reloaded.getName()).isEqualTo("Original Untouched Name");
        assertThat(reloaded.getType()).isEqualTo(BillboardType.LED_DIGITAL);
        assertThat(reloaded.getTypeOther()).isNull();
    }

    @Test
    @DisplayName("Simultaneous multi-field failures on PATCH return stable, deterministically ordered fieldErrors")
    void updateListing_multiFieldFailures_returnsStableOrderedFieldErrors() throws Exception {
        BillboardListing listing = createListing(owner1, "Listing");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "OTHER", null,
                null, null, null, null,
                "OTHER", null,
                "OTHER", null,
                null, null, null, null, null
        );

        String responseBody = mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andReturn().getResponse().getContentAsString();

        @SuppressWarnings("unchecked")
        Map<String, Object> map = objectMapper.readValue(responseBody, Map.class);
        @SuppressWarnings("unchecked")
        Map<String, String> fieldErrors = (Map<String, String>) map.get("fieldErrors");
        assertThat(fieldErrors).isNotNull();
        assertThat(fieldErrors.keySet()).containsExactly("typeOther", "trafficTypeOther", "audienceTypeOther");
    }

    @Test
    @DisplayName("Varargs BadRequestException returns original response shape without fieldErrors")
    void updateListing_unparseableLovCode_returnsOriginalShapeWithoutFieldErrors() throws Exception {
        BillboardListing listing = createListing(owner1, "Listing");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "INVALID_TYPE_CODE", null,
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_BILLBOARD_TYPE"))
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
    }

    @Test
    @DisplayName("PATCH /api/owner/listings/{id} with typeOther exceeding 120 characters returns 400 VALIDATION_FAILED via @Size")
    void updateListing_oversizedCompanionText_returns400ValidationFailed() throws Exception {
        BillboardListing listing = createListing(owner1, "Listing");
        String oversized = "A".repeat(121);

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null, null, null, null, null, null, null,
                "OTHER", oversized,
                null, null, null, null, null, null, null, null, null, null, null, null, null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.typeOther").exists());
    }

    @Test
    @DisplayName("PATCH clearing optional fields with empty string nulls database values and returns 200 OK")
    void updateListing_clearingOptionalFields_nullsValuesAndReturns200() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Listing");
        listing.setDiscountNote("10% off for 6+ months");
        listing.setFootfall("50,000/day");
        listing.getAddress().setLine2("Suite 400");
        listing.getAddress().setLandmark("Near Metro");
        billboardListingRepository.save(listing);

        // Send empty strings to clear the optional fields
        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                null,
                null,
                "", // addressLine2 -> clear
                "", // landmark -> clear
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                "", // footfall -> clear
                null,
                null,
                null,
                ""  // discountNote -> clear
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.discountNote").doesNotExist())
                .andExpect(jsonPath("$.footfall").doesNotExist());

        BillboardListing updated = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(updated.getDiscountNote()).isNull();
        assertThat(updated.getFootfall()).isNull();
        assertThat(updated.getAddress().getLine2()).isNull();
        assertThat(updated.getAddress().getLandmark()).isNull();
    }

    @Test
    @DisplayName("PATCH blanking required fields returns 400 VALIDATION_FAILED with field errors")
    void updateListing_blankingRequiredFields_returns400ValidationFailed() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Listing");

        // Blank name and addressLine1
        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                "   \u00A0  ", // blank name
                "   ",        // blank addressLine1
                null,
                null,
                "  ",         // blank city
                "  ",         // blank state
                "      ",     // blank pincode
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"));
    }

    @Test
    @DisplayName("PATCH persisting touched required fields with whitespace strips padding cleanly")
    void updateListing_persistingRequiredFieldsWithPadding_trimsCleanly() throws Exception {
        BillboardListing listing = createListing(owner1, "Old Name");

        BillboardListingUpdateRequest patchReq = new BillboardListingUpdateRequest(
                "  New Name  ",
                "123 Highway Ave  ",
                null,
                null,
                "Mumbai",
                "Maharashtra",
                "400001",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("New Name"))
                .andExpect(jsonPath("$.addressLine1").value("123 Highway Ave"));

        BillboardListing updated = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(updated.getName()).isEqualTo("New Name");
        assertThat(updated.getAddress().getLine1()).isEqualTo("123 Highway Ave");
    }

    @Test
    @DisplayName("PATCH with clearGroundHeight=true unsets groundHeightFt to null")
    void updateListing_clearGroundHeight_unsetsToNull() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Board");
        listing.setGroundHeightFt(new BigDecimal("15.00"));
        billboardListingRepository.save(listing);

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"clearGroundHeight\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groundHeightFt").value(nullValue()));

        BillboardListing updated = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(updated.getGroundHeightFt()).isNull();
    }

    @Test
    @DisplayName("PATCH with both clearGroundHeight=true and groundHeightFt rejects with 400")
    void updateListing_contradictoryGroundHeight_rejects() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Board");

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"clearGroundHeight\": true, \"groundHeightFt\": 15.0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.groundHeightConsistent")
                        .value("Ground height cannot be set and cleared in the same request."));
    }

    @Test
    @DisplayName("PATCH with groundHeightFt > 300 rejects with 400")
    void updateListing_groundHeightAbove300_rejects() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Board");

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"groundHeightFt\": 300.1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.groundHeightFt")
                        .value("Ground height must be at most 300 ft."));
    }

    @Test
    @DisplayName("PATCH with clearGroundHeight absent or null preserves existing ground height")
    void updateListing_clearGroundHeightAbsentOrNull_preservesExisting() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Board");
        listing.setGroundHeightFt(new BigDecimal("18.00"));
        billboardListingRepository.save(listing);

        // Key absent
        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"Updated Name 1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groundHeightFt").value(18.0));

        // Key present as null
        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"Updated Name 2\", \"clearGroundHeight\": null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groundHeightFt").value(18.0));
    }

    @Test
    @DisplayName("PATCH with clearGroundHeight=true and groundHeightFt key literally absent clears stored value to null")
    void updateListing_clearGroundHeightTrue_absentGroundHeightKey_clearsToNull() throws Exception {
        BillboardListing listing = createListing(owner1, "Initial Board for Clear");
        listing.setGroundHeightFt(new BigDecimal("22.50"));
        billboardListingRepository.save(listing);

        mockMvc.perform(patch("/api/owner/listings/" + listing.getId())
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"clearGroundHeight\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.groundHeightFt").value(nullValue()));

        BillboardListing updated = billboardListingRepository.findById(listing.getId()).orElseThrow();
        assertThat(updated.getGroundHeightFt()).isNull();
    }

    @Test
    @DisplayName("POST /api/owner/listings with blockedRanges persists OWNER_BLOCKED blocks returned by GET availability")
    void createListing_withBlockedRanges_persistsOwnerBlocks() throws Exception {
        LocalDate istToday = LocalDate.now(ZoneId.of("Asia/Kolkata"));
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Calendar Initialized Board",
                "Marine Drive",
                null,
                null,
                "Mumbai",
                "Maharashtra",
                "400020",
                "LED Digital",
                null,
                new BigDecimal("40.00"),
                new BigDecimal("20.00"),
                null,
                "North",
                "City / Urban",
                null,
                "Commuters",
                null,
                null,
                new BigDecimal("250000.00"),
                1,
                "Months",
                null,
                List.of(
                        new AvailabilityRangeRequest(istToday.plusDays(2), istToday.plusDays(4)),
                        new AvailabilityRangeRequest(istToday.plusDays(10), istToday.plusDays(10))
                )
        );

        String responseBody = mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode created = objectMapper.readTree(responseBody);
        long createdId = created.get("id").asLong();

        mockMvc.perform(get("/api/owner/listings/" + createdId + "/availability")
                        .header("Authorization", "Bearer " + owner1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blocks.length()").value(2))
                .andExpect(jsonPath("$.blocks[0].startDate").value(istToday.plusDays(2).toString()))
                .andExpect(jsonPath("$.blocks[0].endDate").value(istToday.plusDays(4).toString()))
                .andExpect(jsonPath("$.blocks[0].blockType").value("OWNER_BLOCKED"))
                .andExpect(jsonPath("$.blocks[1].startDate").value(istToday.plusDays(10).toString()))
                .andExpect(jsonPath("$.blocks[1].endDate").value(istToday.plusDays(10).toString()))
                .andExpect(jsonPath("$.blocks[1].blockType").value("OWNER_BLOCKED"));
    }

    @Test
    @DisplayName("POST /api/owner/listings with invalid blockedRanges (>730 days ahead) returns 400 and rolls back listing creation")
    void createListing_withTooFarBlockedRanges_returns400AndRollsBack() throws Exception {
        long beforeCount = billboardListingRepository.count();
        LocalDate istToday = LocalDate.now(ZoneId.of("Asia/Kolkata"));
        BillboardListingCreateRequest req = new BillboardListingCreateRequest(
                "Invalid Calendar Board",
                "Marine Drive",
                null,
                null,
                "Mumbai",
                "Maharashtra",
                "400020",
                "LED Digital",
                null,
                new BigDecimal("40.00"),
                new BigDecimal("20.00"),
                null,
                "North",
                "City / Urban",
                null,
                "Commuters",
                null,
                null,
                new BigDecimal("250000.00"),
                1,
                "Months",
                null,
                List.of(new AvailabilityRangeRequest(istToday.plusDays(731), istToday.plusDays(732)))
        );

        mockMvc.perform(post("/api/owner/listings")
                        .header("Authorization", "Bearer " + owner1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("AVAILABILITY_RANGE_TOO_LONG"));

        assertThat(TestTransaction.isFlaggedForRollback()).isTrue();
        TestTransaction.end();
        assertThat(billboardListingRepository.count()).isEqualTo(beforeCount);
    }
}
