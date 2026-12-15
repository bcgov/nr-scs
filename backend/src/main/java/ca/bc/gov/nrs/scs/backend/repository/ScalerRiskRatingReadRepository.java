package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.model.ScalerRiskRatingSummary;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The scaler record's Risk Rating tab read through JPA, a faithful port of
 * {@code scs_risk_summary_vw_pkg.search_recs} (view {@code SCS_RISK_SUMMARY_VW}, granted to
 * {@code FSA_SCS_READ_WRITE_ROLE}). {@link ScalerRiskRatingRepository} delegates here. The scale site's
 * Risk Rating tab still calls the package ({@code ScaleSiteRiskRatingRepository}).
 */
@Repository
public class ScalerRiskRatingReadRepository extends AbstractJpaReadRepository {

  /**
   * {@code search_recs} with the licence and {@code p_scaler_assessment_ind = 'Y'} given (both {@code LIKE},
   * as the package matches strings) and sort codes 2 then 0: {@code risk_questionnaire_id} ascending
   * (Oracle's ASC: nulls last) and nothing after it.
   */
  public List<ScalerRiskRatingSummary> getScalerRiskRatings(String scalerLicenceNo) {
    return query("""
        SELECT v.riskQuestionnaireId AS id, v.entryTimestamp AS entryTimestamp, v.riskRating AS riskRating,
               v.riskTypeCode AS riskTypeCode, v.codeDescription AS codeDescription,
               v.rangeLowValue AS rangeLowValue, v.rangeHighValue AS rangeHighValue,
               v.ratingDescription AS ratingDescription, v.versionNo AS versionNo
        FROM RiskSummaryViewEntity v""",
        new Where()
            .like("v.scalerLicenceNo", "licence", scalerLicenceNo)
            .like("v.scalerAssessmentInd", "scalerAssessmentInd", "Y"),
        " ORDER BY v.riskQuestionnaireId ASC NULLS LAST")
        .getResultList().stream()
        // As the JDBC mapper read them: the "Date Created" as its stored wall clock
        // (getWallClockOffsetDateTimeNullable), the range as ints, the rating as a BigDecimal.
        .map(t -> new ScalerRiskRatingSummary()
            .riskQuestionnaireId(t.get("id", Long.class))
            .entryTimestamp(wallClock(t.get("entryTimestamp", LocalDateTime.class)))
            .riskRating(t.get("riskRating", BigDecimal.class))
            .riskTypeCode(t.get("riskTypeCode", String.class))
            .codeDescription(t.get("codeDescription", String.class))
            .rangeLowValue(t.get("rangeLowValue", Integer.class))
            .rangeHighValue(t.get("rangeHighValue", Integer.class))
            .ratingDescription(t.get("ratingDescription", String.class))
            .versionNo(t.get("versionNo", Long.class)))
        .toList();
  }
}
