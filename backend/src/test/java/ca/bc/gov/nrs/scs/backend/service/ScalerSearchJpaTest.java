package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.constants.Roles;
import ca.bc.gov.nrs.scs.backend.exception.ForbiddenException;
import ca.bc.gov.nrs.scs.backend.model.ScalerResult;
import ca.bc.gov.nrs.scs.backend.model.ScalerSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScalerSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.repository.ScalerSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.ScsAuthenticationToken;
import ca.bc.gov.nrs.scs.backend.security.UserAccessScope;
import ca.bc.gov.nrs.scs.backend.specification.ScalerSearchSpecifications;
import ca.bc.gov.nrs.scs.backend.specification.ScalerSearchSpecifications.Criteria;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * The scaler search (ScalerSearchService + ScalerSearchSpecifications + the @Subselect entities) run
 * against H2, as nr-cbr tests its searches and as {@code ClientSearchJpaTest} does.
 *
 * <p>H2, not Oracle: this proves the Specification's WHERE clause, the paging and sorting, and the
 * restricted-user override. That the entity's SQL equals the legacy view was established against the
 * package on DEV (all 6,312 scalers, every column). The tables under the entities are created here;
 * {@code SCALER_LICENCE_TYPE_CODE} comes from its code-table entity ({@code ddl-auto=create-drop}).
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerSearchService.class)
class ScalerSearchJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScalerSearchService service;
  @Autowired private ScalerSearchRepository repository;
  @MockitoBean private OwnerAuthorizedScalers ownerAuthorizedScalers;

  @BeforeEach
  void seed() {
    // Hibernate creates the scaler tables from the Create Scaler write entities (entity/scaler); this
    // search reads its own narrower shape of them, so they are replaced.
    for (String table : List.of(
        "SCALER", "SCALER_ASSIGNED_LIC_TYPE", "SCALER_LICENCE_ATTRIBUTE", "SCALER_TRAINING")) {
      sql("DROP TABLE IF EXISTS " + table);
    }
    for (String ddl : List.of(
        "CREATE TABLE IF NOT EXISTS SCALER (SCALER_LICENCE_NO VARCHAR(4) PRIMARY KEY,"
            + " CLIENT_NUMBER VARCHAR(8), ORG_UNIT_NO NUMERIC(10))",
        "CREATE TABLE IF NOT EXISTS ORG_UNIT (ORG_UNIT_NO NUMERIC(10) PRIMARY KEY, ORG_UNIT_NAME VARCHAR(100))",
        "CREATE TABLE IF NOT EXISTS V_CLIENT_PUBLIC (CLIENT_NUMBER VARCHAR(8) PRIMARY KEY,"
            + " CLIENT_NAME VARCHAR(60), LEGAL_FIRST_NAME VARCHAR(30), LEGAL_MIDDLE_NAME VARCHAR(30))",
        "CREATE TABLE IF NOT EXISTS SCALER_ASSIGNED_LIC_TYPE (SCALER_LICENCE_NO VARCHAR(4),"
            + " SCALER_LICENCE_TYPE_CODE VARCHAR(4))",
        "CREATE TABLE IF NOT EXISTS SCALER_LICENCE_ATTRIBUTE (SCALER_LICENCE_NO VARCHAR(4),"
            + " SCALER_APPOINTMENT_TYPE VARCHAR(4))",
        "CREATE TABLE IF NOT EXISTS SCALER_TRAINING (SCALER_LICENCE_NO VARCHAR(4),"
            + " SCALER_TRAINING_TYPE_ID VARCHAR(4))")) {
      sql(ddl);
    }

    sql("INSERT INTO SCALER_LICENCE_TYPE_CODE (SCALER_LICENCE_TYPE_CODE, DESCRIPTION, EFFECTIVE_DATE, EXPIRY_DATE)"
        + " VALUES ('SCS', 'Scaling', DATE '2000-01-01', DATE '9999-12-31'),"
        + " ('WA', 'Waste', DATE '2000-01-01', DATE '9999-12-31')");
    sql("INSERT INTO ORG_UNIT VALUES (50, 'Quesnel Natural Resource District'),"
        + " (60, 'Cascades Natural Resource District')");
    sql("INSERT INTO V_CLIENT_PUBLIC VALUES ('00109772', 'WENTZEL', 'ANASTAS', 'Caitlyn'),"
        + " ('00051857', 'WENTZLOFF', 'ELLA', NULL), ('00048273', 'FINONA', 'VENITA', 'Madeleine'),"
        + " ('00001074', 'ACME LOGGING LTD.', NULL, NULL)");
    sql("INSERT INTO SCALER VALUES ('0001', '00109772', 50), ('554D', '00051857', 60),"
        + " ('001B', '00048273', 50), ('IB60', '00001074', 60)");
    sql("INSERT INTO SCALER_ASSIGNED_LIC_TYPE VALUES ('0001', 'SCS'), ('554D', 'WA'),"
        + " ('001B', 'WA'), ('001B', 'SCS'), ('IB60', 'SCS')");
    // Appointments repeat a type (one row per appointment period); the union keeps one.
    sql("INSERT INTO SCALER_LICENCE_ATTRIBUTE VALUES ('0001', 'C'), ('0001', 'C'), ('001B', 'A')");
    sql("INSERT INTO SCALER_TRAINING VALUES ('554D', '2'), ('001B', '6')");
    em.flush();
    em.clear();
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  private void sql(String statement) {
    EntityManager entityManager = em.getEntityManager();
    entityManager.createNativeQuery(statement).executeUpdate();
  }

  private static Criteria none() {
    return new Criteria(null, null, null, null, null, null, null, null);
  }

  private ScalerSearchPage search(Criteria criteria) {
    return service.search(criteria, 0, 20, null, null);
  }

  private static List<String> licences(ScalerSearchPage page) {
    return page.getContent().stream().map(r -> r.getScalerLicenceNo().orElse(null)).toList();
  }

  @Test
  void noCriteria_returnsEveryScaler_inLicenceOrder_withTheViewsColumns() {
    ScalerSearchPage page = search(none());

    assertThat(page.getTotalElements()).isEqualTo(4);
    assertThat(licences(page)).containsExactly("0001", "001B", "554D", "IB60");

    ScalerResult finona = page.getContent().get(1);
    assertThat(finona.getOrgUnitName().get()).isEqualTo("Quesnel Natural Resource District");
    assertThat(finona.getClientName().get()).isEqualTo("FINONA");
    assertThat(finona.getLegalFirstName().get()).isEqualTo("VENITA");
    assertThat(finona.getLegalMiddleName().get()).isEqualTo("Madeleine");
    // Descriptions joined in order, as the legacy view's "Scaling, Waste".
    assertThat(finona.getLicenceType().get()).isEqualTo("Scaling, Waste");
    assertThat(finona.getScalerClientLoc().get()).isEqualTo("00048273 / 00");
  }

  @Test
  void lastName_matchesAnywhereInTheName_ignoringCase_asTheClientsQuery() {
    assertThat(licences(search(new Criteria(null, null, null, "went", null, null, null, null))))
        .containsExactly("0001", "554D");
    assertThat(licences(search(new Criteria(null, null, null, "entz", null, null, null, null))))
        .containsExactly("0001", "554D");
    assertThat(licences(search(new Criteria(null, null, null, "wentzel", null, null, null, null))))
        .containsExactly("0001");
    assertThat(licences(search(new Criteria(null, null, null, "smith", null, null, null, null)))).isEmpty();
  }

  @Test
  void licence_isALike() {
    assertThat(licences(search(new Criteria("00%", null, null, null, null, null, null, null))))
        .containsExactly("0001", "001B");
    assertThat(licences(search(new Criteria("001%", null, null, null, null, null, null, null))))
        .containsExactly("001B");
    assertThat(licences(search(new Criteria("001b", null, null, null, null, null, null, null))))
        .containsExactly("001B");
  }

  @Test
  void firstName_matchesAnywhereInTheName_ignoringCase() {
    assertThat(licences(search(new Criteria(null, null, null, null, "ve", null, null, null))))
        .containsExactly("001B");
    assertThat(licences(search(new Criteria(null, null, null, null, "nita", null, null, null))))
        .containsExactly("001B");
    assertThat(licences(search(new Criteria(null, null, null, null, "la", null, null, null))))
        .containsExactly("554D");
  }

  @Test
  void blankNames_doNotFilter() {
    assertThat(repository.findAll(ScalerSearchSpecifications.matching(
        new Criteria(null, null, null, " ", " ", null, null, null)))).hasSize(4);
  }

  @Test
  void clientNumber_isZeroPadded_unlessItCarriesAWildcard() {
    assertThat(licences(search(new Criteria(null, "1074", null, null, null, null, null, null))))
        .containsExactly("IB60");
    assertThat(licences(search(new Criteria(null, "0010977%", null, null, null, null, null, null))))
        .containsExactly("0001");
  }

  @Test
  void district_isAnExactOrgUnit() {
    assertThat(licences(search(new Criteria(null, null, 50L, null, null, null, null, null))))
        .containsExactly("0001", "001B");
  }

  @Test
  void licenceAppointmentAndTrainingType_matchAScalerHoldingOne() {
    assertThat(licences(search(new Criteria(null, null, null, null, null, null, "WA", null))))
        .containsExactly("001B", "554D");
    assertThat(licences(search(new Criteria(null, null, null, null, null, null, null, "C"))))
        .containsExactly("0001");
    assertThat(licences(search(new Criteria(null, null, null, null, null, "6", null, null))))
        .containsExactly("001B");
    // Combined: AND.
    assertThat(licences(search(new Criteria(null, null, null, null, null, "2", "WA", null))))
        .containsExactly("554D");
    assertThat(licences(search(new Criteria(null, null, null, null, null, "2", "SCS", null)))).isEmpty();
  }

  @Test
  void pagesAndCountsInTheDatabase() {
    ScalerSearchPage second = service.search(none(), 1, 3, null, null);

    assertThat(second.getTotalElements()).isEqualTo(4);
    assertThat(second.getTotalPages()).isEqualTo(2);
    assertThat(second.getPageNumber()).isEqualTo(1);
    assertThat(licences(second)).containsExactly("IB60");
  }

  @Test
  void sortsByHeaderColumnsInCombination_thenLicence() {
    ScalerSearchPage page = service.search(none(), 0, 20,
        List.of(ScalerSortColumn.REG_DIST, ScalerSortColumn.LAST_NAME),
        List.of(SortDirection.ASC, SortDirection.DESC));

    // Cascades (WENTZLOFF, ACME), then Quesnel (WENTZEL, FINONA): names descending within each.
    assertThat(licences(page)).containsExactly("554D", "IB60", "0001", "001B");
  }

  @Test
  void clientRestrictedUser_isHeldToTheirOwnClient() {
    SecurityContextHolder.getContext().setAuthentication(
        new ScsAuthenticationToken("guid", List.of(), UserAccessScope.ofClients(Set.of("00001074"))));

    // The request asks for another client; the user's own is searched instead.
    assertThat(licences(search(new Criteria(null, "00109772", null, null, null, null, null, null))))
        .containsExactly("IB60");
  }

  @Test
  void clientRestrictedUser_withSeveralClients_isRefused() {
    SecurityContextHolder.getContext().setAuthentication(new ScsAuthenticationToken(
        "guid", List.of(), UserAccessScope.ofClients(Set.of("00001074", "00048273"))));

    Criteria criteria = none();
    assertThrows(ForbiddenException.class, () -> search(criteria));
  }

  private void authenticateOwner(String clientNumber) {
    SecurityContextHolder.getContext().setAuthentication(new ScsAuthenticationToken(
        "guid",
        List.of(new SimpleGrantedAuthority(Roles.SCS_OWNER)),
        UserAccessScope.ofClients(Set.of(clientNumber))));
  }

  /**
   * A Scale Site Owner sees the scalers authorized at its sites as licence numbers and nothing else
   * (business decision, 2026-12-15): not its own client's scaler (legacy's rule), and no column but the
   * licence #. The list comes from the authorization coverage, so a licence the scaler view lacks
   * (ZZ99) is still listed, and every criterion but the licence # is ignored.
   */
  @Test
  void owner_seesTheLicencesAuthorizedAtTheirSites_andNothingElse() {
    authenticateOwner("00048273");
    when(ownerAuthorizedScalers.licenceNumbers("00048273"))
        .thenReturn(new TreeSet<>(List.of("554D", "0001", "ZZ99")));

    ScalerSearchPage page = search(new Criteria(null, "00048273", 50L, "FINONA", "VENITA", null, "SCS", null));

    assertThat(licences(page)).containsExactly("0001", "554D", "ZZ99");
    assertThat(page.getTotalElements()).isEqualTo(3);
    ScalerResult row = page.getContent().get(0);
    assertThat(row.getClientName().isPresent()).isFalse();
    assertThat(row.getLegalFirstName().isPresent()).isFalse();
    assertThat(row.getLegalMiddleName().isPresent()).isFalse();
    assertThat(row.getOrgUnitName().isPresent()).isFalse();
    assertThat(row.getLicenceType().isPresent()).isFalse();
    assertThat(row.getScalerClientLoc().isPresent()).isFalse();
  }

  /**
   * The owner's OWN client's scaler (an owner who is personally a licensed scaler) is listed too, in
   * full — its own data, and the one row it may open (decided 2026-12-15) — beside the licence-only rows.
   */
  @Test
  void owner_alsoSeesItsOwnClientsScaler_inFull() {
    authenticateOwner("00048273");
    when(ownerAuthorizedScalers.licenceNumbers("00048273")).thenReturn(new TreeSet<>(List.of("554D")));
    when(ownerAuthorizedScalers.ownLicenceNumbers("00048273")).thenReturn(new TreeSet<>(List.of("001B")));

    ScalerSearchPage page = search(none());

    assertThat(licences(page)).containsExactly("001B", "554D");
    ScalerResult own = page.getContent().get(0);
    assertThat(own.getClientName().orElse(null)).isEqualTo("FINONA");
    assertThat(own.getScalerClientLoc().isPresent()).isTrue();
    ScalerResult other = page.getContent().get(1);
    assertThat(other.getClientName().isPresent()).isFalse();
  }

  @Test
  void owner_licenceCriterion_matchesAsTheSearchDoes() {
    authenticateOwner("00048273");
    when(ownerAuthorizedScalers.licenceNumbers("00048273"))
        .thenReturn(new TreeSet<>(List.of("554D", "5541", "0001")));

    assertThat(licences(search(new Criteria("554d", null, null, null, null, null, null, null))))
        .containsExactly("554D");
    assertThat(licences(search(new Criteria("554%", null, null, null, null, null, null, null))))
        .containsExactly("5541", "554D");
    assertThat(licences(search(new Criteria("_00_", null, null, null, null, null, null, null))))
        .containsExactly("0001");
  }

  /** Only the licence # sorts: ordering by a hidden name would hint at which licence is whose. */
  @Test
  void owner_pagesAndSortsByLicenceOnly() {
    authenticateOwner("00048273");
    when(ownerAuthorizedScalers.licenceNumbers("00048273"))
        .thenReturn(new TreeSet<>(List.of("A1", "A2", "A3", "A4", "A5")));

    ScalerSearchPage second = service.search(none(), 1, 2,
        List.of(ScalerSortColumn.LAST_NAME, ScalerSortColumn.LICENCE),
        List.of(SortDirection.ASC, SortDirection.DESC));

    assertThat(licences(second)).containsExactly("A3", "A2");
    assertThat(second.getTotalElements()).isEqualTo(5);
    assertThat(second.getTotalPages()).isEqualTo(3);
    assertThat(second.getPageNumber()).isEqualTo(1);
  }

  @Test
  void owner_withNoAuthorizedScalers_findsNone() {
    authenticateOwner("00048273");
    when(ownerAuthorizedScalers.licenceNumbers("00048273")).thenReturn(new TreeSet<>());

    ScalerSearchPage page = search(none());

    assertThat(page.getContent()).isEmpty();
    assertThat(page.getTotalElements()).isZero();
  }

  /** An Industry Scaler who also holds the owner role keeps its own client's records. */
  @Test
  void ownerWhoIsAlsoAnIndustryScaler_searchesTheirOwnClient() {
    SecurityContextHolder.getContext().setAuthentication(new ScsAuthenticationToken(
        "guid",
        List.of(new SimpleGrantedAuthority(Roles.SCS_OWNER),
            new SimpleGrantedAuthority(Roles.SCS_INDUSTRY_SCALER)),
        UserAccessScope.ofClients(Set.of("00048273"))));

    assertThat(licences(search(none()))).containsExactly("001B");
  }

  @Test
  void existsByClientNumber_isTheCreateScreensOneScalerPerClientCheck() {
    assertThat(repository.existsByClientNumber("00048273")).isTrue();
    assertThat(repository.existsByClientNumber("00099999")).isFalse();
  }

  // ---- type-ahead suggestions (the scaler licence # picker) ----

  private List<String> suggest(String term) {
    return service.suggest(term).stream().map(r -> r.getScalerLicenceNo().orElse(null)).toList();
  }

  @Test
  void suggest_blankTerms_returnNothing() {
    assertThat(suggest(null)).isEmpty();
    assertThat(suggest("")).isEmpty();
    assertThat(suggest("   ")).isEmpty();
  }

  @Test
  void suggest_licencePrefix_inLicenceOrder() {
    assertThat(suggest("00")).containsExactly("0001", "001B");
    assertThat(suggest("001b")).containsExactly("001B");
    assertThat(suggest("ib")).containsExactly("IB60");
  }

  @Test
  void suggest_lastOrFirstNamePrefix_caseInsensitively() {
    // WENTZEL and WENTZLOFF by last name, in licence order.
    assertThat(suggest("went")).containsExactly("0001", "554D");
    // VENITA FINONA by first name.
    assertThat(suggest("Ven")).containsExactly("001B");
    // A prefix, not a substring: "ENTZ" is inside WENTZEL but starts nothing.
    assertThat(suggest("entz")).isEmpty();
  }

  @Test
  void suggest_carriesTheSearchsColumns_forTheLabel() {
    ScalerResult wentzel = service.suggest("0001").get(0);
    assertThat(wentzel.getClientName().get()).isEqualTo("WENTZEL");
    assertThat(wentzel.getLegalFirstName().get()).isEqualTo("ANASTAS");
    assertThat(wentzel.getOrgUnitName().get()).isEqualTo("Quesnel Natural Resource District");
  }

  @Test
  void suggest_takesWildcardsLiterally() {
    assertThat(suggest("%")).isEmpty();
    assertThat(suggest("_0")).isEmpty();
    assertThat(suggest("W%")).isEmpty();
  }

  @Test
  void suggest_clientRestrictedUser_isOnlyOfferedTheirOwnClientsScaler() {
    SecurityContextHolder.getContext().setAuthentication(
        new ScsAuthenticationToken("guid", List.of(), UserAccessScope.ofClients(Set.of("00109772"))));

    assertThat(suggest("went")).containsExactly("0001");
    assertThat(suggest("554")).isEmpty();
  }

  @Test
  void suggest_owner_isOfferedTheirAuthorizedLicences_byLicenceOnly() {
    authenticateOwner("00048273");
    when(ownerAuthorizedScalers.licenceNumbers("00048273"))
        .thenReturn(new TreeSet<>(List.of("554D", "0001")));

    assertThat(suggest("55")).containsExactly("554D");
    // A name finds nothing: the owner may not learn whose licence is whose.
    assertThat(suggest("went")).isEmpty();
    assertThat(service.suggest("0").get(0).getClientName().isPresent()).isFalse();
  }

  @Test
  void suggest_isCappedAtTheLimit() {
    StringBuilder rows = new StringBuilder();
    for (int i = 0; i < ScalerSearchService.SUGGESTION_LIMIT + 5; i++) {
      rows.append(i == 0 ? "" : ", ").append(String.format("('Z%03d', NULL, NULL)", i));
    }
    sql("INSERT INTO SCALER VALUES " + rows);

    assertThat(suggest("z")).hasSize(ScalerSearchService.SUGGESTION_LIMIT).first().isEqualTo("Z000");
  }
}
