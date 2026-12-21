package com.theadbasket.backend.advertiser;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.user.Role;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class CampaignBriefRepositoryTest {

    @Autowired
    private CampaignBriefRepository briefRepository;

    @Autowired
    private UserRepository userRepository;

    private User owner;

    @BeforeEach
    void setUp() {
        owner = userRepository.save(
                new User("Repo", "Owner", "repo.brief@example.com", "hash", "9876543299", Role.ADVERTISER));
    }

    private CampaignBrief save(String title, CampaignStatus status, BigDecimal maxAmount, List<String> prefs) {
        CampaignBrief brief = new CampaignBrief();
        brief.setUser(owner);
        brief.setTitle(title);
        brief.setDescription("Desc");
        brief.setTargetAudience("Commuters");
        brief.setTargetLocation("Pune");
        brief.setStartDate(LocalDate.of(2027, 1, 1));
        brief.setEndDate(LocalDate.of(2027, 2, 1));
        brief.setDuration("1 month");
        brief.setBudgetMinAmount(new BigDecimal("100000.00"));
        brief.setBudgetMaxAmount(maxAmount);
        brief.setAgencyPreferences(new ArrayList<>(prefs));
        brief.setStatus(status);
        return briefRepository.saveAndFlush(brief);
    }

    @Test
    void paginatedSearchHandlesNonEmptyAgencyPreferencesWithoutError() {
        save("Alpha", CampaignStatus.PENDING_REVIEW, new BigDecimal("200000.00"), List.of("verified", "local"));
        save("Beta", CampaignStatus.ACTIVE, new BigDecimal("300000.00"), List.of("national", "open"));
        save("Gamma", CampaignStatus.DRAFT, new BigDecimal("100000.00"), List.of("verified"));

        Sort sort = Sort.by(Sort.Order.desc("budgetMaxAmount").nullsLast(), Sort.Order.desc("id"));
        Page<CampaignBrief> page = briefRepository.searchByUser(owner.getId(), null, null, PageRequest.of(0, 2, sort));

        assertThat(page.getTotalElements()).isEqualTo(3);
        assertThat(page.getContent()).hasSize(2);
        assertThat(page.getContent()).extracting(CampaignBrief::getTitle).containsExactly("Beta", "Alpha");
    }

    @Test
    void searchEscapesWildcardsAndBackslash() {
        save("50% Off_Now\\Deal", CampaignStatus.PENDING_REVIEW, new BigDecimal("100000.00"), List.of("verified"));
        save("500 Off Now Deal", CampaignStatus.PENDING_REVIEW, new BigDecimal("100000.00"), List.of("verified"));

        String pattern = CampaignBriefService.toLikePattern("50% Off_Now\\");
        Page<CampaignBrief> page = briefRepository.searchByUser(
                owner.getId(), null, pattern, PageRequest.of(0, 10, Sort.by(Sort.Order.desc("id"))));

        assertThat(page.getTotalElements()).isEqualTo(1);
        assertThat(page.getContent().get(0).getTitle()).isEqualTo("50% Off_Now\\Deal");
    }

    @Test
    void nullsLastAndIdTiebreakerAreStable() {
        CampaignBrief nullBudget = save("NullMax", CampaignStatus.DRAFT, null, List.of());
        CampaignBrief tied1 = save("Tied1", CampaignStatus.ACTIVE, new BigDecimal("500000.00"), List.of());
        CampaignBrief tied2 = save("Tied2", CampaignStatus.ACTIVE, new BigDecimal("500000.00"), List.of());

        Sort sort = Sort.by(Sort.Order.desc("budgetMaxAmount").nullsLast(), Sort.Order.desc("id"));
        List<CampaignBrief> results = briefRepository
                .searchByUser(owner.getId(), null, null, PageRequest.of(0, 10, sort))
                .getContent();

        assertThat(results).extracting(CampaignBrief::getId)
                .containsExactly(tied2.getId(), tied1.getId(), nullBudget.getId());
    }

    @Test
    void countByUserIdGroupedByStatusReturnsAccurateCounts() {
        save("A", CampaignStatus.PENDING_REVIEW, null, List.of());
        save("B", CampaignStatus.PENDING_REVIEW, null, List.of());
        save("C", CampaignStatus.ACTIVE, null, List.of());

        Map<CampaignStatus, Long> counts = briefRepository.countByUserIdGroupedByStatus(owner.getId()).stream()
                .collect(Collectors.toMap(
                        CampaignBriefRepository.StatusCount::getStatus,
                        CampaignBriefRepository.StatusCount::getTotal));

        assertThat(counts.get(CampaignStatus.PENDING_REVIEW)).isEqualTo(2L);
        assertThat(counts.get(CampaignStatus.ACTIVE)).isEqualTo(1L);
    }
}
