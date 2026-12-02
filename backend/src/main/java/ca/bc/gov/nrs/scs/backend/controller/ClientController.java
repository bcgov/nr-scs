package ca.bc.gov.nrs.scs.backend.controller;

import ca.bc.gov.nrs.scs.backend.constants.Permissions;
import ca.bc.gov.nrs.scs.backend.security.annotations.RequiresPermission;

import ca.bc.gov.nrs.scs.backend.api.ClientApi;
import ca.bc.gov.nrs.scs.backend.model.Client;
import ca.bc.gov.nrs.scs.backend.model.ClientSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ClientSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.specification.ClientSearchSpecifications;
import ca.bc.gov.nrs.scs.backend.ratelimit.RateLimitCategory;
import ca.bc.gov.nrs.scs.backend.ratelimit.RateLimited;
import ca.bc.gov.nrs.scs.backend.service.ClientService;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ClientController implements ClientApi {

  private final ClientService clientService;

  public ClientController(ClientService clientService) {
    this.clientService = clientService;
  }

  @RateLimited(RateLimitCategory.SEARCH)
  @Override
  @RequiresPermission(Permissions.CLIENT_QUERY)
  public ResponseEntity<ClientSearchPage> searchClients(
      String client,
      String companyName,
      String lastName,
      String firstName,
      String city,
      String businessPhone,
      String cellPhone,
      String emailAddress,
      String clientNumber,
      String clientLocnCode,
      Integer pageNumber,
      Integer pageSize,
      List<ClientSortColumn> sortBy,
      List<SortDirection> sortDirection) {
    return ResponseEntity.ok(
        clientService.searchClients(
            new ClientSearchSpecifications.Criteria(
                client,
                companyName,
                lastName,
                firstName,
                city,
                businessPhone,
                cellPhone,
                emailAddress,
                clientNumber,
                clientLocnCode),
            pageNumber == null ? 0 : pageNumber,
            pageSize == null ? 20 : pageSize,
            sortBy,
            sortDirection));
  }

  @RateLimited(RateLimitCategory.SEARCH)
  @Override
  @RequiresPermission(Permissions.CLIENT_QUERY)
  public ResponseEntity<List<Client>> suggestClients(String term, String clientLocnCode) {
    return ResponseEntity.ok(clientService.suggestClients(term, clientLocnCode));
  }
}
