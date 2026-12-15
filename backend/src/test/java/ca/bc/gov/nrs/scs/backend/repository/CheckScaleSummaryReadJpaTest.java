package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.domain.checkscale.CheckScaleSummary;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.ScalerCheckScaleFilter;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.SummaryCheckScaleEntry;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

/**
 * The scaler Check Scales and Summary Check Scales tabs' lists against H2, held to
 * {@code scs_check_scale_summary_vw_pkg.search_recs} and {@code scs_summary_check_scal_vw_pkg.search_recs}
 * ({@link CheckScaleSummaryReadRepository}). H2 stands in for the views with tables of the same name; what
 * the views compute (variances, the per-role rows) stays in Oracle.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(CheckScaleSummaryReadRepository.class)
class CheckScaleSummaryReadJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private CheckScaleSummaryReadRepository repository;

  private static final String COLUMNS = " (CHECK_SCALE_ID, SCALE_SITE_ID_NMBR, PRIM_CHECK_LICENCE_NO,"
      + " SEC_CHECK_LICENCE_NO, PRIM_ORIG_LICENCE_NO, SEC_ORIG_LICENCE_NO, ORIG_SCALE_DATE, CHECK_SCALE_DATE,"
      + " PIECE_DIFF, VOLUME_VARIANCE, VALUE_VARIANCE, REPLACED_IND, CHECK_SCALE_TYPE_CODE, RECORD_TYPE,"
      + " FOLLOWED_GOOD_PRACTICE_IND, ORIGINAL_WITHIN_STANDARD_IND";

  /** One row of either view: the licence in the one role named, the others null. */
  private void row(String view, String ckscType, long id, String role, String licence, String checkDate) {
    String primCheck = "primCheck".equals(role) ? "'" + licence + "'" : "NULL";
    String secCheck = "secCheck".equals(role) ? "'" + licence + "'" : "NULL";
    String primOrig = "primOrig".equals(role) ? "'" + licence + "'" : "NULL";
    String secOrig = "secOrig".equals(role) ? "'" + licence + "'" : "NULL";
    em.getEntityManager().createNativeQuery("INSERT INTO " + view + COLUMNS
        + (ckscType == null ? "" : ", CKSC_TYPE") + ") VALUES (" + id + ", 'A12345', " + primCheck + ", "
        + secCheck + ", " + primOrig + ", " + secOrig + ", DATE '2024-12-01', " + checkDate
        + ", -3, 1.25, -2.50, 'Y', 'FULL', 'CHK', 'N', 'Y'"
        + (ckscType == null ? "" : ", '" + ckscType + "'") + ")").executeUpdate();
  }

  @BeforeEach
  void rows() {
    String v = "SCS_CHECK_SCALE_SUMMARY_VW";
    row(v, null, 1, "primCheck", "001B", "DATE '2025-01-01'");
    row(v, null, 2, "primOrig", "001B", "DATE '2025-06-01'");
    row(v, null, 3, "secCheck", "001B", "NULL");
    row(v, null, 4, "secOrig", "001B", "DATE '2025-06-01'");
    row(v, null, 5, "primCheck", "0010", "DATE '2025-03-01'");
    String s = "SCS_SUMMARY_CHECK_SCALE_VW";
    row(s, "SUMM", 11, "primCheck", "001B", "DATE '2025-01-01'");
    row(s, "SUMM", 12, "secOrig", "001B", "DATE '2025-06-01'");
    row(s, "SUMM", 13, "primOrig", "001B", "NULL");
    row(s, "SUMM", 14, "secCheck", "0010", "DATE '2025-03-01'");
  }

  private static List<Long> ids(List<CheckScaleSummary> rows) {
    return rows.stream().map(CheckScaleSummary::checkScaleId).toList();
  }

  private static List<Long> summaryIds(List<SummaryCheckScaleEntry> rows) {
    return rows.stream().map(SummaryCheckScaleEntry::checkScaleId).toList();
  }

  // ------------------------------------------------------------------- scs_check_scale_summary_vw_pkg

  /**
   * Sort codes 8 then 1: check_scale_date DESC (no date first), then check_scale_id DESC (rows 2 and 4
   * share a date).
   */
  @Test
  void checkScales_all_anyLicenceRole_byCheckDateThenIdDescending_nullsFirst() {
    assertThat(ids(repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, "001B")))
        .containsExactly(3L, 4L, 2L, 1L);
    assertThat(repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, "NONE")).isEmpty();
  }

  /** Only the criteria the filter gives are ORed: the others' columns are not matched. */
  @Test
  void checkScales_theFilterChoosesTheLicenceColumns() {
    assertThat(ids(repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.PRIMARY, "001B")))
        .containsExactly(2L);
    assertThat(ids(repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.PRIMARY_SECONDARY, "001B")))
        .containsExactly(4L, 2L);
    assertThat(ids(repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.CHECK, "001B")))
        .containsExactly(3L, 1L);
  }

  /** Each criterion is a LIKE; with none given (a null licence) every row matches. */
  @Test
  void checkScales_matchWithLike_andNoCriterionMatchesEveryRow() {
    assertThat(ids(repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, "001_")))
        .containsExactly(3L, 4L, 2L, 5L, 1L);
    assertThat(ids(repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, null)))
        .containsExactly(3L, 4L, 2L, 5L, 1L);
  }

  @Test
  void checkScales_mapAsTheJdbcMapperDid() {
    CheckScaleSummary c = repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, "001B").get(3);

    assertThat(c.checkScaleId()).isEqualTo(1L);
    assertThat(c.scaleSiteIdNmbr()).isEqualTo("A12345");
    assertThat(c.primCheckLicenceNo()).isEqualTo("001B");
    assertThat(c.secCheckLicenceNo()).isNull();
    assertThat(c.origScaleDate()).isEqualTo(LocalDate.of(2024, 12, 1));
    assertThat(c.checkScaleDate()).isEqualTo(LocalDate.of(2025, 1, 1));
    assertThat(c.pieceDiff()).isEqualByComparingTo(new BigDecimal("-3"));
    assertThat(c.volumeVariance()).isEqualByComparingTo(new BigDecimal("1.25"));
    assertThat(c.valueVariance()).isEqualByComparingTo(new BigDecimal("-2.50"));
    assertThat(c.replacedInd()).isEqualTo(YesNo.Y);
    assertThat(c.checkScaleTypeCode()).isEqualTo("FULL");
    assertThat(c.recordType()).isEqualTo("CHK");
    assertThat(c.followedGoodPracticeInd()).isEqualTo(YesNo.N);
    assertThat(c.originalWithinStandardInd()).isEqualTo(YesNo.Y);
  }

  // ------------------------------------------------------------------- scs_summary_check_scal_vw_pkg

  /** The licence in all four criteria, sort codes 10 then 0: check_scale_date DESC (no date first) only. */
  @Test
  void summaryCheckScales_anyLicenceRole_byCheckDateDescending_nullsFirst() {
    assertThat(summaryIds(repository.searchScalerSummaryCheckScales("001B"))).containsExactly(13L, 12L, 11L);
    assertThat(repository.searchScalerSummaryCheckScales("NONE")).isEmpty();
  }

  @Test
  void summaryCheckScales_matchWithLike_andANullLicenceMatchesEveryRow() {
    assertThat(summaryIds(repository.searchScalerSummaryCheckScales("00%"))).containsExactly(13L, 12L, 14L, 11L);
    assertThat(summaryIds(repository.searchScalerSummaryCheckScales(null))).containsExactly(13L, 12L, 14L, 11L);
  }

  @Test
  void summaryCheckScales_mapAsTheJdbcMapperDid() {
    SummaryCheckScaleEntry e = repository.searchScalerSummaryCheckScales("001B").get(2);

    assertThat(e.checkScaleId()).isEqualTo(11L);
    assertThat(e.ckscType()).isEqualTo("SUMM");
    assertThat(e.primCheckLicenceNo()).isEqualTo("001B");
    assertThat(e.primOrigLicenceNo()).isNull();
    assertThat(e.origScaleDate()).isEqualTo(LocalDate.of(2024, 12, 1));
    assertThat(e.checkScaleDate()).isEqualTo(LocalDate.of(2025, 1, 1));
    assertThat(e.pieceDiff()).isEqualByComparingTo(new BigDecimal("-3"));
    assertThat(e.volumeVariance()).isEqualByComparingTo(new BigDecimal("1.25"));
    assertThat(e.replacedInd()).isEqualTo(YesNo.Y);
    assertThat(e.checkScaleTypeCode()).isEqualTo("FULL");
    assertThat(e.followedGoodPracticeInd()).isEqualTo(YesNo.N);
    assertThat(e.originalWithinStandardInd()).isEqualTo(YesNo.Y);
  }
}
