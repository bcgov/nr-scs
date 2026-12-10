package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_RISK_SCALE_SITE_VW}, read-only: the scale site risk assessment search's source,
 * queried through
 * {@link ca.bc.gov.nrs.scs.backend.specification.ScaleSiteRiskAssessmentSearchSpecifications} as nr-cbr's
 * searches are. It replaces {@code scs_risk_scale_site_vw_pkg.search_recs}, which read the same view and
 * selected its columns as they are (no transforms). SCS writes assessments through the risk
 * questionnaire packages, never through JPA.
 *
 * <p>The view is granted to SCS's proxy account, so it is mapped as it is (no {@code @Subselect}).
 * Checked on DEV on 2026-12-03: 43 rows, one per {@code RISK_QUESTIONNAIRE_ID} (43 distinct, never
 * null), so that is the {@code @Id}. Owner client numbers are eight digits.
 *
 * <p>{@code METHOD_TYPE_CODE_NAME} is the site's methods joined with ", " in the order Piece, Weight,
 * Special Forest Product, with no trailing separator (unlike the scale site search's view).
 * {@code WS} / {@code PS} / {@code SF} are 'Y' when the site has that method, else null (this view has
 * no Cruise Based flag). {@code DISTRICT} is {@code "<region code> - <district name>"}, and
 * {@code ORG_UNIT_NO} is the site's district.
 */
@Entity
@Immutable
@Table(name = "SCS_RISK_SCALE_SITE_VW")
public class ScaleSiteRiskAssessmentSearchEntity {

  @Id
  @Column(name = "RISK_QUESTIONNAIRE_ID", nullable = false)
  private Long riskQuestionnaireId;

  @Column(name = "RISK_RATING")
  private BigDecimal riskRating;

  @Column(name = "SCALE_SITE_ID_NMBR", length = 4)
  private String scaleSiteIdNmbr;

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

  @Column(name = "ORG_UNIT_NO")
  private Long orgUnitNo;

  @Column(name = "METHOD_TYPE_CODE_NAME", length = 364)
  private String methodTypeCodeName;

  @Column(name = "WS", length = 1)
  private String ws;

  @Column(name = "PS", length = 1)
  private String ps;

  @Column(name = "SF", length = 1)
  private String sf;

  @Column(name = "OWNER_CLIENT_NUMBER", length = 8)
  private String ownerClientNumber;

  @Column(name = "OWNER_CLIENT_LOCN_CODE", length = 2)
  private String ownerClientLocnCode;

  @Column(name = "SITE_NAME", length = 40)
  private String siteName;

  @Column(name = "DISTRICT", length = 109)
  private String district;

  protected ScaleSiteRiskAssessmentSearchEntity() {
    // JPA
  }

  public Long getRiskQuestionnaireId() {
    return riskQuestionnaireId;
  }

  public BigDecimal getRiskRating() {
    return riskRating;
  }

  public String getScaleSiteIdNmbr() {
    return scaleSiteIdNmbr;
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

  public Long getOrgUnitNo() {
    return orgUnitNo;
  }

  public String getMethodTypeCodeName() {
    return methodTypeCodeName;
  }

  public String getWs() {
    return ws;
  }

  public String getPs() {
    return ps;
  }

  public String getSf() {
    return sf;
  }

  public String getOwnerClientNumber() {
    return ownerClientNumber;
  }

  public String getOwnerClientLocnCode() {
    return ownerClientLocnCode;
  }

  public String getSiteName() {
    return siteName;
  }

  public String getDistrict() {
    return district;
  }
}
