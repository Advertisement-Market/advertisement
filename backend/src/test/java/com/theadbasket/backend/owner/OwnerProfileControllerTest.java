package com.theadbasket.backend.owner;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.security.JwtService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class OwnerProfileControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private OwnerProfileRepository ownerProfileRepository;

    @Autowired
    private OwnerNotificationPreferenceRepository preferenceRepository;

    @Autowired
    private JwtService jwtService;

    private String ownerToken;
    private String noProfileOwnerToken;
    private String advertiserToken;

    @BeforeEach
    @SuppressWarnings("unused")
    void setUp() {
        User owner = userRepository.save(
                new User("Anne", "Hathaway", "owner.profile@example.com", "pass", "9876543210", Role.OWNER));
        User noProfileOwner = userRepository.save(
                new User("No", "Profile", "owner.noprofile@example.com", "pass", "9876543211", Role.OWNER));
        User advertiser = userRepository.save(
                new User("Amit", "Patel", "advertiser.profile@example.com", "pass", "9876543212", Role.ADVERTISER));

        OwnerProfile profile = new OwnerProfile();
        profile.setUser(owner);
        profile.setCompanyName("Apex Media Ltd");
        profile.setCompanyPhone("9820011223");
        profile.setGstNumber("27AAPFU0939F1Z5");
        profile.setCompanyRegNumber("U74999MH2020PTC000001");
        profile.setAddress(Address.of("Plot 10, BKC", null, null, "Mumbai", "Maharashtra", "400051"));
        ownerProfileRepository.save(profile);

        ownerToken = jwtService.generateAccessToken(owner);
        noProfileOwnerToken = jwtService.generateAccessToken(noProfileOwner);
        advertiserToken = jwtService.generateAccessToken(advertiser);
    }

    // ---- GET /api/owner/profile ----

    @Test
    @DisplayName("GET /api/owner/profile unauthenticated returns 401")
    void getProfile_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/owner/profile"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /api/owner/profile with non-OWNER role returns 403")
    void getProfile_nonOwner_returns403() throws Exception {
        mockMvc.perform(get("/api/owner/profile")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("GET /api/owner/profile returns combined user, company and address data")
    void getProfile_owner_returnsProfile() throws Exception {
        mockMvc.perform(get("/api/owner/profile")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Anne"))
                .andExpect(jsonPath("$.lastName").value("Hathaway"))
                .andExpect(jsonPath("$.email").value("owner.profile@example.com"))
                .andExpect(jsonPath("$.phone").value("9876543210"))
                .andExpect(jsonPath("$.companyName").value("Apex Media Ltd"))
                .andExpect(jsonPath("$.companyPhone").value("9820011223"))
                .andExpect(jsonPath("$.gstNumber").value("27AAPFU0939F1Z5"))
                .andExpect(jsonPath("$.companyRegNumber").value("U74999MH2020PTC000001"))
                .andExpect(jsonPath("$.addressLine1").value("Plot 10, BKC"))
                .andExpect(jsonPath("$.city").value("Mumbai"))
                .andExpect(jsonPath("$.state").value("Maharashtra"))
                .andExpect(jsonPath("$.pincode").value("400051"));
    }

    @Test
    @DisplayName("GET /api/owner/profile returns 404 when the owner has no profile row")
    void getProfile_noProfile_returns404() throws Exception {
        mockMvc.perform(get("/api/owner/profile")
                        .header("Authorization", "Bearer " + noProfileOwnerToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("OWNER_PROFILE_NOT_FOUND"));
    }

    // ---- PATCH /api/owner/profile ----

    @Test
    @DisplayName("PATCH /api/owner/profile updates editable fields and persists them")
    void patchProfile_updatesEditableFields() throws Exception {
        String body = """
                {"firstName":"Annie","phone":"9999988888","companyName":"Apex Outdoor Advertising","city":"Pune"}
                """;
        mockMvc.perform(patch("/api/owner/profile")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Annie"))
                .andExpect(jsonPath("$.phone").value("9999988888"))
                .andExpect(jsonPath("$.companyName").value("Apex Outdoor Advertising"))
                .andExpect(jsonPath("$.city").value("Pune"))
                .andExpect(jsonPath("$.lastName").value("Hathaway")) // untouched
                .andExpect(jsonPath("$.state").value("Maharashtra")); // untouched

        // Re-read confirms the write took effect.
        mockMvc.perform(get("/api/owner/profile")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(jsonPath("$.firstName").value("Annie"))
                .andExpect(jsonPath("$.city").value("Pune"));
    }

    @Test
    @DisplayName("PATCH /api/owner/profile ignores guarded email and gstNumber fields")
    void patchProfile_ignoresGuardedFields() throws Exception {
        String body = """
                {"email":"attacker@example.com","gstNumber":"99XXXXX0000X9Z9","firstName":"Anne"}
                """;
        mockMvc.perform(patch("/api/owner/profile")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("owner.profile@example.com"))
                .andExpect(jsonPath("$.gstNumber").value("27AAPFU0939F1Z5"));
    }

    @Test
    @DisplayName("PATCH /api/owner/profile with a blank required field returns 400")
    void patchProfile_blankRequiredField_returns400() throws Exception {
        mockMvc.perform(patch("/api/owner/profile")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"   \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("PATCH /api/owner/profile with an invalid phone returns 400")
    void patchProfile_invalidPhone_returns400() throws Exception {
        mockMvc.perform(patch("/api/owner/profile")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"abc\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("PATCH /api/owner/profile with an invalid pincode returns 400")
    void patchProfile_invalidPincode_returns400() throws Exception {
        mockMvc.perform(patch("/api/owner/profile")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pincode\":\"012345\"}"))
                .andExpect(status().isBadRequest());
    }

    // ---- notification preferences ----

    @Test
    @DisplayName("GET /api/owner/notification-preferences returns defaults when no row exists")
    void getPreferences_noRow_returnsDefaults() throws Exception {
        mockMvc.perform(get("/api/owner/notification-preferences")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newQuoteRequests").value(true))
                .andExpect(jsonPath("$.tenderBoardMatches").value(true))
                .andExpect(jsonPath("$.paymentConfirmations").value(true))
                .andExpect(jsonPath("$.weeklyDigest").value(false));

        assertThat(preferenceRepository.findAll()).isEmpty(); // GET never writes
    }

    @Test
    @DisplayName("PUT /api/owner/notification-preferences persists and is read back")
    void putPreferences_persistsAndReadsBack() throws Exception {
        String body = """
                {"newQuoteRequests":false,"tenderBoardMatches":true,"paymentConfirmations":false,"weeklyDigest":true}
                """;
        mockMvc.perform(put("/api/owner/notification-preferences")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newQuoteRequests").value(false))
                .andExpect(jsonPath("$.weeklyDigest").value(true));

        mockMvc.perform(get("/api/owner/notification-preferences")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(jsonPath("$.newQuoteRequests").value(false))
                .andExpect(jsonPath("$.paymentConfirmations").value(false))
                .andExpect(jsonPath("$.weeklyDigest").value(true));
    }

    @Test
    @DisplayName("PUT /api/owner/notification-preferences with a missing field returns 400")
    void putPreferences_missingField_returns400() throws Exception {
        String body = """
                {"newQuoteRequests":true,"tenderBoardMatches":true,"paymentConfirmations":true}
                """;
        mockMvc.perform(put("/api/owner/notification-preferences")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("notification preferences endpoints reject non-OWNER and anonymous callers")
    void preferences_authGuards() throws Exception {
        mockMvc.perform(get("/api/owner/notification-preferences"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/owner/notification-preferences")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isForbidden());
    }
}
