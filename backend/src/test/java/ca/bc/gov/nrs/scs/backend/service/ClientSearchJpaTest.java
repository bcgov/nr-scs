package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.entity.ClientViewEntity;
import ca.bc.gov.nrs.scs.backend.model.ClientSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ClientSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.security.ScsAuthenticationToken;
import ca.bc.gov.nrs.scs.backend.security.UserAccessScope;
import ca.bc.gov.nrs.scs.backend.specification.ClientSearchSpecifications.Criteria;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * The client search (ClientService + ClientSearchSpecifications + ClientViewRepository) run against
 * H2, as nr-cbr tests its searches.
 *
 * <p>H2 rather than Oracle, so this is not a test of Oracle behaviour: it proves the Specification
 * builds the intended WHERE clause and that paging, sorting and the restricted-user override work.
 * The table is created from the entity ({@code ddl-auto=create-drop}, test only); in Oracle it is the
 * view {@code THE.SCS_CLIENT_VW}.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ClientService.class)
class ClientSearchJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ClientService service;

  @BeforeEach
  void seed() {
    persist("00000021", "00", "ACME LOGGING LTD.", null, null, "PRINCE GEORGE");
    persist("00000021", "01", "ACME LOGGING LTD.", null, null, "QUESNEL");
    persist("00000022", "00", "BRAVO TIMBER", null, null, "VICTORIA");
    persist("00001074", "00", null, "SMITH", "ALEX", "KAMLOOPS");
    persist("00002500", "00", "CHARLIE CO.", "SMITHERS", "JO", "SMITHERS");
    em.flush();
    em.clear();
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  private void persist(
      String number, String locn, String company, String last, String first, String city) {
    em.persist(new ClientViewEntity(number, locn, company, last, first, city, null, null, null));
  }

  private static Criteria criteria() {
    return new Criteria(null, null, null, null, null, null, null, null, null, null);
  }

  private static Criteria companyName(String value) {
    return new Criteria(null, value, null, null, null, null, null, null, null, null);
  }

  private static Criteria clientNumber(String number, String locn) {
    return new Criteria(null, null, null, null, null, null, null, null, number, locn);
  }

  private ClientSearchPage search(Criteria criteria) {
    return service.searchClients(criteria, 0, 20, null, null);
  }

  private static List<String> clients(ClientSearchPage page) {
    return page.getContent().stream().map(c -> c.getClient().orElse(null)).toList();
  }

  @Test
  void noCriteria_returnsEveryClient_inClientOrder() {
    ClientSearchPage page = search(criteria());

    assertThat(page.getTotalElements()).isEqualTo(5);
    assertThat(clients(page)).containsExactly(
        "00000021 / 00", "00000021 / 01", "00000022 / 00", "00001074 / 00", "00002500 / 00");
  }

  @Test
  void companyName_isACaseInsensitiveContains() {
    assertThat(clients(search(companyName("logging"))))
        .containsExactly("00000021 / 00", "00000021 / 01");
  }

  @Test
  void lastName_isAContains_soSmithAlsoMatchesSmithers() {
    Criteria last = new Criteria(null, null, "smith", null, null, null, null, null, null, null);

    assertThat(clients(search(last))).containsExactly("00001074 / 00", "00002500 / 00");
  }

  @Test
  void clientNumber_isZeroPadded_andMatchesExactly() {
    assertThat(clients(search(clientNumber("21", null))))
        .containsExactly("00000021 / 00", "00000021 / 01");
  }

  @Test
  void clientNumberAndLocation_narrowToOneClient() {
    assertThat(clients(search(clientNumber("21", "01")))).containsExactly("00000021 / 01");
  }

  @Test
  void clientNumberWildcard_isPassedToLike() {
    assertThat(clients(search(clientNumber("0000002%", null))))
        .containsExactly("00000021 / 00", "00000021 / 01", "00000022 / 00");
  }

  @Test
  void criteria_combineWithAnd() {
    Criteria both = new Criteria(null, "acme", null, null, "QUES", null, null, null, null, null);

    assertThat(clients(search(both))).containsExactly("00000021 / 01");
  }

  @Test
  void pages_areCountedAndSliced_inTheDatabase() {
    ClientSearchPage second = service.searchClients(criteria(), 1, 2, null, null);

    assertThat(second.getTotalElements()).isEqualTo(5);
    assertThat(second.getTotalPages()).isEqualTo(3);
    assertThat(second.getPageNumber()).isEqualTo(1);
    assertThat(clients(second)).containsExactly("00000022 / 00", "00001074 / 00");
  }

  @Test
  void pageSize_isClampedTo200() {
    assertThat(service.searchClients(criteria(), 0, 5000, null, null).getPageSize()).isEqualTo(200);
  }

  @Test
  void headerSort_ordersByTheChosenColumn_thenByClient() {
    ClientSearchPage page = service.searchClients(
        criteria(), 0, 20, List.of(ClientSortColumn.CITY), List.of(SortDirection.DESC));

    assertThat(page.getContent().stream().map(c -> c.getCity().orElse(null)).toList())
        .containsExactly("VICTORIA", "SMITHERS", "QUESNEL", "PRINCE GEORGE", "KAMLOOPS");
  }

  @Test
  void headerSort_tiesBreakOnClient_soPagesAreStable() {
    // Both ACME rows share a company name; the client tie-break keeps them in a fixed order.
    ClientSearchPage page = service.searchClients(
        companyName("acme"), 0, 20, List.of(ClientSortColumn.COMPANY_NAME), List.of(SortDirection.ASC));

    assertThat(clients(page)).containsExactly("00000021 / 00", "00000021 / 01");
  }

  @Test
  void clientRestrictedUser_onlyEverSeesTheirOwnClient() {
    SecurityContextHolder.getContext().setAuthentication(new ScsAuthenticationToken(
        "guid", List.of(), UserAccessScope.ofClients(Set.of("00001074"))));

    assertThat(clients(search(criteria()))).containsExactly("00001074 / 00");
    // A wildcard or another client's number cannot widen it.
    assertThat(clients(search(clientNumber("%", null)))).containsExactly("00001074 / 00");
    assertThat(clients(search(clientNumber("00000021", null)))).containsExactly("00001074 / 00");
  }

  // ---- type-ahead suggestions (nr-cbr's client picker) ----

  private List<String> suggest(String term, String locn) {
    return service.suggestClients(term, locn).stream().map(c -> c.getClient().orElse(null)).toList();
  }

  @Test
  void suggest_shortTerms_returnNothing() {
    assertThat(suggest("ac", null)).isEmpty();
    assertThat(suggest("  ", null)).isEmpty();
    assertThat(suggest(null, null)).isEmpty();
  }

  @Test
  void suggest_text_matchesCompanyPersonOrCity_caseInsensitively_byName() {
    assertThat(suggest("acme", null)).containsExactly("00000021 / 00", "00000021 / 01");
    // "SMITH" is a last name for one client and part of a city for another.
    assertThat(suggest("smith", null)).containsExactlyInAnyOrder("00001074 / 00", "00002500 / 00");
    assertThat(suggest("quesnel", null)).containsExactly("00000021 / 01");
  }

  @Test
  void suggest_digits_matchAClientNumberContainingThem() {
    assertThat(suggest("107", null)).containsExactly("00001074 / 00");
    assertThat(suggest("0000002", null)).containsExactly("00000021 / 00", "00000021 / 01", "00000022 / 00");
  }

  @Test
  void suggest_canBeLimitedToOneLocation_asScalerFieldsAre() {
    assertThat(suggest("acme", "00")).containsExactly("00000021 / 00");
  }

  @Test
  void suggest_clientRestrictedUser_isOnlyOfferedTheirOwnClient() {
    SecurityContextHolder.getContext().setAuthentication(new ScsAuthenticationToken(
        "guid", List.of(), UserAccessScope.ofClients(Set.of("00001074"))));

    assertThat(suggest("smith", null)).containsExactly("00001074 / 00");
    assertThat(suggest("acme", null)).isEmpty();
  }
}
