package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.entity.ScalerRiskAssessmentSearchEntity;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSearchResult;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRiskAssessmentSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.specification.ScalerRiskAssessmentSearchSpecifications;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The scaler risk assessment search (Queries – Scaler Risk Assessments), read through JPA as nr-cbr's
 * searches are: paged, sorted and counted in the database. Replaces
 * {@code scs_risk_scaler_vw_pkg.search_recs}, whose matching
 * {@link ScalerRiskAssessmentSearchSpecifications} reproduces, over the same view.
 */
@Service
public class ScalerRiskAssessmentSearchService {

  /** The most rows one page may hold. */
  static final int MAX_PAGE_SIZE = 200;

  private final ScalerRiskAssessmentSearchRepository repository;

  public ScalerRiskAssessmentSearchService(ScalerRiskAssessmentSearchRepository repository) {
    this.repository = repository;
  }

  /** Search criteria as the request gives them. */
  public record Criteria(
      String riskQuestionnaireId,
      String riskTypeCode,
      String completeInd,
      String scalerLicenceNo,
      Long orgUnitNo,
      String clientNumber,
      String scalerLicenceTypeCode) {}

  @Transactional(readOnly = true)
  public ScalerRiskAssessmentSearchPage search(
      Criteria criteria,
      int pageNumber,
      int pageSize,
      List<ScalerRiskAssessmentSortColumn> sortBy,
      List<SortDirection> sortDirection) {

    var id = SCSUtils.parseRiskQuestionnaireId(criteria.riskQuestionnaireId());

    // Client-restricted external users see only their own forest client, so the request's client value
    // is ignored — the same override ScalerService.searchScalers applies. No external role reaches this
    // search today (the Industry Scaler was given _ASSESSMENT_READ without _ASSESSMENT_QUERY on
    // 2026-09-03, so it works from the scaler record instead), but the override stays: it is the
    // precondition for granting the permission, and removing it would silently re-open the hole.
    // Internal users search what they asked for.
    String effectiveClientNumber = SecurityContextUtils.isClientRestricted()
        ? SecurityContextUtils.currentUserClientNumber()
        : SCSUtils.upperOrNull(criteria.clientNumber());

    ScalerRiskAssessmentSearchSpecifications.Criteria normalised =
        new ScalerRiskAssessmentSearchSpecifications.Criteria(
            id.exactId(),
            id.wildcardPattern(),
            SCSUtils.upperOrNull(criteria.riskTypeCode()),
            SCSUtils.upperOrNull(criteria.completeInd()),
            SCSUtils.upperOrNull(criteria.scalerLicenceNo()),
            criteria.orgUnitNo(),
            effectiveClientNumber,
            SCSUtils.upperOrNull(criteria.scalerLicenceTypeCode()));

    PageRequest pageable = PageRequest.of(
        Math.max(pageNumber, 0),
        Math.clamp(pageSize, 1, MAX_PAGE_SIZE),
        order(sortBy, sortDirection));

    Page<ScalerRiskAssessmentSearchEntity> page =
        repository.findAll(ScalerRiskAssessmentSearchSpecifications.matching(normalised), pageable);

    return new ScalerRiskAssessmentSearchPage()
        .content(page.getContent().stream().map(ScalerRiskAssessmentSearchService::toResult).toList())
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
  static Sort order(List<ScalerRiskAssessmentSortColumn> sortBy, List<SortDirection> sortDirection) {
    List<Sort.Order> orders = new ArrayList<>();
    Set<ScalerRiskAssessmentSortColumn> seen = EnumSet.noneOf(ScalerRiskAssessmentSortColumn.class);
    if (sortBy != null) {
      for (int i = 0; i < sortBy.size(); i++) {
        ScalerRiskAssessmentSortColumn column = sortBy.get(i);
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
    if (!seen.contains(ScalerRiskAssessmentSortColumn.ASSESSMENT_ID)) {
      orders.add(Sort.Order.asc("riskQuestionnaireId"));
    }
    return Sort.by(orders);
  }

  private static List<String> properties(ScalerRiskAssessmentSortColumn column) {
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
      case LICENCE_NUMBER -> List.of("scalerLicenceNo");
      // "00047212 / 00": the client number (the location is always 00).
      case SCALER_CLIENT -> List.of("scalerClientLoc");
      case REG_DIST -> List.of("orgUnitName");
      case CLIENT_NAME -> List.of("clientName");
    };
  }

  private static ScalerRiskAssessmentSearchResult toResult(ScalerRiskAssessmentSearchEntity entity) {
    return new ScalerRiskAssessmentSearchResult()
        .riskQuestionnaireId(entity.getRiskQuestionnaireId())
        .riskRating(entity.getRiskRating())
        .maxRiskRating(entity.getMaxRiskRating())
        .numResp(entity.getNumResp())
        .questCount(entity.getQuestCount())
        .riskTypeCode(entity.getRiskTypeCode())
        .codeDescription(entity.getCodeDescription())
        .rangeLowValue(entity.getRangeLowValue())
        .rangeHighValue(entity.getRangeHighValue())
        .versionNo(entity.getVersionNo())
        .scalerLicenceNo(entity.getScalerLicenceNo())
        .scalerClientLoc(entity.getScalerClientLoc())
        .orgUnitName(entity.getOrgUnitName())
        .clientName(entity.getClientName());
  }
}
