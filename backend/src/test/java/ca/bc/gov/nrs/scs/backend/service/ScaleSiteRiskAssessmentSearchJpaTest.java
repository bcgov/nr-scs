package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.exception.ForbiddenException;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchResult;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.security.ScsAuthenticationToken;
import ca.bc.gov.nrs.scs.backend.security.UserAccessScope;
import ca.bc.gov.nrs.scs.backend.service.ScaleSiteRiskAssessmentSearchService.Criteria;
import java.math.BigDecimal;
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
 * The scale site risk assessment search (ScaleSiteRiskAssessmentSearchService +
 * ScaleSiteRiskAssessmentSearchSpecifications + ScaleSiteRiskAssessmentSearchEntity) run against H2, as
 * {@code ScaleSiteSearchJpaTest} runs the scale site search.
 *
 * <p>H2, not Oracle: this proves the Specification's WHERE clause (the legacy package's semantics), the
 * paging and multi-column sorting and the restricted-user override. The entity maps
 * {@code SCS_RISK_SCALE_SITE_VW} as it is, which Hibernate creates here as a table
 * ({@code ddl-auto=create-drop}), with values shaped as the view's on DEV.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScaleSiteRiskAssessmentSearchService.class)
class ScaleSiteRiskAssessmentSearchJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScaleSiteRiskAssessmentSearchService service;

  @BeforeEach
  void seed() {
    // id, site #, rating, level, level description, complete, district org unit, site types, WS, PS, SF,
    // owner, location, site name, reg / dist
    row(2822, "424", 5, "L", "Low", "N", 10, "Weight Scale", "Y", null, null,
        "00001517", "00", "DUNKLEY LUMBER", "ROM - Prince George Natural Resource District");
    row(2829, "77X", 10, "M", "Medium", "N", 20, "Piece Scale", null, "Y", null,
        "00005846", "00", "MIKE GO-GO SAWMILL", "RWC - South Island Natural Resource District");
    row(2835, "421", 11, "M", "Medium", "Y", 10, "Piece Scale, Weight Scale", "Y", "Y", null,
        "00001297", "01", "CARRIER LBR PR GEORGE", "ROM - Prince George Natural Resource District");
    row(2836, "424", 9, "M", "Medium", "N", 10, "Weight Scale", "Y", null, null,
        "00001517", "00", "DUNKLEY LUMBER", "ROM - Prince George Natural Resource District");
    row(1040, "A_1", 30, "H", "High", "N", 30, "Special Forest Product", null, null, "Y",
        "00106037", "00", "100% SITE", "RSK - Skeena Natural Resource District");
    em.flush();
    em.clear();
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  // ---- matching (the package's semantics) ----

  @Test
  void noCriteria_listsEveryAssessment_byAssessmentId() {
    assertThat(ids(search(none()))).containsExactly(1040L, 2822L, 2829L, 2835L, 2836L);
  }

  @Test
  void assessmentId_isExact_orAPercentPatternOverItsDigits() {
    assertThat(ids(search(byId("2829")))).containsExactly(2829L);
    assertThat(ids(search(byId("28%")))).containsExactly(2822L, 2829L, 2835L, 2836L);
    assertThat(ids(search(byId("%36")))).containsExactly(2836L);
    // Only % is a wildcard: an underscore is literal, so it matches no ID.
    assertThat(ids(search(byId("28_2%")))).isEmpty();
  }

  @Test
  void anAssessmentIdThatIsNeitherANumberNorAPattern_isRefused() {
    Criteria criteria = byId("not-a-number");
    assertThrows(BadRequestException.class, () -> search(criteria));
  }

  @Test
  void levelAndComplete_areLike_upperCased() {
    assertThat(ids(search(new Criteria(null, "m", null, null, null, null, null, null, null))))
        .containsExactly(2829L, 2835L, 2836L);
    assertThat(ids(search(new Criteria(null, null, "y", null, null, null, null, null, null))))
        .containsExactly(2835L);
  }

  @Test
  void siteNumber_isLike_upperCased_soAPlainValueIsExactAndWildcardsWork() {
    assertThat(ids(search(bySite("424")))).containsExactly(2822L, 2836L);
    assertThat(ids(search(bySite("42%")))).containsExactly(2822L, 2835L, 2836L);
    assertThat(ids(search(bySite("a_1")))).containsExactly(1040L);
  }

  @Test
  void siteName_isUpperCased_exactWithoutAPercent_andContainsWithOne() {
    assertThat(ids(search(byName("dunkley lumber")))).containsExactly(2822L, 2836L);
    assertThat(ids(search(byName("sawmill")))).isEmpty();
    // "go-go%" becomes "%GO-GO%".
    assertThat(ids(search(byName("go-go%")))).containsExactly(2829L);
  }

  @Test
  void ownerClient_isZeroPadded_andLocationNarrowsIt() {
    assertThat(ids(search(byOwner("1517", null)))).containsExactly(2822L, 2836L);
    assertThat(ids(search(byOwner("1297", "01")))).containsExactly(2835L);
    assertThat(ids(search(byOwner("1297", "00")))).isEmpty();
  }

  @Test
  void regDist_isTheSitesDistrictExactly() {
    assertThat(ids(search(new Criteria(null, null, null, null, 10L, null, null, null, null))))
        .containsExactly(2822L, 2835L, 2836L);
  }

  @Test
  void siteTypes_mustAllBeHeld_andAnyOtherTypeIsIgnored() {
    assertThat(ids(search(byTypes(List.of("w"))))).containsExactly(2822L, 2835L, 2836L);
    assertThat(ids(search(byTypes(List.of("W", "P"))))).containsExactly(2835L);
    assertThat(ids(search(byTypes(List.of("S"))))).containsExactly(1040L);
    // This view has no Cruise Based flag: C (and anything unknown) is dropped, as the search always has.
    assertThat(ids(search(byTypes(List.of("C", "X"))))).containsExactly(1040L, 2822L, 2829L, 2835L, 2836L);
  }

  @Test
  void theResult_carriesTheViewsValues() {
    ScaleSiteRiskAssessmentSearchResult row = search(byId("2835")).getContent().getFirst();
    assertThat(row.getScaleSiteIdNmbr().get()).isEqualTo("421");
    assertThat(row.getSiteName().get()).isEqualTo("CARRIER LBR PR GEORGE");
    assertThat(row.getMethodTypeCodeName().get()).isEqualTo("Piece Scale, Weight Scale");
    assertThat(row.getDistrict().get()).isEqualTo("ROM - Prince George Natural Resource District");
    assertThat(row.getOwnerClientNumber().get()).isEqualTo("00001297");
    assertThat(row.getOwnerClientLocnCode().get()).isEqualTo("01");
    assertThat(row.getOrgUnitNo().get()).isEqualTo(10L);
    assertThat(row.getCompleteInd().get()).isEqualTo("Y");
    assertThat(row.getCodeDescription().get()).isEqualTo("Medium");
    assertThat(row.getRiskRating().get()).isEqualByComparingTo(BigDecimal.valueOf(11));
  }

  // ---- paging and sorting ----

  @Test
  void pagesAreCountedInTheDatabase() {
    ScaleSiteRiskAssessmentSearchPage page = service.search(none(), 1, 2, null, null);
    assertThat(page.getTotalElements()).isEqualTo(5);
    assertThat(page.getTotalPages()).isEqualTo(3);
    assertThat(page.getPageNumber()).isEqualTo(1);
    assertThat(ids(page)).containsExactly(2829L, 2835L);
  }

  @Test
  void sortsBySeveralColumns_mostSignificantFirst_thenByAssessmentId() {
    ScaleSiteRiskAssessmentSearchPage page = service.search(
        none(), 0, 20,
        List.of(ScaleSiteRiskAssessmentSortColumn.REG_DIST, ScaleSiteRiskAssessmentSortColumn.SITE_OWNER),
        List.of(SortDirection.DESC, SortDirection.ASC));
    // RWC, RSK, then ROM by owner: 00001297 / 01, then 00001517 / 00 twice (by assessment ID).
    assertThat(ids(page)).containsExactly(2829L, 1040L, 2835L, 2822L, 2836L);
  }

  @Test
  void theSiteTypeColumn_sortsByTheViewsText() {
    ScaleSiteRiskAssessmentSearchPage page = service.search(
        none(), 0, 20, List.of(ScaleSiteRiskAssessmentSortColumn.SITE_TYPE), List.of(SortDirection.ASC));
    assertThat(ids(page)).containsExactly(2829L, 2835L, 1040L, 2822L, 2836L);
  }

  @Test
  void aRepeatedColumn_countsOnce_andAMissingDirectionIsAscending() {
    ScaleSiteRiskAssessmentSearchPage page = service.search(
        none(), 0, 20,
        List.of(ScaleSiteRiskAssessmentSortColumn.RATING, ScaleSiteRiskAssessmentSortColumn.RATING),
        List.of());
    assertThat(ids(page)).containsExactly(2822L, 2836L, 2829L, 2835L, 1040L);
  }

  @Test
  void thePageSize_isBounded() {
    assertThat(service.search(none(), 0, 0, null, null).getPageSize()).isEqualTo(1);
    assertThat(service.search(none(), 0, 10_000, null, null).getPageSize())
        .isEqualTo(ScaleSiteRiskAssessmentSearchService.MAX_PAGE_SIZE);
  }

  // ---- client-restricted callers ----

  @Test
  void aClientRestrictedCaller_isHeldToTheirOwnClient_whateverTheRequestAsks() {
    authenticateClientRestricted("00005846");
    assertThat(ids(search(byOwner("00001517", null)))).containsExactly(2829L);
  }

  @Test
  void aCallerWithSeveralClients_isRefused() {
    authenticateClientRestricted("00005846", "00001517");
    Criteria criteria = none();
    assertThrows(ForbiddenException.class, () -> search(criteria));
  }

  // ---- helpers ----

  private ScaleSiteRiskAssessmentSearchPage search(Criteria criteria) {
    return service.search(criteria, 0, 20, null, null);
  }

  private static Criteria none() {
    return new Criteria(null, null, null, null, null, null, null, null, null);
  }

  private static Criteria byId(String id) {
    return new Criteria(id, null, null, null, null, null, null, null, null);
  }

  private static Criteria bySite(String site) {
    return new Criteria(null, null, null, site, null, null, null, null, null);
  }

  private static Criteria byName(String name) {
    return new Criteria(null, null, null, null, null, null, name, null, null);
  }

  private static Criteria byOwner(String client, String locn) {
    return new Criteria(null, null, null, null, null, null, null, client, locn);
  }

  private static Criteria byTypes(List<String> types) {
    return new Criteria(null, null, null, null, null, types, null, null, null);
  }

  private static List<Long> ids(ScaleSiteRiskAssessmentSearchPage page) {
    return page.getContent().stream().map(r -> r.getRiskQuestionnaireId().get()).toList();
  }

  private static void authenticateClientRestricted(String... clientNumbers) {
    SecurityContextHolder.getContext().setAuthentication(
        new ScsAuthenticationToken("guid", List.of(), UserAccessScope.ofClients(Set.of(clientNumbers))));
  }

  private void row(
      long id, String site, int rating, String level, String levelDescription, String complete,
      long orgUnitNo, String siteTypes, String ws, String ps, String sf,
      String owner, String locn, String siteName, String district) {
    em.getEntityManager()
        .createNativeQuery("INSERT INTO SCS_RISK_SCALE_SITE_VW (RISK_QUESTIONNAIRE_ID, SCALE_SITE_ID_NMBR,"
            + " VERSION_NO, RISK_RATING, MAX_RISK_RATING, RATING_DESCRIPTION, RISK_TYPE_CODE, CODE_DESCRIPTION,"
            + " RANGE_LOW_VALUE, RANGE_HIGH_VALUE, NUM_RESP, QUEST_COUNT, COMPLETE_IND, ORG_UNIT_NO,"
            + " METHOD_TYPE_CODE_NAME, WS, PS, SF, OWNER_CLIENT_NUMBER, OWNER_CLIENT_LOCN_CODE, SITE_NAME,"
            + " DISTRICT) VALUES (?, ?, 2, ?, 20, ?, ?, ?, 0, 40, 6, 6, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .setParameter(1, id).setParameter(2, site).setParameter(3, BigDecimal.valueOf(rating))
        .setParameter(4, levelDescription).setParameter(5, level).setParameter(6, levelDescription)
        .setParameter(7, complete).setParameter(8, orgUnitNo).setParameter(9, siteTypes)
        .setParameter(10, ws).setParameter(11, ps).setParameter(12, sf)
        .setParameter(13, owner).setParameter(14, locn).setParameter(15, siteName).setParameter(16, district)
        .executeUpdate();
  }
}
