package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.entity.ScalerSearchEntity;
import ca.bc.gov.nrs.scs.backend.model.ScalerResult;
import ca.bc.gov.nrs.scs.backend.model.ScalerSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScalerSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.ScalerSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.specification.ScalerSearchSpecifications;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The scaler search (Queries – Scalers, and the scaler picker), read through JPA as nr-cbr's searches
 * are: paged, sorted and counted in the database. Replaces {@code scs_queries_scalars_vw_pkg}, whose
 * matching {@link ScalerSearchSpecifications} reproduces.
 */
@Service
public class ScalerSearchService {

  /** The most rows one page may hold. */
  static final int MAX_PAGE_SIZE = 200;

  private final ScalerSearchRepository repository;

  public ScalerSearchService(ScalerSearchRepository repository) {
    this.repository = repository;
  }

  @Transactional(readOnly = true)
  public ScalerSearchPage search(
      ScalerSearchSpecifications.Criteria criteria,
      int pageNumber,
      int pageSize,
      List<ScalerSortColumn> sortBy,
      List<SortDirection> sortDirection) {

    // Client-restricted external users see only their own forest client — one client per login, legacy
    // QueriesScalersSearchAction:103's "override if user messed with the form" — so the request's client
    // value is ignored. Internal users search the client they asked for. The Scalers query screen renders
    // the field read-only to match (scalerSearch.jsp:37 did the same, keyed on isRestrictUserToClient()).
    //
    // THE OWNER'S SEARCH IS DELIBERATELY WIDER THAN WHAT IT CAN OPEN. Since 2026-08-20 an owner reaches a
    // scaler record only through an in-force authorization at a site it owns, so a row listed here that
    // holds no such authorization answers 403 when opened. That dead link is accepted rather than filtered
    // out: the client number is the criterion the screen states, and whatever it returns is the correct
    // answer to it. Do not "fix" this by intersecting the result with the scaler scope: that was tried on
    // 2026-08-20 and rejected, because it makes the stated criterion and the applied one differ.
    // (Decision: Jonah, 2026-08-20.)
    String effectiveClientNumber = SecurityContextUtils.isClientRestricted()
        ? SecurityContextUtils.currentUserClientNumber()
        : criteria.clientNumber();

    ScalerSearchSpecifications.Criteria normalised = new ScalerSearchSpecifications.Criteria(
        SCSUtils.upperOrNull(criteria.scalerLicenceNo()),
        // Zero-padded unless it carries a % wildcard, as the package was called.
        SCSUtils.padClientNumberCriterion(effectiveClientNumber),
        criteria.orgUnitNo(),
        SCSUtils.upperOrNull(criteria.clientName()),
        SCSUtils.upperOrNull(criteria.legalFirstName()),
        criteria.trainingType(),
        criteria.licenceTypeCode(),
        criteria.appointmentType());

    PageRequest pageable = PageRequest.of(
        Math.max(pageNumber, 0),
        Math.clamp(pageSize, 1, MAX_PAGE_SIZE),
        order(sortBy, sortDirection));

    Page<ScalerSearchEntity> page =
        repository.findAll(ScalerSearchSpecifications.matching(normalised), pageable);

    return new ScalerSearchPage()
        .content(page.getContent().stream().map(ScalerSearchService::toResult).toList())
        .totalElements(page.getTotalElements())
        .totalPages(page.getTotalPages())
        .pageNumber(page.getNumber())
        .pageSize(page.getSize());
  }

  /** At most this many suggestions (the client picker's limit): enough to pick from, small enough to scan. */
  static final int SUGGESTION_LIMIT = 50;

  /**
   * Scaler type-ahead suggestions for one term (the scaler licence # picker): a licence # or a last or
   * first name starting with it, by licence #. A client-restricted caller is only offered their own
   * client's scaler — the override {@link #search} applies to the client criterion.
   */
  @Transactional(readOnly = true)
  public List<ScalerResult> suggest(String term) {
    if (term == null || term.isBlank()) {
      return List.of();
    }
    String restricted = SecurityContextUtils.isClientRestricted()
        ? SCSUtils.padClientNumberCriterion(SecurityContextUtils.currentUserClientNumber())
        : null;
    return repository
        .findAll(
            ScalerSearchSpecifications.suggesting(term, restricted),
            PageRequest.of(0, SUGGESTION_LIMIT, Sort.by("scalerLicenceNo")))
        .getContent()
        .stream()
        .map(ScalerSearchService::toResult)
        .toList();
  }

  /**
   * The requested header sort, most significant first, then licence #: the legacy default order when
   * nothing is chosen, and a unique tie-break otherwise so a page boundary never falls between rows
   * whose order the database is free to swap.
   */
  static Sort order(List<ScalerSortColumn> sortBy, List<SortDirection> sortDirection) {
    List<Sort.Order> orders = new ArrayList<>();
    Set<ScalerSortColumn> seen = EnumSet.noneOf(ScalerSortColumn.class);
    if (sortBy != null) {
      for (int i = 0; i < sortBy.size(); i++) {
        ScalerSortColumn column = sortBy.get(i);
        if (column == null || !seen.add(column)) {
          continue;
        }
        boolean descending = sortDirection != null
            && i < sortDirection.size()
            && sortDirection.get(i) == SortDirection.DESC;
        String property = property(column);
        orders.add(descending ? Sort.Order.desc(property) : Sort.Order.asc(property));
      }
    }
    if (!seen.contains(ScalerSortColumn.LICENCE)) {
      orders.add(Sort.Order.asc("scalerLicenceNo"));
    }
    return Sort.by(orders);
  }

  private static String property(ScalerSortColumn column) {
    return switch (column) {
      case LICENCE -> "scalerLicenceNo";
      case REG_DIST -> "orgUnitName";
      case LAST_NAME -> "clientName";
      case FIRST_NAME -> "legalFirstName";
      case MIDDLE_NAME -> "legalMiddleName";
      case LICENCE_TYPE -> "licenceType";
      // "00012345 / 00": the client number's order.
      case SCALER_CLIENT_LOC -> "clientNumber";
    };
  }

  private static ScalerResult toResult(ScalerSearchEntity entity) {
    ScalerResult r = new ScalerResult();
    r.setScalerLicenceNo(JsonNullable.of(entity.getScalerLicenceNo()));
    r.setOrgUnitName(JsonNullable.of(entity.getOrgUnitName()));
    r.setClientName(JsonNullable.of(entity.getClientName()));
    r.setLegalFirstName(JsonNullable.of(entity.getLegalFirstName()));
    r.setLegalMiddleName(JsonNullable.of(entity.getLegalMiddleName()));
    r.setLicenceType(JsonNullable.of(entity.getLicenceType()));
    r.setScalerClientLoc(JsonNullable.of(entity.getScalerClientLoc()));
    return r;
  }
}
