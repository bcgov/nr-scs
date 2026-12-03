package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteSearchEntity;
import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteSearchResult;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.specification.ScaleSiteSearchSpecifications;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The scale site search (Queries – Scale Sites, and the site-number lookups behind the authorization,
 * Mark Site Designation and report screens), read through JPA as nr-cbr's searches are: paged, sorted
 * and counted in the database. Replaces {@code scs_scale_site_search_vw_pkg}, whose matching
 * {@link ScaleSiteSearchSpecifications} reproduces, over the same view.
 */
@Service
public class ScaleSiteSearchService {

  /** The most rows one page may hold. */
  static final int MAX_PAGE_SIZE = 200;

  /** At most this many suggestions (the client picker's limit): enough to pick from, small enough to scan. */
  static final int SUGGESTION_LIMIT = 50;

  /** From this length a term also matches inside a site name, not only at its start. */
  static final int SUGGEST_CONTAINS_MIN_LENGTH = 3;

  private static final Set<String> METHOD_TYPES = Set.of("W", "P", "S", "C");

  private final ScaleSiteSearchRepository repository;

  public ScaleSiteSearchService(ScaleSiteSearchRepository repository) {
    this.repository = repository;
  }

  /** Search criteria as the request gives them. */
  public record Criteria(
      String scaleSiteIdNmbr,
      Long orgUnitNo,
      String siteName,
      String ownerClientNumber,
      String ownerClientLocnCode,
      List<String> methodTypes) {}

  @Transactional(readOnly = true)
  public ScaleSiteSearchPage search(
      Criteria criteria,
      int pageNumber,
      int pageSize,
      List<ScaleSiteSortColumn> sortBy,
      List<SortDirection> sortDirection) {

    // Client-restricted external users see only their own forest client — one client per login,
    // legacy ScaleSiteSearchAction "override if user messed with the form" — so the request's owner
    // client is ignored. Internal users search the owner client they asked for.
    String effectiveOwnerClientNumber = SecurityContextUtils.isClientRestricted()
        ? SecurityContextUtils.currentUserClientNumber()
        : SCSUtils.padClientNumberCriterion(criteria.ownerClientNumber());

    ScaleSiteSearchSpecifications.Criteria normalised = new ScaleSiteSearchSpecifications.Criteria(
        SCSUtils.upperOrNull(criteria.scaleSiteIdNmbr()),
        criteria.orgUnitNo(),
        SCSUtils.upperOrNull(criteria.siteName()),
        effectiveOwnerClientNumber,
        SCSUtils.upperOrNull(criteria.ownerClientLocnCode()),
        methodTypes(criteria.methodTypes()));

    PageRequest pageable = PageRequest.of(
        Math.max(pageNumber, 0),
        Math.clamp(pageSize, 1, MAX_PAGE_SIZE),
        order(sortBy, sortDirection));

    Page<ScaleSiteSearchEntity> page =
        repository.findAll(ScaleSiteSearchSpecifications.matching(normalised), pageable);

    return new ScaleSiteSearchPage()
        .content(page.getContent().stream().map(ScaleSiteSearchService::toResult).toList())
        .totalElements(page.getTotalElements())
        .totalPages(page.getTotalPages())
        .pageNumber(page.getNumber())
        .pageSize(page.getSize());
  }

  /**
   * Scale site type-ahead suggestions for one term (the Scale Site # picker): the sites whose site #
   * starts with the term, then those whose name starts with it (contains it, from
   * {@value #SUGGEST_CONTAINS_MIN_LENGTH} characters), each by site #, without repeats and at most
   * {@value #SUGGESTION_LIMIT}. Site # matches lead, so a site # typed in full heads the list. The term
   * is literal ({@code %} / {@code _} match themselves), and a client-restricted caller is only offered
   * their own client's sites, as the search holds them.
   */
  @Transactional(readOnly = true)
  public List<ScaleSiteSearchResult> suggest(String term) {
    if (term == null || term.isBlank()) {
      return List.of();
    }
    String restricted = SecurityContextUtils.isClientRestricted()
        ? SecurityContextUtils.currentUserClientNumber()
        : null;
    boolean nameContains = term.trim().length() >= SUGGEST_CONTAINS_MIN_LENGTH;
    PageRequest firstPage = PageRequest.of(0, SUGGESTION_LIMIT, Sort.by("scaleSiteIdNmbr"));

    Map<String, ScaleSiteSearchEntity> sites = new LinkedHashMap<>();
    repository.findAll(ScaleSiteSearchSpecifications.suggesting(term, true, false, restricted), firstPage)
        .forEach(site -> sites.putIfAbsent(site.getScaleSiteIdNmbr(), site));
    repository.findAll(ScaleSiteSearchSpecifications.suggesting(term, false, nameContains, restricted), firstPage)
        .forEach(site -> sites.putIfAbsent(site.getScaleSiteIdNmbr(), site));

    return sites.values().stream()
        .limit(SUGGESTION_LIMIT)
        .map(ScaleSiteSearchService::toResult)
        .toList();
  }

  /**
   * The requested header sort, most significant first, then site #: the legacy default order when
   * nothing is chosen, and a unique tie-break otherwise so a page boundary never falls between rows
   * whose order the database is free to swap.
   */
  static Sort order(List<ScaleSiteSortColumn> sortBy, List<SortDirection> sortDirection) {
    List<Sort.Order> orders = new ArrayList<>();
    Set<ScaleSiteSortColumn> seen = EnumSet.noneOf(ScaleSiteSortColumn.class);
    if (sortBy != null) {
      for (int i = 0; i < sortBy.size(); i++) {
        ScaleSiteSortColumn column = sortBy.get(i);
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
    if (!seen.contains(ScaleSiteSortColumn.SITE_NUMBER)) {
      orders.add(Sort.Order.asc("scaleSiteIdNmbr"));
    }
    return Sort.by(orders);
  }

  private static List<String> properties(ScaleSiteSortColumn column) {
    return switch (column) {
      case SITE_NUMBER -> List.of("scaleSiteIdNmbr");
      case REGION -> List.of("region");
      case DISTRICT -> List.of("district");
      case SITE_TYPE -> List.of("methodTypeCodeName");
      case SITE_NAME -> List.of("siteName");
      // "00012345 / 00": client number, then location.
      case SITE_OWNER -> List.of("ownerClientNumber", "ownerClientLocnCode");
    };
  }

  private static Set<String> methodTypes(List<String> requested) {
    Set<String> normalised = new LinkedHashSet<>();
    if (requested == null) {
      return normalised;
    }
    for (String methodType : requested) {
      if (methodType == null || methodType.isBlank()) {
        continue;
      }
      String value = SCSUtils.upperOrNull(methodType);
      if (!METHOD_TYPES.contains(value)) {
        throw new BadRequestException("Invalid methodTypes value: " + methodType);
      }
      normalised.add(value);
    }
    return normalised;
  }

  private static ScaleSiteSearchResult toResult(ScaleSiteSearchEntity entity) {
    return new ScaleSiteSearchResult()
        .scaleSiteIdNmbr(entity.getScaleSiteIdNmbr())
        .siteName(entity.getSiteName())
        .region(entity.getRegion())
        .district(entity.getDistrict())
        .methodTypeCodeName(entity.getMethodTypeCodeName())
        .ownerClientNumber(entity.getOwnerClientNumber())
        .ownerClientLocnCode(entity.getOwnerClientLocnCode());
  }
}
