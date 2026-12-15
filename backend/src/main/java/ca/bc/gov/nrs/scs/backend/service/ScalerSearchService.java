package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.entity.ScalerSearchEntity;
import ca.bc.gov.nrs.scs.backend.model.ScalerResult;
import ca.bc.gov.nrs.scs.backend.model.ScalerSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScalerSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.ScalerSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.specification.ScalerSearchSpecifications;
import ca.bc.gov.nrs.scs.backend.util.HeaderSort;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.SortedSet;
import java.util.TreeSet;
import java.util.regex.Pattern;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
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
  private final OwnerAuthorizedScalers ownerAuthorizedScalers;

  public ScalerSearchService(
      ScalerSearchRepository repository, OwnerAuthorizedScalers ownerAuthorizedScalers) {
    this.repository = repository;
    this.ownerAuthorizedScalers = ownerAuthorizedScalers;
  }

  @Transactional(readOnly = true)
  public ScalerSearchPage search(
      ScalerSearchSpecifications.Criteria criteria,
      int pageNumber,
      int pageSize,
      List<ScalerSortColumn> sortBy,
      List<SortDirection> sortDirection) {

    // A Scale Site Owner sees scalers as licence numbers only: those authorized at its sites, searched
    // by licence # alone (business decision, 2026-12-15). See searchAuthorizedLicences.
    if (SecurityContextUtils.seesScalerLicencesOnly()) {
      return searchAuthorizedLicences(
          criteria.scalerLicenceNo(), pageNumber, pageSize, sortBy, sortDirection);
    }

    // An Industry Scaler sees only their own forest client — one client per login, legacy
    // QueriesScalersSearchAction:103's "override if user messed with the form" — so the request's client
    // value is ignored. Internal users search the client they asked for. The Scalers query screen renders
    // the field read-only to match (scalerSearch.jsp:37 did the same, keyed on isRestrictUserToClient()).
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

  /**
   * The Scale Site Owner's Scalers search: the licence numbers of the scalers currently authorized at the
   * owner's sites ({@link OwnerAuthorizedScalers}), and nothing else about them — no name, district,
   * licence type or client. The business decided this on 2026-12-15, on privacy grounds: it is what the
   * public Harvest Billing System page shows. Added to them is the owner's OWN client's scaler (an owner
   * who is personally a licensed scaler), shown in full: it is the owner's own data, and the one row it
   * may open (decided 2026-12-15). Legacy listed only that own-client scaler.
   *
   * <p>Only the licence # criterion applies, with the search's own matching ({@code %} / {@code _}
   * wildcards, otherwise exact). Every other criterion is ignored, as is a sort on anything but the
   * licence #: filtering or ordering by a name would tell the owner which licence belongs to whom. The
   * list is built from the authorization coverage rather than the scaler search's view, which drops some
   * scalers, and is paged here: it is one owner's scalers, never a large set.
   */
  private ScalerSearchPage searchAuthorizedLicences(
      String licenceCriterion,
      int pageNumber,
      int pageSize,
      List<ScalerSortColumn> sortBy,
      List<SortDirection> sortDirection) {
    Pattern licencePattern = likePattern(SCSUtils.upperOrNull(SCSUtils.trimToNull(licenceCriterion)));
    String ownerClient = SecurityContextUtils.currentUserClientNumber();
    Set<String> ownLicences = ownerAuthorizedScalers.ownLicenceNumbers(ownerClient);
    SortedSet<String> visible = new TreeSet<>(ownerAuthorizedScalers.licenceNumbers(ownerClient));
    visible.addAll(ownLicences);
    List<String> licences = new ArrayList<>(visible.stream()
        .filter(licence -> licencePattern == null || licencePattern.matcher(licence).matches())
        .toList());
    if (licenceDescending(sortBy, sortDirection)) {
      Collections.reverse(licences);
    }

    int size = Math.clamp(pageSize, 1, MAX_PAGE_SIZE);
    int page = Math.max(pageNumber, 0);
    int from = (int) Math.min((long) page * size, licences.size());
    int to = Math.min(from + size, licences.size());
    return new ScalerSearchPage()
        .content(ownerRows(licences.subList(from, to), ownLicences))
        .totalElements((long) licences.size())
        .totalPages((licences.size() + size - 1) / size)
        .pageNumber(page)
        .pageSize(size);
  }

  /**
   * An owner's rows, in the order given: its own client's scaler in full, as the search shows it to
   * anyone, and every other scaler as its licence # alone.
   */
  private List<ScalerResult> ownerRows(List<String> licences, Set<String> ownLicences) {
    List<String> own = licences.stream().filter(ownLicences::contains).toList();
    Map<String, ScalerResult> ownRows = new HashMap<>();
    if (!own.isEmpty()) {
      repository.findAll(licenceIn(own))
          .forEach(entity -> ownRows.put(entity.getScalerLicenceNo(), toResult(entity)));
    }
    return licences.stream()
        .map(licence -> ownRows.getOrDefault(licence, licenceOnly(licence)))
        .toList();
  }

  private static Specification<ScalerSearchEntity> licenceIn(List<String> licences) {
    return (root, query, cb) -> root.get(ScalerSearchEntity.SCALER_LICENCE_NO_ATTRIBUTE).in(licences);
  }

  /** Whether the header sort asks for licence # descending; any other column is ignored. */
  private static boolean licenceDescending(
      List<ScalerSortColumn> sortBy, List<SortDirection> sortDirection) {
    if (sortBy == null) {
      return false;
    }
    int index = sortBy.indexOf(ScalerSortColumn.LICENCE);
    return index >= 0
        && sortDirection != null
        && index < sortDirection.size()
        && sortDirection.get(index) == SortDirection.DESC;
  }

  /**
   * The search's licence # matching (SQL {@code LIKE}: {@code %} any run, {@code _} one character,
   * anything else literal) as a regular expression, for matching in memory. Null for no criterion.
   */
  static Pattern likePattern(String like) {
    if (like == null) {
      return null;
    }
    StringBuilder regex = new StringBuilder();
    for (char c : like.toCharArray()) {
      switch (c) {
        case '%' -> regex.append(".*");
        case '_' -> regex.append('.');
        default -> regex.append(Pattern.quote(String.valueOf(c)));
      }
    }
    return Pattern.compile(regex.toString(), Pattern.DOTALL);
  }

  /** A result row carrying the licence # alone — all a Scale Site Owner may see of another's scaler. */
  private static ScalerResult licenceOnly(String licence) {
    ScalerResult r = new ScalerResult();
    r.setScalerLicenceNo(JsonNullable.of(licence));
    return r;
  }

  /** At most this many suggestions (the client picker's limit): enough to pick from, small enough to scan. */
  static final int SUGGESTION_LIMIT = 50;

  /**
   * Scaler type-ahead suggestions for one term (the scaler licence # picker): a licence # or a last or
   * first name starting with it, by licence #. An Industry Scaler is only offered their own client's
   * scaler — the override {@link #search} applies to the client criterion — and a Scale Site Owner only
   * the licence numbers authorized at its sites, matched on the licence # alone.
   */
  @Transactional(readOnly = true)
  public List<ScalerResult> suggest(String term) {
    if (term == null || term.isBlank()) {
      return List.of();
    }
    if (SecurityContextUtils.seesScalerLicencesOnly()) {
      // The owner's scalers, matched on the licence # alone — as its search (searchAuthorizedLicences).
      String prefix = term.trim().toUpperCase(Locale.ROOT);
      String ownerClient = SecurityContextUtils.currentUserClientNumber();
      Set<String> ownLicences = ownerAuthorizedScalers.ownLicenceNumbers(ownerClient);
      SortedSet<String> visible = new TreeSet<>(ownerAuthorizedScalers.licenceNumbers(ownerClient));
      visible.addAll(ownLicences);
      return ownerRows(
          visible.stream()
              .filter(licence -> licence.toUpperCase(Locale.ROOT).startsWith(prefix))
              .limit(SUGGESTION_LIMIT)
              .toList(),
          ownLicences);
    }
    String restricted = SecurityContextUtils.isClientRestricted()
        ? SCSUtils.padClientNumberCriterion(SecurityContextUtils.currentUserClientNumber())
        : null;
    return repository
        .findAll(
            ScalerSearchSpecifications.suggesting(term, restricted),
            PageRequest.of(0, SUGGESTION_LIMIT, Sort.by(ScalerSearchEntity.SCALER_LICENCE_NO_ATTRIBUTE)))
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
    HeaderSort<ScalerSortColumn> sort = HeaderSort.of(
        ScalerSortColumn.class, sortBy, sortDirection, c -> List.of(property(c)));
    if (!sort.has(ScalerSortColumn.LICENCE)) {
      sort.thenAsc(ScalerSearchEntity.SCALER_LICENCE_NO_ATTRIBUTE);
    }
    return sort.toSort();
  }

  private static String property(ScalerSortColumn column) {
    return switch (column) {
      case LICENCE -> ScalerSearchEntity.SCALER_LICENCE_NO_ATTRIBUTE;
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
