package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_RISK_SUMMARY_VW} (a risk assessment with its rating and the rating's range), read-only
 * — the port of {@code scs_risk_summary_vw_pkg.search_recs} for the scaler record's Risk Rating tab
 * ({@code ScalerRiskRatingReadRepository}). Granted to SCS's proxy role, so mapped as the view it is, with
 * the columns that read uses; the rating itself is worked out in the view and stays in Oracle.
 *
 * <p>{@code RISK_QUESTIONNAIRE_ID} is the {@code @Id} because JPA needs one; the view is read through
 * {@code Tuple} projections, never as entities, so nothing relies on its being unique.
 */
@Entity
@Immutable
@Table(name = "SCS_RISK_SUMMARY_VW")
public class RiskSummaryViewEntity {

  @Id
  @Column(name = "RISK_QUESTIONNAIRE_ID")
  private Long riskQuestionnaireId;

  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "SCALER_ASSESSMENT_IND")
  private String scalerAssessmentInd;

  @Column(name = "ENTRY_TIMESTAMP")
  private LocalDateTime entryTimestamp;

  @Column(name = "RISK_RATING")
  private BigDecimal riskRating;

  @Column(name = "RISK_TYPE_CODE")
  private String riskTypeCode;

  @Column(name = "CODE_DESCRIPTION")
  private String codeDescription;

  @Column(name = "RANGE_LOW_VALUE")
  private Integer rangeLowValue;

  @Column(name = "RANGE_HIGH_VALUE")
  private Integer rangeHighValue;

  @Column(name = "RATING_DESCRIPTION")
  private String ratingDescription;

  @Column(name = "VERSION_NO")
  private Long versionNo;

  protected RiskSummaryViewEntity() {
    // for JPA
  }

  public Long getRiskQuestionnaireId() {
    return riskQuestionnaireId;
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getScalerAssessmentInd() {
    return scalerAssessmentInd;
  }

  public LocalDateTime getEntryTimestamp() {
    return entryTimestamp;
  }

  public BigDecimal getRiskRating() {
    return riskRating;
  }

  public String getRiskTypeCode() {
    return riskTypeCode;
  }

  public String getCodeDescription() {
    return codeDescription;
  }

  public Integer getRangeLowValue() {
    return rangeLowValue;
  }

  public Integer getRangeHighValue() {
    return rangeHighValue;
  }

  public String getRatingDescription() {
    return ratingDescription;
  }

  public Long getVersionNo() {
    return versionNo;
  }
}
