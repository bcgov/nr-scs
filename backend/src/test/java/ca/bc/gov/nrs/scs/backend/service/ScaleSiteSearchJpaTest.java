package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.exception.ForbiddenException;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteSearchResult;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.security.ScsAuthenticationToken;
import ca.bc.gov.nrs.scs.backend.security.UserAccessScope;
import ca.bc.gov.nrs.scs.backend.service.ScaleSiteSearchService.Criteria;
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
 * The scale site search (ScaleSiteSearchService + ScaleSiteSearchSpecifications + ScaleSiteSearchEntity)
 * run against H2, as {@code ScalerSearchJpaTest} runs the scaler search.
 *
 * <p>H2, not Oracle: this proves the Specification's WHERE clause (the legacy package's semantics), the
 * paging and multi-column sorting, the suggestions and the restricted-user override. The entity maps
 * {@code SCS_SCALE_SITE_SEARCH_VW} as it is, which Hibernate creates here as a table
 * ({@code ddl-auto=create-drop}), with values shaped as the view's on DEV.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScaleSiteSearchService.class)
class ScaleSiteSearchJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScaleSiteSearchService service;

  @BeforeEach
  void seed() {
    // site #, org unit, methods (with the view's trailing ", "), WS, PS, SF, CB, owner, name, loc, district, region
    row("6SL", 50, "Piece Scale, Weight Scale, ", "Y", "Y", null, null, "00001074", "BARRETT", "00", "Quesnel", "Cariboo");
    row("6SA", 50, "Piece Scale, ", null, "Y", null, null, "00001074", "SAWMILL BAR", "01", "Quesnel", "Cariboo");
    row("520", 60, "Special Forest Product, ", null, null, "Y", null, "00048273", "MILL 6S", "00", "Cascades", "South Coast");
    row("1AB", 60, "Cruise Based, ", null, null, null, "Y", "00109772", "6S YARD", "00", "Cascades", "South Coast");
    row("A_1", 70, "Weight Scale, ", "Y", null, null, null, "00109772", "100% SITE", "00", "Chilliwack", "South Coast");
    em.flush();
    em.clear();
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  // ---- matching (the package's semantics) ----

  @Test
  void noCriteria_listsEverySite_bySiteNumber() {
    assertThat(numbers(search(none()))).containsExactly("1AB", "520", "6SA", "6SL", "A_1");
  }

  @Test
  void siteNumberAndName_areLike_upperCased_soAPlainValueIsExactAndWildcardsWork() {
    assertThat(numbers(search(new Criteria("6s", null, null, null, null, null)))).isEmpty();
    assertThat(numbers(search(new Criteria("6s%", null, null, null, null, null)))).containsExactly("6SA", "6SL");
    assertThat(numbers(search(new Criteria(null, null, "%bar%", null, null, null)))).containsExactly("6SA", "6SL");
    assertThat(numbers(search(new Criteria(null, null, "barrett", null, null, null)))).containsExactly("6SL");
  }

  @Test
  void ownerClient_isZeroPadded_andLocationNarrowsIt() {
    assertThat(numbers(search(new Criteria(null, null, null, "1074", null, null)))).containsExactly("6SA", "6SL");
    assertThat(numbers(search(new Criteria(null, null, null, "1074", "01", null)))).containsExactly("6SA");
  }

  @Test
  void regDist_isTheSitesDistrictExactly() {
    assertThat(numbers(search(new Criteria(null, 60L, null, null, null, null)))).containsExactly("1AB", "520");
  }

  @Test
  void methodTypes_mustAllBeHeld() {
    assertThat(numbers(search(new Criteria(null, null, null, null, null, List.of("p"))))).containsExactly("6SA", "6SL");
    assertThat(numbers(search(new Criteria(null, null, null, null, null, List.of("P", "W"))))).containsExactly("6SL");
    assertThat(numbers(search(new Criteria(null, null, null, null, null, List.of("C"))))).containsExactly("1AB");
  }

  @Test
  void anUnknownMethodType_isRefused() {
    Criteria criteria = new Criteria(null, null, null, null, null, List.of("X"));
    assertThrows(BadRequestException.class, () -> search(criteria));
  }

  @Test
  void theSiteType_isTheViewsValueWithoutItsTrailingSeparator() {
    ScaleSiteSearchResult site = search(new Criteria("6SL", null, null, null, null, null)).getContent().getFirst();
    assertThat(site.getMethodTypeCodeName().get()).isEqualTo("Piece Scale, Weight Scale");
    assertThat(site.getOwnerClientNumber().get()).isEqualTo("00001074");
    assertThat(site.getDistrict().get()).isEqualTo("Quesnel");
    assertThat(site.getRegion().get()).isEqualTo("Cariboo");
  }

  // ---- paging and sorting ----

  @Test
  void pagesAreCountedInTheDatabase() {
    ScaleSiteSearchPage page = service.search(none(), 1, 2, null, null);
    assertThat(page.getTotalElements()).isEqualTo(5);
    assertThat(page.getTotalPages()).isEqualTo(3);
    assertThat(page.getPageNumber()).isEqualTo(1);
    assertThat(numbers(page)).containsExactly("6SA", "6SL");
  }

  @Test
  void sortsBySeveralColumns_mostSignificantFirst_thenBySiteNumber() {
    ScaleSiteSearchPage page = service.search(
        none(), 0, 20,
        List.of(ScaleSiteSortColumn.REGION, ScaleSiteSortColumn.SITE_NAME),
        List.of(SortDirection.DESC, SortDirection.ASC));
    // South Coast (1AB "6S YARD", A_1 "100% SITE", 520 "MILL 6S"), then Cariboo (6SL "BARRETT", 6SA "SAWMILL BAR").
    assertThat(numbers(page)).containsExactly("A_1", "1AB", "520", "6SL", "6SA");
  }

  @Test
  void theOwnerColumn_sortsByClientNumberThenLocation() {
    ScaleSiteSearchPage page = service.search(
        none(), 0, 20, List.of(ScaleSiteSortColumn.SITE_OWNER), List.of(SortDirection.ASC));
    assertThat(numbers(page)).containsExactly("6SL", "6SA", "520", "1AB", "A_1");
  }

  @Test
  void aRepeatedColumn_countsOnce_andAMissingDirectionIsAscending() {
    ScaleSiteSearchPage page = service.search(
        none(), 0, 20, List.of(ScaleSiteSortColumn.DISTRICT, ScaleSiteSortColumn.DISTRICT), List.of());
    assertThat(numbers(page)).containsExactly("1AB", "520", "A_1", "6SA", "6SL");
  }

  @Test
  void thePageSize_isBounded() {
    assertThat(service.search(none(), 0, 0, null, null).getPageSize()).isEqualTo(1);
    assertThat(service.search(none(), 0, 10_000, null, null).getPageSize()).isEqualTo(ScaleSiteSearchService.MAX_PAGE_SIZE);
  }

  // ---- client-restricted callers ----

  @Test
  void aClientRestrictedCaller_isHeldToTheirOwnClient_whateverTheRequestAsks() {
    authenticateClientRestricted("00001074");
    assertThat(numbers(search(new Criteria(null, null, null, "00109772", null, null)))).containsExactly("6SA", "6SL");
  }

  @Test
  void aCallerWithSeveralClients_isRefused() {
    authenticateClientRestricted("00001074", "00048273");
    Criteria criteria = none();
    assertThrows(ForbiddenException.class, () -> search(criteria));
  }

  // ---- type-ahead suggestions (the Scale Site # picker) ----

  @Test
  void suggest_blankTerm_suggestsNothing() {
    assertThat(service.suggest(null)).isEmpty();
    assertThat(service.suggest("   ")).isEmpty();
  }

  @Test
  void suggest_shortTerm_siteNumbersFirst_thenNamesStartingWithIt_withoutRepeats() {
    // "6s": 6SA, 6SL by site #; then "6S YARD" (1AB) by name. "MILL 6S" only contains it (too short to).
    assertThat(numbers(service.suggest(" 6s "))).containsExactly("6SA", "6SL", "1AB");
  }

  @Test
  void suggest_fromThreeCharacters_alsoMatchesInsideAName() {
    assertThat(numbers(service.suggest("bar"))).containsExactly("6SA", "6SL");
    assertThat(numbers(service.suggest("ll 6"))).containsExactly("520");
  }

  @Test
  void suggest_treatsWildcardsLiterally() {
    assertThat(numbers(service.suggest("a_"))).containsExactly("A_1");
    assertThat(numbers(service.suggest("100%"))).containsExactly("A_1");
    assertThat(numbers(service.suggest("%"))).isEmpty();
  }

  @Test
  void suggest_aClientRestrictedCaller_isOfferedOnlyTheirOwnSites() {
    authenticateClientRestricted("00048273");
    assertThat(numbers(service.suggest("6s"))).isEmpty();
    assertThat(numbers(service.suggest("mill"))).containsExactly("520");
  }

  // ---- helpers ----

  private ScaleSiteSearchPage search(Criteria criteria) {
    return service.search(criteria, 0, 20, null, null);
  }

  private static Criteria none() {
    return new Criteria(null, null, null, null, null, null);
  }

  private static List<String> numbers(ScaleSiteSearchPage page) {
    return numbers(page.getContent());
  }

  private static List<String> numbers(List<ScaleSiteSearchResult> results) {
    return results.stream().map(r -> r.getScaleSiteIdNmbr().get()).toList();
  }

  private static void authenticateClientRestricted(String... clientNumbers) {
    SecurityContextHolder.getContext().setAuthentication(
        new ScsAuthenticationToken("guid", List.of(), UserAccessScope.ofClients(Set.of(clientNumbers))));
  }

  private void row(
      String site, long orgUnitNo, String methods, String ws, String ps, String sf, String cb,
      String owner, String name, String locn, String district, String region) {
    em.getEntityManager()
        .createNativeQuery("INSERT INTO SCS_SCALE_SITE_SEARCH_VW (SCALE_SITE_ID_NMBR, ORG_UNIT_NO,"
            + " METHOD_TYPE_CODE_NAME, WS, PS, SF, CB, OWNER_CLIENT_NUMBER, SITE_NAME, OWNER_CLIENT_LOCN_CODE,"
            + " DISTRICT, REGION) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .setParameter(1, site).setParameter(2, orgUnitNo).setParameter(3, methods)
        .setParameter(4, ws).setParameter(5, ps).setParameter(6, sf).setParameter(7, cb)
        .setParameter(8, owner).setParameter(9, name).setParameter(10, locn)
        .setParameter(11, district).setParameter(12, region)
        .executeUpdate();
  }
}
