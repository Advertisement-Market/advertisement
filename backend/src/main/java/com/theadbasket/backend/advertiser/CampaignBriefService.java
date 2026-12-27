package com.theadbasket.backend.advertiser;

import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.theadbasket.backend.advertiser.dto.CampaignBriefResponse;
import com.theadbasket.backend.advertiser.dto.CampaignBriefSummaryResponse;
import com.theadbasket.backend.advertiser.dto.CampaignBriefUpsertRequest;
import com.theadbasket.backend.advertiser.dto.CampaignPageResponse;
import com.theadbasket.backend.advertiser.dto.CampaignSummaryResponse;
import com.theadbasket.backend.advertiser.dto.CampaignValidationGroups.Draft;
import com.theadbasket.backend.advertiser.dto.CampaignValidationGroups.Submit;
import com.theadbasket.backend.advertiser.dto.CampaignValidationGroups.Update;
import com.theadbasket.backend.common.error.ErrorCode;
import com.theadbasket.backend.common.exception.BadRequestException;
import com.theadbasket.backend.common.exception.ConflictException;
import com.theadbasket.backend.common.exception.ResourceNotFoundException;
import com.theadbasket.backend.common.util.TextUtil;
import com.theadbasket.backend.user.User;
import com.theadbasket.backend.user.UserRepository;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;

/**
 * Ownership-scoped CRUD and lifecycle service for advertiser campaign briefs.
 *
 * <p>Concurrency: {@link #updateCampaign} validates the client-supplied {@code version}
 * explicitly and relies on JPA {@code @Version} for in-transaction races.
 * {@link #cancelCampaign} and {@link #deleteDraft} use last-writer-wins semantics in this slice.
 * Cancelled briefs are retained for audit and are never deletable.
 */
@Service
public class CampaignBriefService {

    private static final Logger log = LoggerFactory.getLogger(CampaignBriefService.class);

    private final CampaignBriefRepository campaignBriefRepository;
    private final UserRepository userRepository;
    private final CampaignBriefMapper campaignBriefMapper;
    private final Validator validator;
    private final CampaignMediaService campaignMediaService;
    private final ApplicationEventPublisher eventPublisher;

    public CampaignBriefService(
            CampaignBriefRepository campaignBriefRepository,
            UserRepository userRepository,
            CampaignBriefMapper campaignBriefMapper,
            Validator validator,
            CampaignMediaService campaignMediaService) {
        this(campaignBriefRepository, userRepository, campaignBriefMapper, validator, campaignMediaService, null);
    }

    @Autowired
    public CampaignBriefService(
            CampaignBriefRepository campaignBriefRepository,
            UserRepository userRepository,
            CampaignBriefMapper campaignBriefMapper,
            Validator validator,
            CampaignMediaService campaignMediaService,
            ApplicationEventPublisher eventPublisher) {
        this.campaignBriefRepository = campaignBriefRepository;
        this.userRepository = userRepository;
        this.campaignBriefMapper = campaignBriefMapper;
        this.validator = validator;
        this.campaignMediaService = campaignMediaService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public CampaignPageResponse<CampaignBriefSummaryResponse> listCampaigns(
            Long userId, CampaignStatus status, String query, Pageable pageable) {
        log.debug("Listing campaigns for user id={} status={} page={}",
                userId, status, pageable.getPageNumber());
        String pattern = toLikePattern(query);
        Page<CampaignBrief> page = campaignBriefRepository.searchByUser(userId, status, pattern, pageable);
        return CampaignPageResponse.from(page.map(CampaignBriefSummaryResponse::from));
    }

    @Transactional(readOnly = true)
    public CampaignSummaryResponse getSummary(Long userId) {
        Map<CampaignStatus, Long> counts = new EnumMap<>(CampaignStatus.class);
        for (CampaignStatus s : CampaignStatus.values()) {
            counts.put(s, 0L);
        }
        long total = 0L;
        List<CampaignBriefRepository.StatusCount> rows =
                campaignBriefRepository.countByUserIdGroupedByStatus(userId);
        for (CampaignBriefRepository.StatusCount row : rows) {
            counts.put(row.getStatus(), row.getTotal());
            total += row.getTotal();
        }
        long attentionCount = counts.get(CampaignStatus.PENDING_REVIEW) + counts.get(CampaignStatus.ACTIVE);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (CampaignStatus s : CampaignStatus.values()) {
            byStatus.put(s.name(), counts.get(s));
        }
        return new CampaignSummaryResponse(total, attentionCount, byStatus);
    }

    @Transactional(readOnly = true)
    public CampaignBriefResponse getCampaign(Long userId, Long campaignId) {
        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        return CampaignBriefResponse.from(brief);
    }

    @Transactional
    public CampaignBriefResponse createCampaign(Long userId, CampaignBriefUpsertRequest req) {
        CampaignStatus targetStatus = req.shouldSubmit() ? CampaignStatus.PENDING_REVIEW : CampaignStatus.DRAFT;
        boolean strict = targetStatus != CampaignStatus.DRAFT;
        validateRequest(req, strict ? Submit.class : Draft.class);

        User owner = userRepository.getReferenceById(userId);
        CampaignBrief brief = new CampaignBrief();
        brief.setUser(owner);
        brief.setStatus(targetStatus);
        applyFields(brief, req, strict);

        CampaignBrief saved = campaignBriefRepository.saveAndFlush(brief);
        log.info("Created campaign brief id={} status={} for user id={}",
                saved.getId(), saved.getStatus(), userId);
        if (saved.getStatus() == CampaignStatus.PENDING_REVIEW && eventPublisher != null) {
            eventPublisher.publishEvent(new CampaignStatusChangedEvent(
                    userId, saved.getId(), saved.getTitle(), null, saved.getStatus()));
        }
        return CampaignBriefResponse.from(saved);
    }

    @Transactional
    public CampaignBriefResponse updateCampaign(Long userId, Long campaignId, CampaignBriefUpsertRequest req) {
        validateRequest(req, Update.class);

        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        if (!brief.getStatus().isEditable()) {
            log.warn("Rejected campaign {} edit for user id={} due to status={}",
                    campaignId, userId, brief.getStatus());
            throw new ConflictException(ErrorCode.CAMPAIGN_NOT_EDITABLE);
        }
        if (!brief.getVersion().equals(req.version())) {
            log.warn("Version conflict on campaign {} for user id={}", campaignId, userId);
            throw new ConflictException(ErrorCode.CAMPAIGN_VERSION_CONFLICT);
        }

        CampaignStatus prevStatus = brief.getStatus();
        CampaignStatus nextStatus = prevStatus.afterEdit(req.shouldSubmit());
        boolean strict = nextStatus != CampaignStatus.DRAFT;
        validateRequest(req, strict ? Submit.class : Draft.class);

        brief.setStatus(nextStatus);
        applyFields(brief, req, strict);
        brief.touchUpdatedAt();

        CampaignBrief saved = campaignBriefRepository.saveAndFlush(brief);
        log.info("Updated campaign brief id={} status={} for user id={}",
                saved.getId(), saved.getStatus(), userId);
        if (saved.getStatus() == CampaignStatus.PENDING_REVIEW
                && prevStatus != CampaignStatus.PENDING_REVIEW
                && eventPublisher != null) {
            eventPublisher.publishEvent(new CampaignStatusChangedEvent(
                    userId, saved.getId(), saved.getTitle(), prevStatus, saved.getStatus()));
        }
        return CampaignBriefResponse.from(saved);
    }

    // TODO(epic-ops-review): enforce version check here once admin/ops approval transitions
    // can race with advertiser cancellation.
    @Transactional
    public CampaignBriefResponse cancelCampaign(Long userId, Long campaignId) {
        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        if (!brief.getStatus().isCancellable()) {
            log.warn("Rejected campaign {} cancel for user id={} due to status={}",
                    campaignId, userId, brief.getStatus());
            throw new ConflictException(ErrorCode.INVALID_CAMPAIGN_STATUS_TRANSITION);
        }
        CampaignStatus prevStatus = brief.getStatus();
        brief.setStatus(CampaignStatus.CANCELLED);
        brief.touchUpdatedAt();
        CampaignBrief saved = campaignBriefRepository.saveAndFlush(brief);
        log.info("Cancelled campaign brief id={} for user id={}", saved.getId(), userId);
        if (eventPublisher != null) {
            eventPublisher.publishEvent(new CampaignStatusChangedEvent(
                    userId, saved.getId(), saved.getTitle(), prevStatus, CampaignStatus.CANCELLED));
        }
        return CampaignBriefResponse.from(saved);
    }

    @Transactional
    public void deleteDraft(Long userId, Long campaignId) {
        CampaignBrief brief = loadOwnedBrief(userId, campaignId);
        if (brief.getStatus() != CampaignStatus.DRAFT) {
            log.warn("Rejected campaign {} delete for user id={} due to status={}",
                    campaignId, userId, brief.getStatus());
            throw new ConflictException(ErrorCode.CAMPAIGN_DELETE_NOT_ALLOWED);
        }
        campaignMediaService.deleteAllMediaForBrief(campaignId);
        campaignBriefRepository.delete(brief);
        log.info("Deleted draft campaign brief id={} for user id={}", campaignId, userId);
    }

    private CampaignBrief loadOwnedBrief(Long userId, Long campaignId) {
        return campaignBriefRepository.findByIdAndUserId(campaignId, userId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.CAMPAIGN_NOT_FOUND));
    }

    private void applyFields(CampaignBrief brief, CampaignBriefUpsertRequest req, boolean strict) {
        campaignBriefMapper.applyFields(
                brief,
                req.title(),
                req.description(),
                req.targetAudience(),
                req.trafficType(),
                req.trafficTypeOther(),
                req.audienceType(),
                req.audienceTypeOther(),
                req.targetLocation(),
                req.coverageScope(),
                req.targetStates(),
                req.targetCities(),
                req.targetAreaNote(),
                req.startDate(),
                req.endDate(),
                req.duration(),
                req.budgetMinValue(),
                req.budgetMinUnit(),
                req.budgetMaxValue(),
                req.budgetMaxUnit(),
                req.flexibleBudget(),
                req.quotationsRequired(),
                req.agencyPreferences(),
                strict
        );
    }

    private void validateRequest(CampaignBriefUpsertRequest req, Class<?>... groups) {
        Set<ConstraintViolation<CampaignBriefUpsertRequest>> violations = validator.validate(req, groups);
        if (violations.isEmpty()) {
            return;
        }
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        for (ConstraintViolation<CampaignBriefUpsertRequest> violation : violations) {
            String field = violation.getPropertyPath().toString();
            fieldErrors.putIfAbsent(field, violation.getMessage());
        }
        throw BadRequestException.forFieldErrors(ErrorCode.VALIDATION_FAILED, fieldErrors);
    }

    static String toLikePattern(String query) {
        String cleaned = TextUtil.blankToNull(query);
        if (cleaned == null) {
            return null;
        }
        String escaped = cleaned.toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
