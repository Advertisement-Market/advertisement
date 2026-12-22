package com.theadbasket.backend.advertiser;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import com.theadbasket.backend.lov.AudienceType;
import com.theadbasket.backend.lov.CoverageScope;
import com.theadbasket.backend.lov.TrafficType;
import com.theadbasket.backend.user.User;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * A campaign/requirement brief posted by an advertiser (the first one is
 * captured at registration).
 */
@Entity
@Table(name = "campaign_briefs")
public class CampaignBrief {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 2000)
    private String description;

    @Column(name = "target_audience", length = 500)
    private String targetAudience;

    @Enumerated(EnumType.STRING)
    @Column(name = "traffic_type", length = 60)
    private TrafficType trafficType;

    /** Free-text description supplied when {@link #trafficType} is {@link TrafficType#OTHER}. */
    @Column(name = "traffic_type_other", length = 120)
    private String trafficTypeOther;

    @Enumerated(EnumType.STRING)
    @Column(name = "audience_type", length = 60)
    private AudienceType audienceType;

    /** Free-text description supplied when {@link #audienceType} is {@link AudienceType#OTHER}. */
    @Column(name = "audience_type_other", length = 120)
    private String audienceTypeOther;

    @Column(name = "target_location", length = 300)
    private String targetLocation;

    @Enumerated(EnumType.STRING)
    @Column(name = "coverage_scope", length = 20)
    private CoverageScope coverageScope;

    @Column(name = "target_area_note", length = 300)
    private String targetAreaNote;

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "campaign_brief_target_states", joinColumns = @JoinColumn(name = "brief_id"))
    @Column(name = "state_name", nullable = false, length = 100)
    private List<String> targetStates = new ArrayList<>();

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "campaign_brief_target_cities", joinColumns = @JoinColumn(name = "brief_id"))
    @Column(name = "city_name", nullable = false, length = 100)
    private List<String> targetCities = new ArrayList<>();

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(length = 50)
    private String duration;

    @Column(name = "duration_days")
    private Integer durationDays;

    @Column(name = "budget_min_value", precision = 14, scale = 2)
    private BigDecimal budgetMinValue;

    @Column(name = "budget_min_unit", length = 20)
    private String budgetMinUnit;

    @Column(name = "budget_max_value", precision = 14, scale = 2)
    private BigDecimal budgetMaxValue;

    @Column(name = "budget_max_unit", length = 20)
    private String budgetMaxUnit;

    @Column(name = "budget_min_amount", precision = 14, scale = 2)
    private BigDecimal budgetMinAmount;

    @Column(name = "budget_max_amount", precision = 14, scale = 2)
    private BigDecimal budgetMaxAmount;

    @Column(name = "flexible_budget", nullable = false)
    private boolean flexibleBudget = false;

    @Column(name = "quotations_required", length = 20)
    private String quotationsRequired;

    @ElementCollection(fetch = FetchType.LAZY)
    @CollectionTable(name = "campaign_brief_agency_prefs", joinColumns = @JoinColumn(name = "brief_id"))
    @Column(name = "preference", nullable = false, length = 80)
    private List<String> agencyPreferences = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CampaignStatus status = CampaignStatus.PENDING_REVIEW;

    @Version
    private Long version;

    @Column(name = "created_ts", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_ts", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getTargetAudience() {
        return targetAudience;
    }

    public void setTargetAudience(String targetAudience) {
        this.targetAudience = targetAudience;
    }

    public TrafficType getTrafficType() {
        return trafficType;
    }

    public void setTrafficType(TrafficType trafficType) {
        this.trafficType = trafficType;
    }

    public String getTrafficTypeOther() {
        return trafficTypeOther;
    }

    public void setTrafficTypeOther(String trafficTypeOther) {
        this.trafficTypeOther = trafficTypeOther;
    }

    public AudienceType getAudienceType() {
        return audienceType;
    }

    public void setAudienceType(AudienceType audienceType) {
        this.audienceType = audienceType;
    }

    public String getAudienceTypeOther() {
        return audienceTypeOther;
    }

    public void setAudienceTypeOther(String audienceTypeOther) {
        this.audienceTypeOther = audienceTypeOther;
    }

    public String getTargetLocation() {
        return targetLocation;
    }

    public void setTargetLocation(String targetLocation) {
        this.targetLocation = targetLocation;
    }

    public CoverageScope getCoverageScope() {
        return coverageScope;
    }

    public void setCoverageScope(CoverageScope coverageScope) {
        this.coverageScope = coverageScope;
    }

    public String getTargetAreaNote() {
        return targetAreaNote;
    }

    public void setTargetAreaNote(String targetAreaNote) {
        this.targetAreaNote = targetAreaNote;
    }

    public List<String> getTargetStates() {
        return targetStates;
    }

    public void setTargetStates(List<String> targetStates) {
        this.targetStates = targetStates;
    }

    public List<String> getTargetCities() {
        return targetCities;
    }

    public void setTargetCities(List<String> targetCities) {
        this.targetCities = targetCities;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public String getDuration() {
        return duration;
    }

    public void setDuration(String duration) {
        this.duration = duration;
    }

    public Integer getDurationDays() {
        return durationDays;
    }

    public void setDurationDays(Integer durationDays) {
        this.durationDays = durationDays;
    }

    public BigDecimal getBudgetMinValue() {
        return budgetMinValue;
    }

    public void setBudgetMinValue(BigDecimal budgetMinValue) {
        this.budgetMinValue = budgetMinValue;
    }

    public String getBudgetMinUnit() {
        return budgetMinUnit;
    }

    public void setBudgetMinUnit(String budgetMinUnit) {
        this.budgetMinUnit = budgetMinUnit;
    }

    public BigDecimal getBudgetMaxValue() {
        return budgetMaxValue;
    }

    public void setBudgetMaxValue(BigDecimal budgetMaxValue) {
        this.budgetMaxValue = budgetMaxValue;
    }

    public String getBudgetMaxUnit() {
        return budgetMaxUnit;
    }

    public void setBudgetMaxUnit(String budgetMaxUnit) {
        this.budgetMaxUnit = budgetMaxUnit;
    }

    public boolean isFlexibleBudget() {
        return flexibleBudget;
    }

    public void setFlexibleBudget(boolean flexibleBudget) {
        this.flexibleBudget = flexibleBudget;
    }

    public String getQuotationsRequired() {
        return quotationsRequired;
    }

    public void setQuotationsRequired(String quotationsRequired) {
        this.quotationsRequired = quotationsRequired;
    }

    public List<String> getAgencyPreferences() {
        return agencyPreferences;
    }

    public void setAgencyPreferences(List<String> agencyPreferences) {
        this.agencyPreferences = agencyPreferences;
    }

    public BigDecimal getBudgetMinAmount() {
        return budgetMinAmount;
    }

    public void setBudgetMinAmount(BigDecimal budgetMinAmount) {
        this.budgetMinAmount = budgetMinAmount;
    }

    public BigDecimal getBudgetMaxAmount() {
        return budgetMaxAmount;
    }

    public void setBudgetMaxAmount(BigDecimal budgetMaxAmount) {
        this.budgetMaxAmount = budgetMaxAmount;
    }

    public CampaignStatus getStatus() {
        return status;
    }

    public void setStatus(CampaignStatus status) {
        this.status = status;
    }

    public Long getVersion() {
        return version;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void touchUpdatedAt() {
        this.updatedAt = Instant.now();
    }
}
