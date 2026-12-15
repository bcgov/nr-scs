package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SUMMARY_CHECK_SCALE_VW}, read-only — the port of
 * {@code scs_summary_check_scal_vw_pkg.search_recs} for the scaler record's Summary Check Scales tab
 * ({@code CheckScaleSummaryReadRepository}). Granted to SCS's proxy role, so mapped as the view it is,
 * with the columns that read uses.
 *
 * <p>{@code CHECK_SCALE_ID} is not unique in the view; it is the {@code @Id} only because JPA needs one.
 * The view is read through {@code Tuple} projections, never as entities, so nothing relies on it.
 */
@Entity
@Immutable
@Table(name = "SCS_SUMMARY_CHECK_SCALE_VW")
public class SummaryCheckScaleViewEntity {

  @Id
  @Column(name = "CHECK_SCALE_ID")
  private Long checkScaleId;

  @Column(name = "CKSC_TYPE")
  private String ckscType;

  @Column(name = "SCALE_SITE_ID_NMBR")
  private String scaleSiteIdNmbr;

  @Column(name = "PRIM_CHECK_LICENCE_NO")
  private String primCheckLicenceNo;

  @Column(name = "SEC_CHECK_LICENCE_NO")
  private String secCheckLicenceNo;

  @Column(name = "PRIM_ORIG_LICENCE_NO")
  private String primOrigLicenceNo;

  @Column(name = "SEC_ORIG_LICENCE_NO")
  private String secOrigLicenceNo;

  @Column(name = "ORIG_SCALE_DATE")
  private LocalDate origScaleDate;

  @Column(name = "CHECK_SCALE_DATE")
  private LocalDate checkScaleDate;

  @Column(name = "PIECE_DIFF")
  private BigDecimal pieceDiff;

  @Column(name = "VOLUME_VARIANCE")
  private BigDecimal volumeVariance;

  @Column(name = "VALUE_VARIANCE")
  private BigDecimal valueVariance;

  @Column(name = "REPLACED_IND")
  private String replacedInd;

  @Column(name = "CHECK_SCALE_TYPE_CODE")
  private String checkScaleTypeCode;

  @Column(name = "RECORD_TYPE")
  private String recordType;

  @Column(name = "FOLLOWED_GOOD_PRACTICE_IND")
  private String followedGoodPracticeInd;

  @Column(name = "ORIGINAL_WITHIN_STANDARD_IND")
  private String originalWithinStandardInd;

  protected SummaryCheckScaleViewEntity() {
    // for JPA
  }

  public Long getCheckScaleId() {
    return checkScaleId;
  }

  public String getCkscType() {
    return ckscType;
  }

  public String getScaleSiteIdNmbr() {
    return scaleSiteIdNmbr;
  }

  public String getPrimCheckLicenceNo() {
    return primCheckLicenceNo;
  }

  public String getSecCheckLicenceNo() {
    return secCheckLicenceNo;
  }

  public String getPrimOrigLicenceNo() {
    return primOrigLicenceNo;
  }

  public String getSecOrigLicenceNo() {
    return secOrigLicenceNo;
  }

  public LocalDate getOrigScaleDate() {
    return origScaleDate;
  }

  public LocalDate getCheckScaleDate() {
    return checkScaleDate;
  }

  public BigDecimal getPieceDiff() {
    return pieceDiff;
  }

  public BigDecimal getVolumeVariance() {
    return volumeVariance;
  }

  public BigDecimal getValueVariance() {
    return valueVariance;
  }

  public String getReplacedInd() {
    return replacedInd;
  }

  public String getCheckScaleTypeCode() {
    return checkScaleTypeCode;
  }

  public String getRecordType() {
    return recordType;
  }

  public String getFollowedGoodPracticeInd() {
    return followedGoodPracticeInd;
  }

  public String getOriginalWithinStandardInd() {
    return originalWithinStandardInd;
  }
}
