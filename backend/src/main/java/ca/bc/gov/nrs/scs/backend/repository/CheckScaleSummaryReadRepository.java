package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.domain.checkscale.CheckScaleSummary;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.ScalerCheckScaleFilter;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.SummaryCheckScaleEntry;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The scaler record's Check Scales and Summary Check Scales tabs' lists through JPA, faithful ports of
 * {@code scs_check_scale_summary_vw_pkg.search_recs} (view {@code SCS_CHECK_SCALE_SUMMARY_VW}) and
 * {@code scs_summary_check_scal_vw_pkg.search_recs} (view {@code SCS_SUMMARY_CHECK_SCALE_VW}), both granted
 * to {@code FSA_SCS_READ_WRITE_ROLE}. {@link CheckScaleRepository}'s two scaler reads delegate here. The
 * tab's statistics ({@code scs_calc_check_scale_pkg.calculate_check_scale}) are a computation and stay in
 * PL/SQL, as does the scale site's list ({@code scs_cs_site_summry_vw_pkg}).
 *
 * <p>Both packages take four licence criteria and match a row when <em>any</em> given one is
 * {@code LIKE} its column ({@code (p IS NOT NULL AND col LIKE p) OR ...}), every row when none is given
 * ({@link Where#anyLike}).
 */
@Repository
public class CheckScaleSummaryReadRepository extends AbstractJpaReadRepository {

  private static final String CHECK_SCALE_DATE = "checkScaleDate";
  private static final String CHECK_SCALE_ID = "checkScaleId";
  private static final String PRIM_CHECK = "primCheck";
  private static final String PRIM_ORIG = "primOrig";

  /**
   * {@code scs_check_scale_summary_vw_pkg.search_recs} with the filter's licence criteria and sort codes
   * 8 then 1: {@code check_scale_date DESC, check_scale_id DESC} (that package sorts every code
   * descending), Oracle's DESC putting nulls first.
   */
  public List<CheckScaleSummary> searchScalerCheckScaleSummaries(
      ScalerCheckScaleFilter filter, String scalerLicenceNo) {
    return query("""
        SELECT v.checkScaleId AS checkScaleId, v.scaleSiteIdNmbr AS scaleSiteIdNmbr,
               v.primCheckLicenceNo AS primCheck, v.secCheckLicenceNo AS secCheck,
               v.primOrigLicenceNo AS primOrig, v.secOrigLicenceNo AS secOrig,
               v.origScaleDate AS origScaleDate, v.checkScaleDate AS checkScaleDate,
               v.pieceDiff AS pieceDiff, v.volumeVariance AS volumeVariance,
               v.valueVariance AS valueVariance, v.replacedInd AS replacedInd,
               v.checkScaleTypeCode AS checkScaleTypeCode, v.recordType AS recordType,
               v.followedGoodPracticeInd AS followedGoodPracticeInd,
               v.originalWithinStandardInd AS originalWithinStandardInd
        FROM CheckScaleSummaryViewEntity v""",
        licences(
            filter.primCheckLicenceNo(scalerLicenceNo), filter.secCheckLicenceNo(scalerLicenceNo),
            filter.primOrigLicenceNo(scalerLicenceNo), filter.secOrigLicenceNo(scalerLicenceNo)),
        " ORDER BY v.checkScaleDate DESC NULLS FIRST, v.checkScaleId DESC NULLS FIRST")
        .getResultList().stream()
        .map(t -> new CheckScaleSummary(
            t.get(CHECK_SCALE_ID, Long.class),
            t.get("scaleSiteIdNmbr", String.class),
            t.get(PRIM_CHECK, String.class),
            t.get("secCheck", String.class),
            t.get(PRIM_ORIG, String.class),
            t.get("secOrig", String.class),
            t.get("origScaleDate", LocalDate.class),
            t.get(CHECK_SCALE_DATE, LocalDate.class),
            t.get("pieceDiff", BigDecimal.class),
            t.get("volumeVariance", BigDecimal.class),
            t.get("valueVariance", BigDecimal.class),
            YesNo.fromCode(t.get("replacedInd", String.class)),
            t.get("checkScaleTypeCode", String.class),
            t.get("recordType", String.class),
            YesNo.fromCode(t.get("followedGoodPracticeInd", String.class)),
            YesNo.fromCode(t.get("originalWithinStandardInd", String.class))))
        .toList();
  }

  /**
   * {@code scs_summary_check_scal_vw_pkg.search_recs} with the licence in all four licence criteria, every
   * other criterion null, and sort codes 10 then 0: {@code check_scale_date DESC} (nulls first) and nothing
   * after it (code 0 selects no column).
   */
  public List<SummaryCheckScaleEntry> searchScalerSummaryCheckScales(String scalerLicenceNo) {
    return query("""
        SELECT v.checkScaleId AS checkScaleId, v.ckscType AS ckscType,
               v.primCheckLicenceNo AS primCheck, v.primOrigLicenceNo AS primOrig,
               v.origScaleDate AS origScaleDate, v.checkScaleDate AS checkScaleDate,
               v.pieceDiff AS pieceDiff, v.volumeVariance AS volumeVariance,
               v.valueVariance AS valueVariance, v.replacedInd AS replacedInd,
               v.checkScaleTypeCode AS checkScaleTypeCode,
               v.followedGoodPracticeInd AS followedGoodPracticeInd,
               v.originalWithinStandardInd AS originalWithinStandardInd
        FROM SummaryCheckScaleViewEntity v""",
        licences(scalerLicenceNo, scalerLicenceNo, scalerLicenceNo, scalerLicenceNo),
        " ORDER BY v.checkScaleDate DESC NULLS FIRST")
        .getResultList().stream()
        .map(t -> new SummaryCheckScaleEntry(
            t.get(CHECK_SCALE_ID, Long.class),
            t.get("ckscType", String.class),
            t.get(PRIM_CHECK, String.class),
            t.get(PRIM_ORIG, String.class),
            t.get("origScaleDate", LocalDate.class),
            t.get(CHECK_SCALE_DATE, LocalDate.class),
            t.get("pieceDiff", BigDecimal.class),
            t.get("volumeVariance", BigDecimal.class),
            t.get("valueVariance", BigDecimal.class),
            YesNo.fromCode(t.get("replacedInd", String.class)),
            t.get("checkScaleTypeCode", String.class),
            YesNo.fromCode(t.get("followedGoodPracticeInd", String.class)),
            YesNo.fromCode(t.get("originalWithinStandardInd", String.class))))
        .toList();
  }

  /** The four licence criteria, in the packages' order. */
  private static Where licences(String primCheck, String secCheck, String primOrig, String secOrig) {
    return new Where().anyLike(
        "v.primCheckLicenceNo", PRIM_CHECK, primCheck,
        "v.secCheckLicenceNo", "secCheck", secCheck,
        "v.primOrigLicenceNo", PRIM_ORIG, primOrig,
        "v.secOrigLicenceNo", "secOrig", secOrig);
  }
}
