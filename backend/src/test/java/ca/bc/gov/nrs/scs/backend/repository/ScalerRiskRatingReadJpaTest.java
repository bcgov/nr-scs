package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.model.ScalerRiskRatingSummary;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

/**
 * The scaler Risk Rating tab's read against H2, held to {@code scs_risk_summary_vw_pkg.search_recs}
 * ({@link ScalerRiskRatingReadRepository}). H2 stands in for the view with a table of the same name; the
 * rating the view computes stays in Oracle.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerRiskRatingReadRepository.class)
class ScalerRiskRatingReadJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScalerRiskRatingReadRepository repository;

  private void assessment(long id, String licence, String scalerInd) {
    em.getEntityManager().createNativeQuery("INSERT INTO SCS_RISK_SUMMARY_VW (RISK_QUESTIONNAIRE_ID,"
        + " SCALER_LICENCE_NO, SCALER_ASSESSMENT_IND, ENTRY_TIMESTAMP, RISK_RATING, RISK_TYPE_CODE,"
        + " CODE_DESCRIPTION, RANGE_LOW_VALUE, RANGE_HIGH_VALUE, RATING_DESCRIPTION, VERSION_NO) VALUES ("
        + id + ", " + (licence == null ? "NULL" : "'" + licence + "'") + ", '" + scalerInd + "',"
        + " TIMESTAMP '2026-01-02 03:04:05', 12.50, 'MED', 'Medium', 10, 20, 'Monitor', 3)").executeUpdate();
  }

  @BeforeEach
  void rows() {
    assessment(5, "001B", "Y");
    assessment(2, "001B", "Y");
    assessment(3, "001B", "N"); // not a scaler assessment: p_scaler_assessment_ind 'Y' excludes it
    assessment(7, "0010", "Y");
    assessment(9, null, "N"); // a scale site's
  }

  private static List<Long> ids(List<ScalerRiskRatingSummary> rows) {
    return rows.stream().map(r -> r.getRiskQuestionnaireId().get()).toList();
  }

  /** Sort codes 2 then 0: risk_questionnaire_id ascending; scaler assessments of the licence only. */
  @Test
  void ratings_areTheScalersAssessments_byAssessmentId() {
    assertThat(ids(repository.getScalerRiskRatings("001B"))).containsExactly(2L, 5L);
    assertThat(repository.getScalerRiskRatings("NONE")).isEmpty();
  }

  /** The licence is a LIKE; a null one filters nothing but the scaler-assessment criterion still applies. */
  @Test
  void ratings_matchTheLicenceWithLike_andANullLicenceStillTakesScalerAssessmentsOnly() {
    assertThat(ids(repository.getScalerRiskRatings("00%"))).containsExactly(2L, 5L, 7L);
    assertThat(ids(repository.getScalerRiskRatings(null))).containsExactly(2L, 5L, 7L);
  }

  /** "Date Created" as getWallClockOffsetDateTimeNullable read it: the stored wall clock, labelled UTC. */
  @Test
  void ratings_mapAsTheJdbcMapperDid() {
    ScalerRiskRatingSummary r = repository.getScalerRiskRatings("001B").get(0);

    assertThat(r.getRiskQuestionnaireId().get()).isEqualTo(2L);
    assertThat(r.getEntryTimestamp().get()).isEqualTo(OffsetDateTime.of(2026, 1, 2, 3, 4, 5, 0, ZoneOffset.UTC));
    assertThat(r.getRiskRating().get()).isEqualByComparingTo(new BigDecimal("12.5"));
    assertThat(r.getRiskTypeCode().get()).isEqualTo("MED");
    assertThat(r.getCodeDescription().get()).isEqualTo("Medium");
    assertThat(r.getRangeLowValue().get()).isEqualTo(10);
    assertThat(r.getRangeHighValue().get()).isEqualTo(20);
    assertThat(r.getRatingDescription().get()).isEqualTo("Monitor");
    assertThat(r.getVersionNo().get()).isEqualTo(3L);
  }
}
