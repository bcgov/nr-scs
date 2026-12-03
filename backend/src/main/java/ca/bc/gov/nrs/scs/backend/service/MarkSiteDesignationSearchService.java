package ca.bc.gov.nrs.scs.backend.service;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.upperOrNull;

import ca.bc.gov.nrs.scs.backend.entity.MarkSiteDesignationSearchEntity;
import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationSearchPage;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationSearchResult;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.MarkSiteDesignationSearchRepository;
import ca.bc.gov.nrs.scs.backend.specification.MarkSiteDesignationSearchSpecifications;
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
 * The mark site designation search (Queries – Mark Site Designations), read through JPA as nr-cbr's
 * searches are: paged, sorted and counted in the database. Replaces
 * {@code scs_haul_mark_auth_srch_vw_pkg.search_recs}, whose matching
 * {@link MarkSiteDesignationSearchSpecifications} reproduces, over the same view.
 *
 * <p>There is no client-restricted override, as the service it replaces had none (legacy's action had
 * none either): the view carries no client to scope by. {@code SCS_INDUSTRY_SCALER} holds
 * {@code MSD_QUERY}, so an external caller sees every designation for the mark, as before.
 */
@Service
public class MarkSiteDesignationSearchService {

  /** The most rows one page may hold. */
  static final int MAX_PAGE_SIZE = 200;

  private final MarkSiteDesignationSearchRepository repository;

  public MarkSiteDesignationSearchService(MarkSiteDesignationSearchRepository repository) {
    this.repository = repository;
  }

  /**
   * One page of the designations for a timber mark, regardless of expiry. The mark is trimmed and
   * upper-cased (legacy's {@code upperCaseStringParams}) and required, as before.
   */
  @Transactional(readOnly = true)
  public MarkSiteDesignationSearchPage search(
      String timberMark,
      int pageNumber,
      int pageSize,
      List<MarkSiteDesignationSortColumn> sortBy,
      List<SortDirection> sortDirection) {
    String normalized = upperOrNull(timberMark);
    if (normalized == null) {
      throw new BadRequestException("Timber Mark is required.");
    }

    PageRequest pageable = PageRequest.of(
        Math.max(pageNumber, 0),
        Math.clamp(pageSize, 1, MAX_PAGE_SIZE),
        order(sortBy, sortDirection));

    Page<MarkSiteDesignationSearchEntity> page = repository.findAll(
        MarkSiteDesignationSearchSpecifications.matching(
            new MarkSiteDesignationSearchSpecifications.Criteria(normalized)),
        pageable);

    return new MarkSiteDesignationSearchPage()
        .content(page.getContent().stream().map(MarkSiteDesignationSearchService::toResult).toList())
        .totalElements(page.getTotalElements())
        .totalPages(page.getTotalPages())
        .pageNumber(page.getNumber())
        .pageSize(page.getSize());
  }

  /**
   * The requested header sort, most significant first. With none, timber mark (the order the page
   * asked the package for: {@code p_primary_sort} 2). Then MSD #, a unique tie-break so a page boundary
   * never falls between rows whose order the database is free to swap.
   */
  static Sort order(List<MarkSiteDesignationSortColumn> sortBy, List<SortDirection> sortDirection) {
    List<Sort.Order> orders = new ArrayList<>();
    Set<MarkSiteDesignationSortColumn> seen = EnumSet.noneOf(MarkSiteDesignationSortColumn.class);
    if (sortBy != null) {
      for (int i = 0; i < sortBy.size(); i++) {
        MarkSiteDesignationSortColumn column = sortBy.get(i);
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
    if (seen.isEmpty()) {
      orders.add(Sort.Order.asc("timberMark"));
    }
    if (!seen.contains(MarkSiteDesignationSortColumn.MSD_NUMBER)) {
      orders.add(Sort.Order.asc("haulingMarkAuthorizationId"));
    }
    return Sort.by(orders);
  }

  private static String property(MarkSiteDesignationSortColumn column) {
    return switch (column) {
      case MSD_NUMBER -> "haulingMarkAuthorizationId";
      case TIMBER_MARK -> "timberMark";
      case EFFECTIVE_DATE -> "effectiveDate";
      case EXPIRY_DATE -> "expiryDate";
      case DESIGNATED_DISTRICT -> "orgUnitName";
    };
  }

  private static MarkSiteDesignationSearchResult toResult(MarkSiteDesignationSearchEntity entity) {
    return new MarkSiteDesignationSearchResult()
        .haulingMarkAuthorizationId(entity.getHaulingMarkAuthorizationId())
        .timberMark(entity.getTimberMark())
        .effectiveDate(entity.getEffectiveDate())
        .expiryDate(entity.getExpiryDate())
        .orgUnitName(entity.getOrgUnitName());
  }
}
