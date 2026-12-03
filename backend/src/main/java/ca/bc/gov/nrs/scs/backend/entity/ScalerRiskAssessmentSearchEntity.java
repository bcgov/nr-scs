package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_RISK_SCALER_VW}, read-only: the scaler risk assessment search's source, queried
 * through {@link ca.bc.gov.nrs.scs.backend.specification.ScalerRiskAssessmentSearchSpecifications} as
 * nr-cbr's searches are. It replaces {@code scs_risk_scaler_vw_pkg.search_recs}, which read the same view
 * and selected its columns as they are (no transforms). SCS writes assessments through the risk
 * questionnaire packages, never through JPA.
 *
 * <p>The view is granted to SCS's proxy account, so it is mapped as it is (no {@code @Subselect}).
 * Checked on DEV on 2026-12-03: 55 rows, one per {@code RISK_QUESTIONNAIRE_ID} (55 distinct, never
 * null), so that is the {@code @Id}. {@code SCALER_LICENCE_TYPE_CODE} is the scaler's SCS and WA types
 * run together: {@code SCS} (37 rows) or {@code SCSWA} (18). {@code SCALER_CLIENT_LOC} is
 * {@code "<client #> / 00"}. The view's two placeholder columns ({@code SCALAR_TRAINING_TYPE},
 * {@code SCALER_APPOINTMENT_TYPE}, always '') are not mapped.
 */
@Entity
@Immutable
@Table(name = "SCS_RISK_SCALER_VW")
public class ScalerRiskAssessmentSearchEntity {

  @Id
  @Column(name = "RISK_QUESTIONNAIRE_ID", nullable = false)
  private Long riskQuestionnaireId;

  @Column(name = "RISK_RATING")
  private BigDecimal riskRating;

  @Column(name = "SCALER_LICENCE_NO", length = 4)
  private String scalerLicenceNo;

  @Column(name = "VERSION_NO")
  private Long versionNo;

  @Column(name = "MAX_RISK_RATING")
  private BigDecimal maxRiskRating;

  @Column(name = "RATING_DESCRIPTION", length = 120)
  private String ratingDescription;

  @Column(name = "RISK_TYPE_CODE", length = 4)
  private String riskTypeCode;

  @Column(name = "CODE_DESCRIPTION", length = 120)
  private String codeDescription;

  @Column(name = "RANGE_LOW_VALUE")
  private Integer rangeLowValue;

  @Column(name = "RANGE_HIGH_VALUE")
  private Integer rangeHighValue;

  @Column(name = "NUM_RESP")
  private BigDecimal numResp;

  @Column(name = "QUEST_COUNT")
  private BigDecimal questCount;

  @Column(name = "COMPLETE_IND", length = 1)
  private String completeInd;

  @Column(name = "ORG_UNIT_NAME", length = 100)
  private String orgUnitName;

  @Column(name = "ORG_UNIT_NO")
  private Long orgUnitNo;

  @Column(name = "CLIENT_NUMBER", length = 8)
  private String clientNumber;

  @Column(name = "CLIENT_NAME", length = 92)
  private String clientName;

  @Column(name = "LICENCE_TYPE", length = 242)
  private String licenceType;

  @Column(name = "SCALER_CLIENT_LOC", length = 13)
  private String scalerClientLoc;

  @Column(name = "SCALER_LICENCE_TYPE_CODE", length = 8)
  private String scalerLicenceTypeCode;

  protected ScalerRiskAssessmentSearchEntity() {
    // JPA
  }

  public Long getRiskQuestionnaireId() {
    return riskQuestionnaireId;
  }

  public BigDecimal getRiskRating() {
    return riskRating;
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public Long getVersionNo() {
    return versionNo;
  }

  public BigDecimal getMaxRiskRating() {
    return maxRiskRating;
  }

  public String getRatingDescription() {
    return ratingDescription;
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

  public BigDecimal getNumResp() {
    return numResp;
  }

  public BigDecimal getQuestCount() {
    return questCount;
  }

  public String getCompleteInd() {
    return completeInd;
  }

  public String getOrgUnitName() {
    return orgUnitName;
  }

  public Long getOrgUnitNo() {
    return orgUnitNo;
  }

  public String getClientNumber() {
    return clientNumber;
  }

  public String getClientName() {
    return clientName;
  }

  public String getLicenceType() {
    return licenceType;
  }

  public String getScalerClientLoc() {
    return scalerClientLoc;
  }

  public String getScalerLicenceTypeCode() {
    return scalerLicenceTypeCode;
  }
}
