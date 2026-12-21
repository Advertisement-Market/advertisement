package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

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

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.theadbasket.backend.security.JwtService;
import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class CampaignBriefControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CampaignBriefRepository briefRepository;

    @Autowired
    private JwtService jwtService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private User advertiser;
    private User otherAdvertiser;
    private String advertiserToken;
    private String otherAdvertiserToken;
    private String ownerToken;
    private String memberToken;

    @BeforeEach
    void setUp() {
        advertiser = userRepository.save(
                new User("Aarav", "Mehta", "camp.adv@example.com", "secretHash", "9876543210", Role.ADVERTISER));
        otherAdvertiser = userRepository.save(
                new User("Diya", "Rao", "camp.other@example.com", "secretHash", "9876543211", Role.ADVERTISER));
        User owner = userRepository.save(
                new User("Owen", "Owner", "camp.owner@example.com", "secretHash", "9876543212", Role.OWNER));
        User member = userRepository.save(
                new User("Mia", "Member", "camp.member@example.com", "secretHash", "9876543213", Role.MEMBER));

        advertiserToken = jwtService.generateAccessToken(advertiser);
        otherAdvertiserToken = jwtService.generateAccessToken(otherAdvertiser);
        ownerToken = jwtService.generateAccessToken(owner);
        memberToken = jwtService.generateAccessToken(member);
    }

    private Map<String, Object> validSubmitPayload(boolean submit) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("title", "Q1 Brand Launch");
        payload.put("description", "Digital LED screens near tech parks.");
        payload.put("targetAudience", "Tech professionals, age 24-40");
        payload.put("targetLocation", "Bengaluru");
        payload.put("startDate", "2027-01-15");
        payload.put("endDate", "2027-02-15");
        payload.put("duration", "1 month");
        payload.put("budgetMinValue", 50);
        payload.put("budgetMinUnit", "thousand");
        payload.put("budgetMaxValue", 2);
        payload.put("budgetMaxUnit", "lakh");
        payload.put("flexibleBudget", true);
        payload.put("quotationsRequired", "5");
        payload.put("agencyPreferences", List.of("verified", "local"));
        payload.put("submit", submit);
        return payload;
    }

    private CampaignBrief persistBrief(User user, String title, CampaignStatus status, BigDecimal maxAmount) {
        CampaignBrief brief = new CampaignBrief();
        brief.setUser(user);
        brief.setTitle(title);
        brief.setDescription("Desc");
        brief.setTargetAudience("Audience");
        brief.setTargetLocation("Mumbai");
        brief.setStartDate(LocalDate.of(2027, 1, 1));
        brief.setEndDate(LocalDate.of(2027, 2, 1));
        brief.setDuration("1 month");
        brief.setBudgetMinValue(new BigDecimal("1"));
        brief.setBudgetMinUnit("lakh");
        brief.setBudgetMaxValue(maxAmount != null ? new BigDecimal("2") : null);
        brief.setBudgetMaxUnit(maxAmount != null ? "lakh" : null);
        brief.setBudgetMinAmount(new BigDecimal("100000.00"));
        brief.setBudgetMaxAmount(maxAmount);
        brief.setFlexibleBudget(false);
        brief.setQuotationsRequired("5");
        brief.setAgencyPreferences(new ArrayList<>(List.of("verified")));
        brief.setStatus(status);
        return briefRepository.saveAndFlush(brief);
    }

    @Test
    void rbacProtectsCampaignEndpoints() throws Exception {
        mockMvc.perform(get("/api/advertiser/campaigns"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/advertiser/campaigns")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/advertiser/campaigns")
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void createDraftAllowsPartialFieldsAndValidationMatchesErrorShape() throws Exception {
        // Half-filled draft succeeds
        mockMvc.perform(post("/api/advertiser/campaigns")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "<b>Early Draft</b>",
                                "submit", false))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Early Draft"))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.version").value(0));

        // Blank title on draft uses identical ApiError.validation JSON shape
        mockMvc.perform(post("/api/advertiser/campaigns")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "<b></b>",
                                "submit", false))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.title").exists());
    }

    @Test
    void createSubmitRejectsInvertedCrossUnitBudgetAndInvalidDates() throws Exception {
        Map<String, Object> payload = validSubmitPayload(true);
        payload.put("budgetMinValue", 1);
        payload.put("budgetMinUnit", "lakh");
        payload.put("budgetMaxValue", 50);
        payload.put("budgetMaxUnit", "thousand");
        payload.put("endDate", "2027-01-01");

        mockMvc.perform(post("/api/advertiser/campaigns")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.budgetMaxValue").exists())
                .andExpect(jsonPath("$.fieldErrors.endDate").exists());
    }

    @Test
    void updateEnforcesVersionAndStatusTransitionRules() throws Exception {
        CampaignBrief created = persistBrief(advertiser, "Scheduled Brief", CampaignStatus.SCHEDULED,
                new BigDecimal("200000.00"));

        // Missing version rejected with 400
        Map<String, Object> missingVersion = validSubmitPayload(true);
        mockMvc.perform(put("/api/advertiser/campaigns/" + created.getId())
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(missingVersion)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.version").exists());

        // Wrong version rejected with 409 CAMPAIGN_VERSION_CONFLICT
        Map<String, Object> staleVersion = validSubmitPayload(true);
        staleVersion.put("version", created.getVersion() + 5);
        mockMvc.perform(put("/api/advertiser/campaigns/" + created.getId())
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(staleVersion)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("CAMPAIGN_VERSION_CONFLICT"));

        long originalVersion = created.getVersion();
        // Valid update to SCHEDULED resets status to PENDING_REVIEW even if submit=false
        Map<String, Object> validEdit = validSubmitPayload(false);
        validEdit.put("version", originalVersion);
        MvcResult result = mockMvc.perform(put("/api/advertiser/campaigns/" + created.getId())
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validEdit)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_REVIEW"))
                .andReturn();

        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(json.get("version").asLong()).isGreaterThan(originalVersion);
    }

    @Test
    void ownershipIdorCancelAndDeleteGuards() throws Exception {
        CampaignBrief pending = persistBrief(advertiser, "Pending Brief", CampaignStatus.PENDING_REVIEW,
                new BigDecimal("200000.00"));
        CampaignBrief draft = persistBrief(advertiser, "Draft Brief", CampaignStatus.DRAFT,
                new BigDecimal("200000.00"));

        // Other advertiser gets 404 on GET/PATCH/DELETE
        mockMvc.perform(get("/api/advertiser/campaigns/" + pending.getId())
                        .header("Authorization", "Bearer " + otherAdvertiserToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("CAMPAIGN_NOT_FOUND"));

        mockMvc.perform(patch("/api/advertiser/campaigns/" + pending.getId() + "/cancel")
                        .header("Authorization", "Bearer " + otherAdvertiserToken))
                .andExpect(status().isNotFound());

        // Cannot delete non-draft
        mockMvc.perform(delete("/api/advertiser/campaigns/" + pending.getId())
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("CAMPAIGN_DELETE_NOT_ALLOWED"));

        // Can cancel PENDING_REVIEW, cannot cancel again
        mockMvc.perform(patch("/api/advertiser/campaigns/" + pending.getId() + "/cancel")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        mockMvc.perform(patch("/api/advertiser/campaigns/" + pending.getId() + "/cancel")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_CAMPAIGN_STATUS_TRANSITION"));

        // Can delete DRAFT
        mockMvc.perform(delete("/api/advertiser/campaigns/" + draft.getId())
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isNoContent());

        // PUT on CANCELLED brief returns 409 CAMPAIGN_NOT_EDITABLE (not 500)
        Map<String, Object> editCancelled = validSubmitPayload(true);
        editCancelled.put("version", pending.getVersion());
        mockMvc.perform(put("/api/advertiser/campaigns/" + pending.getId())
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(editCancelled)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("CAMPAIGN_NOT_EDITABLE"));
    }

    @Test
    void titleOnlyDraftRoundTripsThroughDetailEndpoint() throws Exception {
        MvcResult createResult = mockMvc.perform(post("/api/advertiser/campaigns")
                        .header("Authorization", "Bearer " + advertiserToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Minimal Draft",
                                "submit", false))))
                .andExpect(status().isCreated())
                .andReturn();

        long id = objectMapper.readTree(createResult.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(get("/api/advertiser/campaigns/" + id)
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Minimal Draft"))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.flexibleBudget").value(false))
                .andExpect(jsonPath("$.agencyPreferences").isEmpty());
    }

    @Test
    void summaryRouteAndPaginatedSearchWithNullsLastAndEscaping() throws Exception {
        persistBrief(advertiser, "100% Real_Deal", CampaignStatus.PENDING_REVIEW, null);
        persistBrief(advertiser, "High Budget", CampaignStatus.ACTIVE, new BigDecimal("500000.00"));
        persistBrief(advertiser, "Draft Only", CampaignStatus.DRAFT, new BigDecimal("100000.00"));

        // /summary is not treated as /{id}
        mockMvc.perform(get("/api/advertiser/campaigns/summary")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.attentionCount").value(2))
                .andExpect(jsonPath("$.byStatus.PENDING_REVIEW").value(1))
                .andExpect(jsonPath("$.byStatus.ACTIVE").value(1))
                .andExpect(jsonPath("$.byStatus.DRAFT").value(1));

        // Escaped % and _ search
        mockMvc.perform(get("/api/advertiser/campaigns")
                        .param("q", "100% Real_")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].title").value("100% Real_Deal"))
                .andExpect(jsonPath("$.content[0].agencyPreferences").doesNotExist());

        // Sort by budgetMaxAmount DESC puts NULL last
        mockMvc.perform(get("/api/advertiser/campaigns")
                        .param("sort", "budgetMaxAmount,desc")
                        .header("Authorization", "Bearer " + advertiserToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].title").value("High Budget"))
                .andExpect(jsonPath("$.content[2].title").value("100% Real_Deal"));
    }
}
