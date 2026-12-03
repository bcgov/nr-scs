package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteRiskAssessmentSearchEntity;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchResult;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteRiskAssessmentSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.specification.ScaleSiteRiskAssessmentSearchSpecifications;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The scale site risk assessment search (Queries – Scale Site Risk Assessments), read through JPA as
 * nr-cbr's searches are: paged, sorted and counted in the database. Replaces
 * {@code scs_risk_scale_site_vw_pkg.search_recs}, whose matching
 * {@link ScaleSiteRiskAssessmentSearchSpecifications} reproduces, over the same view.
 */
@Service
public class ScaleSiteRiskAssessmentSearchService {

  /** The most rows one page may hold. */
  static final int MAX_PAGE_SIZE = 200;

  /** The site types this view flags (it has no Cruise Based flag). */
  private static final Set<String> METHOD_TYPES = Set.of("W", "P", "S");

  private final ScaleSiteRiskAssessmentSearchRepository repository;

  public ScaleSiteRiskAssessmentSearchService(ScaleSiteRiskAssessmentSearchRepository repository) {
    this.repository = repository;
  }

  /** Search criteria as the request gives them. */
  public record Criteria(
      String riskQuestionnaireId,
      String riskTypeCode,
      String completeInd,
      String scaleSiteIdNmbr,
      Long orgUnitNo,
      List<String> methodTypes,
      String siteName,
      String ownerClientNumber,
      String ownerClientLocnCode) {}

  @Transactional(readOnly = true)
  public ScaleSiteRiskAssessmentSearchPage search(
      Criteria criteria,
      int pageNumber,
      int pageSize,
      List<ScaleSiteRiskAssessmentSortColumn> sortBy,
      List<SortDirection> sortDirection) {

    var id = SCSUtils.parseRiskQuestionnaireId(criteria.riskQuestionnaireId());

    // Client-restricted external users see only their own forest client, so the request's owner client
    // is ignored — the same override ScaleSiteSearchService.search applies. No external role reaches
    // this search today (the Scale Site Owner was given _ASSESSMENT_READ without _ASSESSMENT_QUERY on
    // 2026-09-03, so it works from the scale-site record instead), but the override stays: it is the
    // precondition for granting the permission, and removing it would silently re-open the hole.
    String effectiveOwnerClientNumber = SecurityContextUtils.isClientRestricted()
        ? SecurityContextUtils.currentUserClientNumber()
        : SCSUtils.padClientNumberCriterion(criteria.ownerClientNumber());

    ScaleSiteRiskAssessmentSearchSpecifications.Criteria normalised =
        new ScaleSiteRiskAssessmentSearchSpecifications.Criteria(
            id.exactId(),
            id.wildcardPattern(),
            SCSUtils.upperOrNull(criteria.riskTypeCode()),
            SCSUtils.upperOrNull(criteria.completeInd()),
            SCSUtils.upperOrNull(criteria.scaleSiteIdNmbr()),
            criteria.orgUnitNo(),
            methodTypes(criteria.methodTypes()),
            siteNamePattern(criteria.siteName()),
            effectiveOwnerClientNumber,
            SCSUtils.upperOrNull(criteria.ownerClientLocnCode()));

    PageRequest pageable = PageRequest.of(
        Math.max(pageNumber, 0),
        Math.clamp(pageSize, 1, MAX_PAGE_SIZE),
        order(sortBy, sortDirection));

    Page<ScaleSiteRiskAssessmentSearchEntity> page =
        repository.findAll(ScaleSiteRiskAssessmentSearchSpecifications.matching(normalised), pageable);

    return new ScaleSiteRiskAssessmentSearchPage()
        .content(page.getContent().stream().map(ScaleSiteRiskAssessmentSearchService::toResult).toList())
        .totalElements(page.getTotalElements())
        .totalPages(page.getTotalPages())
        .pageNumber(page.getNumber())
        .pageSize(page.getSize());
  }

  /**
   * The requested header sort, most significant first, then assessment ID: the legacy default order
   * when nothing is chosen, and a unique tie-break otherwise so a page boundary never falls between rows
   * whose order the database is free to swap.
   */
  static Sort order(List<ScaleSiteRiskAssessmentSortColumn> sortBy, List<SortDirection> sortDirection) {
    List<Sort.Order> orders = new ArrayList<>();
    Set<ScaleSiteRiskAssessmentSortColumn> seen = EnumSet.noneOf(ScaleSiteRiskAssessmentSortColumn.class);
    if (sortBy != null) {
      for (int i = 0; i < sortBy.size(); i++) {
        ScaleSiteRiskAssessmentSortColumn column = sortBy.get(i);
        if (column == null || !seen.add(column)) {
          continue;
        }
        boolean descending = sortDirection != null
            && i < sortDirection.size()
            && sortDirection.get(i) == SortDirection.DESC;
        for (String property : properties(column)) {
          orders.add(descending ? Sort.Order.desc(property) : Sort.Order.asc(property));
        }
      }
    }
    if (!seen.contains(ScaleSiteRiskAssessmentSortColumn.ASSESSMENT_ID)) {
      orders.add(Sort.Order.asc("riskQuestionnaireId"));
    }
    return Sort.by(orders);
  }

  private static List<String> properties(ScaleSiteRiskAssessmentSortColumn column) {
    return switch (column) {
      case ASSESSMENT_ID -> List.of("riskQuestionnaireId");
      // "9 / 63": rating, then max rating.
      case RATING -> List.of("riskRating", "maxRiskRating");
      // "1 / 7": responses, then questions.
      case RESPONSES -> List.of("numResp", "questCount");
      // The level's description, as the legacy "Level" sort (code 8).
      case LEVEL -> List.of("codeDescription");
      // "0-11": low, then high.
      case RANGE -> List.of("rangeLowValue", "rangeHighValue");
      case VERSION -> List.of("versionNo");
      case SITE_NUMBER -> List.of("scaleSiteIdNmbr");
      case SITE_NAME -> List.of("siteName");
      // "ROM - Prince George Natural Resource District", as shown (the legacy "Reg / Dist" sort, 22).
      case REG_DIST -> List.of("district");
      case SITE_TYPE -> List.of("methodTypeCodeName");
      // "00001517 / 00": client number, then location.
      case SITE_OWNER -> List.of("ownerClientNumber", "ownerClientLocnCode");
    };
  }

  /** W, P and/or S, upper-cased; anything else is dropped, as the search always has. */
  private static Set<String> methodTypes(List<String> requested) {
    Set<String> normalised = new LinkedHashSet<>();
    if (requested == null) {
      return normalised;
    }
    for (String methodType : requested) {
      String value = SCSUtils.upperOrNull(methodType);
      if (value != null && METHOD_TYPES.contains(value)) {
        normalised.add(value);
      }
    }
    return normalised;
  }

  /** Upper-cased; a name with {@code %} is a contains match ({@code scale%} → {@code %SCALE%}). */
  private static String siteNamePattern(String siteName) {
    String normalised = SCSUtils.upperOrNull(siteName);
    if (normalised == null || !normalised.contains("%")) {
      return normalised;
    }
    String withLeading = normalised.startsWith("%") ? normalised : "%" + normalised;
    return withLeading.endsWith("%") ? withLeading : withLeading + "%";
  }

  private static ScaleSiteRiskAssessmentSearchResult toResult(ScaleSiteRiskAssessmentSearchEntity entity) {
    return new ScaleSiteRiskAssessmentSearchResult()
        .riskQuestionnaireId(entity.getRiskQuestionnaireId())
        .riskRating(entity.getRiskRating())
        .scaleSiteIdNmbr(entity.getScaleSiteIdNmbr())
        .versionNo(entity.getVersionNo())
        .maxRiskRating(entity.getMaxRiskRating())
        .ratingDescription(entity.getRatingDescription())
        .riskTypeCode(entity.getRiskTypeCode())
        .codeDescription(entity.getCodeDescription())
        .rangeLowValue(entity.getRangeLowValue())
        .rangeHighValue(entity.getRangeHighValue())
        .numResp(entity.getNumResp())
        .questCount(entity.getQuestCount())
        .completeInd(entity.getCompleteInd())
        .orgUnitNo(entity.getOrgUnitNo())
        .methodTypeCodeName(entity.getMethodTypeCodeName())
        .ownerClientNumber(entity.getOwnerClientNumber())
        .ownerClientLocnCode(entity.getOwnerClientLocnCode())
        .siteName(entity.getSiteName())
        .district(entity.getDistrict());
  }
}
