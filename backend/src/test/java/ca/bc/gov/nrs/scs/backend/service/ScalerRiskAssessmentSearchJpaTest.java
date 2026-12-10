package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.exception.ForbiddenException;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSearchResult;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.security.ScsAuthenticationToken;
import ca.bc.gov.nrs.scs.backend.security.UserAccessScope;
import ca.bc.gov.nrs.scs.backend.service.ScalerRiskAssessmentSearchService.Criteria;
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
 * The scaler risk assessment search (ScalerRiskAssessmentSearchService +
 * ScalerRiskAssessmentSearchSpecifications + ScalerRiskAssessmentSearchEntity) run against H2, as
 * {@code ScaleSiteSearchJpaTest} runs the scale site search.
 *
 * <p>H2, not Oracle: this proves the Specification's WHERE clause (the legacy package's semantics), the
 * paging and multi-column sorting and the restricted-user override. The entity maps
 * {@code SCS_RISK_SCALER_VW} as it is, which Hibernate creates here as a table
 * ({@code ddl-auto=create-drop}), with values shaped as the view's on DEV.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerRiskAssessmentSearchService.class)
class ScalerRiskAssessmentSearchJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScalerRiskAssessmentSearchService service;

  @BeforeEach
  void seed() {
    // id, licence, version, rating, max, level, level description, range, responses / questions,
    // complete, reg/dist, org unit, client, client name, licence types
    row(723, "9710", 1, 9, 63, "L", "Low", 0, 11, 1, 7, "N", "Prince George", 10, "00047212", "CARDANI, FRIEDRICH", "SCS");
    row(1012, "003A", 1, 15, 63, "M", "Medium", 12, 20, 1, 7, "N", "South Island", 20, "00039643", "TUGADE, TONIA", "SCSWA");
    row(2828, "096E", 2, 9, 20, "H", "High", 8, 12, 2, 6, "Y", "Sunshine Coast", 30, "00074476", "SPURGER, JEROMY", "SCS");
    row(2848, "9710", 2, 21, 20, "VH", "Very High", 13, 20, 2, 6, "N", "Prince George", 10, "00047212", "CARDANI, FRIEDRICH", "SCS");
    row(1005, "7443", 1, 14, 63, "M", "Medium", 12, 20, 6, 7, "N", "Cariboo", 40, "00004404", "SCIPIONI, SEKAR", "SCSWA");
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
    assertThat(ids(search(none()))).containsExactly(723L, 1005L, 1012L, 2828L, 2848L);
  }

  @Test
  void assessmentId_isExact_orAPercentPatternOverItsDigits() {
    assertThat(ids(search(criteria(" 1012 ", null, null, null, null, null, null)))).containsExactly(1012L);
    assertThat(ids(search(criteria("10%", null, null, null, null, null, null)))).containsExactly(1005L, 1012L);
    assertThat(ids(search(criteria("%28", null, null, null, null, null, null)))).containsExactly(2828L);
    // Only % is a wildcard: an underscore is literal, so it matches no ID.
    assertThat(ids(search(criteria("28_8%", null, null, null, null, null, null)))).isEmpty();
  }

  @Test
  void anAssessmentIdThatIsNeitherANumberNorAPattern_isRefused() {
    Criteria criteria = criteria("abc", null, null, null, null, null, null);
    assertThrows(BadRequestException.class, () -> search(criteria));
  }

  @Test
  void levelCompleteLicenceAndClient_areLike_upperCased() {
    assertThat(ids(search(criteria(null, "m", null, null, null, null, null)))).containsExactly(1005L, 1012L);
    assertThat(ids(search(criteria(null, null, "y", null, null, null, null)))).containsExactly(2828L);
    assertThat(ids(search(criteria(null, null, null, "9710", null, null, null)))).containsExactly(723L, 2848L);
    assertThat(ids(search(criteria(null, null, null, "00%a", null, null, null)))).containsExactly(1012L);
    assertThat(ids(search(criteria(null, null, null, null, null, "00047212", null)))).containsExactly(723L, 2848L);
    assertThat(ids(search(criteria(null, null, null, null, null, "0007%", null)))).containsExactly(2828L);
  }

  @Test
  void regDist_isTheScalersOrgUnitExactly() {
    assertThat(ids(search(criteria(null, null, null, null, 10L, null, null)))).containsExactly(723L, 2848L);
  }

  @Test
  void licenceType_mustEqualTheScalersTypesExactly_asLegacy() {
    // SCS finds the scalers holding SCS alone, not those holding SCS and WA ("SCSWA").
    assertThat(ids(search(criteria(null, null, null, null, null, null, "scs")))).containsExactly(723L, 2828L, 2848L);
    assertThat(ids(search(criteria(null, null, null, null, null, null, "WA")))).isEmpty();
    assertThat(ids(search(criteria(null, null, null, null, null, null, "SCSWA")))).isEmpty();
  }

  @Test
  void criteria_combineWithAnd() {
    assertThat(ids(search(criteria("2%", null, "N", "9710", 10L, null, "SCS")))).containsExactly(2848L);
  }

  @Test
  void theResult_carriesTheViewsValues() {
    ScalerRiskAssessmentSearchResult row = search(criteria("1012", null, null, null, null, null, null))
        .getContent().getFirst();
    assertThat(row.getScalerLicenceNo().get()).isEqualTo("003A");
    assertThat(row.getScalerClientLoc().get()).isEqualTo("00039643 / 00");
    assertThat(row.getClientName().get()).isEqualTo("TUGADE, TONIA");
    assertThat(row.getOrgUnitName().get()).isEqualTo("South Island");
    assertThat(row.getCodeDescription().get()).isEqualTo("Medium");
    assertThat(row.getRiskRating().get()).isEqualByComparingTo(BigDecimal.valueOf(15));
    assertThat(row.getMaxRiskRating().get()).isEqualByComparingTo(BigDecimal.valueOf(63));
    assertThat(row.getRangeLowValue().get()).isEqualTo(12);
    assertThat(row.getRangeHighValue().get()).isEqualTo(20);
    assertThat(row.getVersionNo().get()).isEqualTo(1L);
  }

  // ---- paging and sorting ----

  @Test
  void pagesAreCountedInTheDatabase() {
    ScalerRiskAssessmentSearchPage page = service.search(none(), 1, 2, null, null);
    assertThat(page.getTotalElements()).isEqualTo(5);
    assertThat(page.getTotalPages()).isEqualTo(3);
    assertThat(page.getPageNumber()).isEqualTo(1);
    assertThat(ids(page)).containsExactly(1012L, 2828L);
  }

  @Test
  void sortsBySeveralColumns_mostSignificantFirst_thenByAssessmentId() {
    ScalerRiskAssessmentSearchPage page = service.search(
        none(), 0, 20,
        List.of(ScalerRiskAssessmentSortColumn.LEVEL, ScalerRiskAssessmentSortColumn.REG_DIST),
        List.of(SortDirection.DESC, SortDirection.ASC));
    // Very High, then Medium (Cariboo before South Island), Low, High.
    assertThat(ids(page)).containsExactly(2848L, 1005L, 1012L, 723L, 2828L);
  }

  @Test
  void theRatingColumn_sortsByRatingThenMaxRating() {
    ScalerRiskAssessmentSearchPage page = service.search(
        none(), 0, 20, List.of(ScalerRiskAssessmentSortColumn.RATING), List.of(SortDirection.ASC));
    assertThat(ids(page)).containsExactly(2828L, 723L, 1005L, 1012L, 2848L);
  }

  @Test
  void aRepeatedColumn_countsOnce_andAMissingDirectionIsAscending() {
    ScalerRiskAssessmentSearchPage page = service.search(
        none(), 0, 20,
        List.of(ScalerRiskAssessmentSortColumn.CLIENT_NAME, ScalerRiskAssessmentSortColumn.CLIENT_NAME),
        List.of());
    assertThat(ids(page)).containsExactly(723L, 2848L, 1005L, 2828L, 1012L);
  }

  @Test
  void theAssessmentIdColumn_descending_replacesTheTieBreak() {
    ScalerRiskAssessmentSearchPage page = service.search(
        none(), 0, 20, List.of(ScalerRiskAssessmentSortColumn.ASSESSMENT_ID), List.of(SortDirection.DESC));
    assertThat(ids(page)).containsExactly(2848L, 2828L, 1012L, 1005L, 723L);
  }

  @Test
  void thePageSize_isBounded() {
    assertThat(service.search(none(), 0, 0, null, null).getPageSize()).isEqualTo(1);
    assertThat(service.search(none(), 0, 10_000, null, null).getPageSize())
        .isEqualTo(ScalerRiskAssessmentSearchService.MAX_PAGE_SIZE);
  }

  // ---- client-restricted callers ----

  @Test
  void aClientRestrictedCaller_isHeldToTheirOwnClient_whateverTheRequestAsks() {
    authenticateClientRestricted("00039643");
    assertThat(ids(search(criteria(null, null, null, null, null, "00047212", null)))).containsExactly(1012L);
  }

  @Test
  void aCallerWithSeveralClients_isRefused() {
    authenticateClientRestricted("00039643", "00047212");
    Criteria criteria = none();
    assertThrows(ForbiddenException.class, () -> search(criteria));
  }

  // ---- helpers ----

  private ScalerRiskAssessmentSearchPage search(Criteria criteria) {
    return service.search(criteria, 0, 20, null, null);
  }

  private static Criteria none() {
    return criteria(null, null, null, null, null, null, null);
  }

  private static Criteria criteria(
      String id, String level, String complete, String licence, Long orgUnitNo, String client, String licenceType) {
    return new Criteria(id, level, complete, licence, orgUnitNo, client, licenceType);
  }

  private static List<Long> ids(ScalerRiskAssessmentSearchPage page) {
    return page.getContent().stream().map(r -> r.getRiskQuestionnaireId().get()).toList();
  }

  private static void authenticateClientRestricted(String... clientNumbers) {
    SecurityContextHolder.getContext().setAuthentication(
        new ScsAuthenticationToken("guid", List.of(), UserAccessScope.ofClients(Set.of(clientNumbers))));
  }

  private void row(
      long id, String licence, long version, int rating, int maxRating, String level, String levelDescription,
      int low, int high, int responses, int questions, String complete, String orgUnitName, long orgUnitNo,
      String client, String clientName, String licenceTypes) {
    em.getEntityManager()
        .createNativeQuery("INSERT INTO SCS_RISK_SCALER_VW (RISK_QUESTIONNAIRE_ID, SCALER_LICENCE_NO, VERSION_NO,"
            + " RISK_RATING, MAX_RISK_RATING, RATING_DESCRIPTION, RISK_TYPE_CODE, CODE_DESCRIPTION,"
            + " RANGE_LOW_VALUE, RANGE_HIGH_VALUE, NUM_RESP, QUEST_COUNT, COMPLETE_IND, ORG_UNIT_NAME,"
            + " ORG_UNIT_NO, CLIENT_NUMBER, CLIENT_NAME, LICENCE_TYPE, SCALER_CLIENT_LOC,"
            + " SCALER_LICENCE_TYPE_CODE) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .setParameter(1, id).setParameter(2, licence).setParameter(3, version)
        .setParameter(4, BigDecimal.valueOf(rating)).setParameter(5, BigDecimal.valueOf(maxRating))
        .setParameter(6, levelDescription).setParameter(7, level).setParameter(8, levelDescription)
        .setParameter(9, low).setParameter(10, high)
        .setParameter(11, BigDecimal.valueOf(responses)).setParameter(12, BigDecimal.valueOf(questions))
        .setParameter(13, complete).setParameter(14, orgUnitName).setParameter(15, orgUnitNo)
        .setParameter(16, client).setParameter(17, clientName)
        .setParameter(18, "SCS".equals(licenceTypes) ? "Scaler Licence" : "Scaler Licence, Waste Assessment")
        .setParameter(19, client + " / 00").setParameter(20, licenceTypes)
        .executeUpdate();
  }
}
