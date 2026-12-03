package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.entity.ClientViewEntity;
import ca.bc.gov.nrs.scs.backend.model.Client;
import ca.bc.gov.nrs.scs.backend.model.ClientSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ClientSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.ClientViewRepository;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.specification.ClientSearchSpecifications;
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
 * Client search (Queries › Clients and the client picker), built as nr-cbr's Site Search: a JPA
 * Specification over {@code SCS_CLIENT_VW}, paged, sorted and counted in the database.
 *
 * <p>Replaces {@code scs_client_vw_pkg.search_recs} for this screen. The package returned at most
 * MAXR rows (5000 on DEV, out of 178,685 clients), cut before its ORDER BY, so a broad search could
 * silently miss matches; here every match is reachable by paging. The package stays in use where a
 * single lookup is all that is needed ({@link ca.bc.gov.nrs.scs.backend.repository.ClientRepository}).
 */
@Service
public class ClientService {

  /** As nr-cbr: a page larger than this is clamped, not refused. */
  static final int MAX_PAGE_SIZE = 200;

  private final ClientViewRepository clientViewRepository;

  public ClientService(ClientViewRepository clientViewRepository) {
    this.clientViewRepository = clientViewRepository;
  }

  @Transactional(readOnly = true)
  public ClientSearchPage searchClients(
      ClientSearchSpecifications.Criteria criteria,
      int pageNumber,
      int pageSize,
      List<ClientSortColumn> sortBy,
      List<SortDirection> sortDirection) {

    // Client-restricted external users see only their own forest client, so the request's client
    // number is ignored — the same override the scaler and scale-site searches apply. Also closes the
    // wildcard path: a caller-supplied "%" would otherwise match every client.
    //
    // A deliberate divergence from legacy ClientSearchAction, which never restricted results, taken
    // to honour the matrix's R (ltd) on "Queries – Clients – Results" for IND/OWN.
    String effectiveClientNumber = SecurityContextUtils.isClientRestricted()
        ? SecurityContextUtils.currentUserClientNumber()
        : criteria.clientNumber();

    ClientSearchSpecifications.Criteria normalised = new ClientSearchSpecifications.Criteria(
        SCSUtils.upperOrNull(criteria.client()),
        SCSUtils.upperOrNull(criteria.companyName()),
        SCSUtils.upperOrNull(criteria.lastName()),
        SCSUtils.upperOrNull(criteria.firstName()),
        SCSUtils.upperOrNull(criteria.city()),
        criteria.businessPhone(),
        criteria.cellPhone(),
        SCSUtils.upperOrNull(criteria.emailAddress()),
        // Zero-padded unless it carries a % wildcard, as the package was called.
        SCSUtils.padClientNumberCriterion(effectiveClientNumber),
        SCSUtils.upperOrNull(criteria.clientLocnCode()));

    PageRequest pageable = PageRequest.of(
        Math.max(pageNumber, 0),
        Math.clamp(pageSize, 1, MAX_PAGE_SIZE),
        order(sortBy, sortDirection));

    Page<ClientViewEntity> page = clientViewRepository.findAll(
        ClientSearchSpecifications.matching(normalised), pageable);

    return new ClientSearchPage()
        .content(page.getContent().stream().map(ClientService::toClient).toList())
        .totalElements(page.getTotalElements())
        .totalPages(page.getTotalPages())
        .pageNumber(page.getNumber())
        .pageSize(page.getSize());
  }

  /** Type-ahead terms shorter than this return nothing (nr-cbr's minimum). */
  static final int MIN_SUGGEST_TERM_LENGTH = 3;

  /** At most this many suggestions (nr-cbr's limit): enough to pick from, small enough to scan. */
  static final int SUGGESTION_LIMIT = 50;

  /**
   * Client type-ahead suggestions for one term (nr-cbr's Designated Maintainer picker): digits match a
   * client number, anything else a company name, person's name or city. Each suggestion is a client
   * location; {@code clientLocnCode} limits them to one (Scaler fields pass 00). A client-restricted
   * caller is only ever offered their own client.
   */
  @Transactional(readOnly = true)
  public List<Client> suggestClients(String term, String clientLocnCode) {
    if (term == null || term.trim().length() < MIN_SUGGEST_TERM_LENGTH) {
      return List.of();
    }
    String restricted = SecurityContextUtils.isClientRestricted()
        ? SecurityContextUtils.currentUserClientNumber()
        : null;
    Sort byName = Sort.by("companyName", "lastName", "firstName", "clientNumber", "clientLocnCode");
    return clientViewRepository
        .findAll(
            ClientSearchSpecifications.suggesting(term, clientLocnCode, restricted),
            PageRequest.of(0, SUGGESTION_LIMIT, byName))
        .getContent()
        .stream()
        .map(ClientService::toClient)
        .toList();
  }

  /**
   * The requested header sort, most significant first, then client number + location: the legacy
   * default order when nothing is chosen, and a unique tie-break otherwise so a page boundary never
   * falls between rows whose order the database is free to swap.
   */
  static Sort order(List<ClientSortColumn> sortBy, List<SortDirection> sortDirection) {
    List<Sort.Order> orders = new ArrayList<>();
    Set<ClientSortColumn> seen = EnumSet.noneOf(ClientSortColumn.class);
    if (sortBy != null) {
      for (int i = 0; i < sortBy.size(); i++) {
        ClientSortColumn column = sortBy.get(i);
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
    orders.add(Sort.Order.asc("clientNumber"));
    orders.add(Sort.Order.asc("clientLocnCode"));
    return Sort.by(orders);
  }

  private static List<String> properties(ClientSortColumn column) {
    return switch (column) {
      // "00000001 / 00": the same order as number then location.
      case CLIENT -> List.of("clientNumber", "clientLocnCode");
      case COMPANY_NAME -> List.of("companyName");
      case LAST_NAME -> List.of("lastName");
      case FIRST_NAME -> List.of("firstName");
      case CITY -> List.of("city");
      case BUSINESS_PHONE -> List.of("businessPhone");
      case CELL_PHONE -> List.of("cellPhone");
      case EMAIL_ADDRESS -> List.of("emailAddress");
    };
  }

  private static Client toClient(ClientViewEntity entity) {
    return new Client()
        .client(entity.getClient())
        .companyName(entity.getCompanyName())
        .lastName(entity.getLastName())
        .firstName(entity.getFirstName())
        .city(entity.getCity())
        .businessPhone(entity.getBusinessPhone())
        .cellPhone(entity.getCellPhone())
        .emailAddress(entity.getEmailAddress())
        .clientNumber(entity.getClientNumber())
        .clientLocnCode(entity.getClientLocnCode());
  }
}
