package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.theadbasket.backend.common.address.Address;
import com.theadbasket.backend.security.JwtService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdvertiserProfileControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AdvertiserProfileRepository profileRepository;

    @Autowired
    private JwtService jwtService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private User advertiser;
    private User otherAdvertiser;
    private AdvertiserProfile advertiserProfile;
    private String advertiserToken;
    private String otherAdvertiserToken;
    private String ownerToken;
    private String memberToken;

    @BeforeEach
    void setUp() {
        advertiser = userRepository.save(
                new User("Aarav", "Mehta", "adv.ctrl@example.com", "secretHash", "9876543210", Role.ADVERTISER));
        otherAdvertiser = userRepository.save(
                new User("Diya", "Rao", "adv.other@example.com", "secretHash", "9876543211", Role.ADVERTISER));
        User owner = userRepository.save(
                new User("Owen", "Owner", "owner.ctrl@example.com", "secretHash", "9876543212", Role.OWNER));
        User member = userRepository.save(
                new User("Mia", "Member", "member.ctrl@example.com", "secretHash", "9876543213", Role.MEMBER));

        advertiserProfile = new AdvertiserProfile();
        advertiserProfile.setUser(advertiser);
        advertiserProfile.setCompanyName("Nimbus Foods Pvt. Ltd.");
        advertiserProfile.setBusinessType("Corporate");
        advertiserProfile.setWebsite("https://nimbusfoods.in");
        advertiserProfile.setGstNumber("27AABCN1234F1Z5");
        advertiserProfile.setPanNumber("AABCN1234F");
        advertiserProfile.setContactDesignation("Marketing Director");
        advertiserProfile.setContactEmail("marketing@nimbusfoods.in");
        advertiserProfile.setAddress(Address.of("Plot 42", "Vashi", "Near Mall", "Navi Mumbai", "Maharashtra", "400703"));
        advertiserProfile.setIndustries(new ArrayList<>(List.of("FMCG", "Retail")));
        advertiserProfile = profileRepository.saveAndFlush(advertiserProfile);

        AdvertiserProfile otherProfile = new AdvertiserProfile();
        otherProfile.setUser(otherAdvertiser);
        otherProfile.setCompanyName("Other Corp");
        otherProfile.setBusinessType("SME");
        otherProfile.setGstNumber("29AABCO5678G1Z9");
        otherProfile.setContactDesignation("CEO");
        otherProfile.setContactEmail("ceo@other.in");
        otherProfile.setAddress(Address.of("10 Main St", null, null, "Bengaluru", "Karnataka", "560001"));
        otherProfile.setIndustries(new ArrayList<>(List.of("Technology")));
        profileRepository.saveAndFlush(otherProfile);

        advertiserToken = jwtService.generateAccessToken(advertiser);
        otherAdvertiserToken = jwtService.generateAccessToken(otherAdvertiser);
        ownerToken = jwtService.generateAccessToken(owner);
        memberToken = jwtService.generateAccessToken(member);
    }

    private String validPayloadJson() {
        return """
                {
                  "firstName": "Aarav",
                  "lastName": "Mehta",
                  "phone": "9876543210",
                  "companyName": "Nimbus Foods Pvt. Ltd.",
                  "businessType": "Corporate",
                  "website": "https://nimbusfoods.in",
                  "gstNumber": "27AABCN1234F1Z5",
                  "panNumber": "AABCN1234F",
                  "contactDesignation": "Marketing Director",
                  "contactEmail": "marketing@nimbusfoods.in",
                  "industries": ["FMCG"],
                  "addressLine1": "Plot 42",
                  "addressLine2": "Vashi",
                  "landmark": "Near Mall",
                  "city": "Navi Mumbai",
                  "state": "Maharashtra",
                  "pincode": "400703"
                }
                """;
    }

    @Test
    void getProfile_authAndRoleGuards() throws Exception {
        mockMvc.perform(get("/api/advertiser/profile"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isForbidden());

        MvcResult result = mockMvc.perform(get("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(advertiser.getId()))
                .andExpect(jsonPath("$.accountEmail").value("adv.ctrl@example.com"))
                .andExpect(jsonPath("$.role").value("ADVERTISER"))
                .andExpect(jsonPath("$.authProvider").value("LOCAL"))
                .andExpect(jsonPath("$.industries[0]").value("FMCG"))
                .andExpect(jsonPath("$.address.city").value("Navi Mumbai"))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain("password");
        assertThat(body).doesNotContain("passwordHash");
    }

    @Test
    void putProfile_validationRejectsMalformedAndMarkupOnlyInputs() throws Exception {
        String[] badPayloads = {
                validPayloadJson().replace("\"https://nimbusfoods.in\"", "\"javascript:alert(1)\""),
                validPayloadJson().replace("\"https://nimbusfoods.in\"", "\"data:text/html,<script>alert(1)</script>\""),
                validPayloadJson().replace("\"https://nimbusfoods.in\"", "\"http://x.y<script>\""),
                validPayloadJson().replace("\"https://nimbusfoods.in\"", "\"http://bad host\""),
                validPayloadJson().replace("\"27AABCN1234F1Z5\"", "\"BADGST\""),
                validPayloadJson().replace("\"AABCN1234F\"", "\"BADPAN\""),
                validPayloadJson().replace("\"400703\"", "\"012345\""),
                validPayloadJson().replace("\"9876543210\"", "\"123\""),
                validPayloadJson().replace("[\"FMCG\"]", "[]"),
                validPayloadJson().replace("[\"FMCG\"]", "[\"Crypto\"]"),
                validPayloadJson().replace("\"Nimbus Foods Pvt. Ltd.\"", "\"<b></b>\""),
                validPayloadJson().replace("\"Aarav\"", "\"<i></i>\""),
                validPayloadJson().replace("[\"FMCG\"]", "[\"<b></b>\"]")
        };

        for (String payload : badPayloads) {
            mockMvc.perform(put("/api/advertiser/profile")
                            .header("Authorization", "Bearer " + advertiserToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.fieldErrors").isMap());
        }

        String twentyOneIndustries = objectMapper.writeValueAsString(
                IntStream.range(0, 21).mapToObj(i -> "Industry" + i).toList());
        mockMvc.perform(put("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayloadJson().replace("[\"FMCG\"]", twentyOneIndustries)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.industries").exists());
    }

    @Test
    void putProfile_normalizesPaddedAndLowercaseInputsAndPreservesAmpersandApostrophe() throws Exception {
        String payload = """
                {
                  "firstName": "Aarav",
                  "lastName": "",
                  "phone": " 9876543210 ",
                  "companyName": "A & B's Foods",
                  "businessType": "Corporate",
                  "website": "HTTPS://Example.com",
                  "gstNumber": " 27aabcn1234f1z5 ",
                  "panNumber": " aabcn1234f ",
                  "contactDesignation": "Director",
                  "contactEmail": " Marketing@NimbusFoods.IN ",
                  "industries": ["Technology", "FMCG"],
                  "addressLine1": "Plot 42",
                  "addressLine2": "",
                  "landmark": "",
                  "city": "Navi Mumbai",
                  "state": "Maharashtra",
                  "pincode": "400703"
                }
                """;

        mockMvc.perform(put("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("A & B's Foods"))
                .andExpect(jsonPath("$.lastName").isEmpty())
                .andExpect(jsonPath("$.gstNumber").value("27AABCN1234F1Z5"))
                .andExpect(jsonPath("$.panNumber").value("AABCN1234F"))
                .andExpect(jsonPath("$.contactEmail").value("marketing@nimbusfoods.in"))
                .andExpect(jsonPath("$.website").value("HTTPS://Example.com"))
                .andExpect(jsonPath("$.industries[0]").value("Technology"))
                .andExpect(jsonPath("$.industries[1]").value("FMCG"));

        mockMvc.perform(get("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("A & B's Foods"))
                .andExpect(jsonPath("$.industries[0]").value("Technology"))
                .andExpect(jsonPath("$.industries[1]").value("FMCG"));
    }

    @Test
    void putProfile_userOnlyEditAdvancesUpdatedAtAndPreservesCreatedAt() throws Exception {
        Instant initialCreatedAt = advertiserProfile.getCreatedAt();
        Instant initialUpdatedAt = advertiserProfile.getUpdatedAt();
        Thread.sleep(15);

        String payload = validPayloadJson()
                .replace("\"Nimbus Foods Pvt. Ltd.\"", "\"<b>Acme</b>\"")
                .replace("\"Aarav\"", "\"<i>Rohan</i>\"");
        mockMvc.perform(put("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.firstName").value("Rohan"))
                .andExpect(jsonPath("$.companyName").value("Acme"));

        AdvertiserProfile reloaded = profileRepository.findByUserId(advertiser.getId()).orElseThrow();
        assertThat(reloaded.getCreatedAt()).isEqualTo(initialCreatedAt);
        assertThat(reloaded.getUpdatedAt()).isAfter(initialUpdatedAt);
    }

    @Test
    void putProfile_duplicateGstReturns409AndPrincipalIsolationApplies() throws Exception {
        String conflictPayload = validPayloadJson().replace("27AABCN1234F1Z5", "29AABCO5678G1Z9");

        mockMvc.perform(put("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(conflictPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("GST_ALREADY_EXISTS"));

        // Updating as otherAdvertiser only mutates otherAdvertiser's profile, not advertiser's.
        mockMvc.perform(get("/api/advertiser/profile")
                        .header("Authorization", "Bearer " + otherAdvertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(otherAdvertiser.getId()))
                .andExpect(jsonPath("$.companyName").value("Other Corp"));
    }
}
