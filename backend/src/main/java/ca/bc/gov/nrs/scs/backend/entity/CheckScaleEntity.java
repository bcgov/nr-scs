package ca.bc.gov.nrs.scs.backend.entity;

import ca.bc.gov.nrs.scs.backend.entity.scaler.TriggerAssigned;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;

/**
 * A {@code CHECK_SCALE} row, for inserting one — the JPA port of {@code scs_check_scale_pkg.insert_rec},
 * which inserted exactly these columns (every column of the table but the id, the timestamps and the
 * revision count). {@code update_rec} / {@code delete_rec} are JPQL bulk statements
 * ({@code CheckScaleWriteRepository}), so the fields carry their names.
 *
 * <p>The trigger {@code SCS_CKSC_BR_IU_TRG} takes the id from {@code check_scale_seq} ({@link TriggerAssigned}
 * reads it back, as the package's {@code RETURNING} did) and sets the timestamps and revision count; none
 * of those is mapped. Never read as a managed entity.
 */
@Entity
@Table(name = "CHECK_SCALE")
public class CheckScaleEntity {

  @Id
  @TriggerAssigned
  @Column(name = "CHECK_SCALE_ID")
  private Long checkScaleId;

  @Column(name = "CHECK_SCALE_TYPE_CODE")
  private String checkScaleTypeCode;

  @Column(name = "CKSC_TYPE")
  private String ckscType;

  @Column(name = "PARTIAL_IND")
  private String partialInd;

  @Column(name = "FOLLOWED_GOOD_PRACTICE_IND")
  private String followedGoodPracticeInd;

  @Column(name = "ORIGINAL_WITHIN_STANDARD_IND")
  private String originalWithinStandardInd;

  @Column(name = "ORIGINAL_SCALE_NET_VALUE")
  private Double originalScaleNetValue;

  @Column(name = "CHECK_SCALE_NET_VALUE")
  private Double checkScaleNetValue;

  @Column(name = "CHK_SCALER_COMMENT_TXT")
  private String chkScalerCommentTxt;

  @Column(name = "ORG_LOG_TALLY_DOC_NO")
  private String orgLogTallyDocNo;

  @Column(name = "ORG_LOG_TALLY_VER")
  private Integer orgLogTallyVer;

  @Column(name = "CHK_LOG_TALLY_DOC_NO")
  private String chkLogTallyDocNo;

  @Column(name = "CHK_LOG_TALLY_VER")
  private Integer chkLogTallyVer;

  @Column(name = "ORG_SAMPLE_LOG_TALLY_VER")
  private Integer orgSampleLogTallyVer;

  @Column(name = "ORG_SAMPLE_LOG_TALLY_DOC_NO")
  private String orgSampleLogTallyDocNo;

  @Column(name = "CHK_SAMPLE_LOG_TALLY_VER")
  private Integer chkSampleLogTallyVer;

  @Column(name = "CHK_SAMPLE_LOG_TALLY_DOC_NO")
  private String chkSampleLogTallyDocNo;

  @Column(name = "ORIGINAL_SCALER_LICENCE_NO")
  private String originalScalerLicenceNo;

  @Column(name = "CHECK_SCALER_LICENCE_NO")
  private String checkScalerLicenceNo;

  @Column(name = "SCALE_SITE_ID_NMBR")
  private String scaleSiteIdNmbr;

  @Column(name = "TIMBER_MARK")
  private String timberMark;

  @Column(name = "LOAD_ARRIVAL_NUMBER")
  private String loadArrivalNumber;

  @Column(name = "WEIGH_SLIP_NUMBER")
  private Integer weighSlipNumber;

  @Column(name = "CHECK_REPLACES_ORIGINAL_IND")
  private String checkReplacesOriginalInd;

  @Column(name = "POPULATION")
  private String population;

  @Column(name = "STRATUM")
  private String stratum;

  @Column(name = "SAMPLING_YEAR")
  private Integer samplingYear;

  @Column(name = "ORIGINAL_SCALE_DATE")
  private LocalDate originalScaleDate;

  @Column(name = "ORIGINAL_SCALE_RETURN_NO")
  private Integer originalScaleReturnNo;

  @Column(name = "ORIGINAL_SCALE_TOTAL_TOPS")
  private Integer originalScaleTotalTops;

  @Column(name = "ORIGINAL_SCALE_TOTAL_BUTTS")
  private Integer originalScaleTotalButts;

  @Column(name = "ORIGINAL_SCALE_TOTAL_LENGTH")
  private Double originalScaleTotalLength;

  @Column(name = "CHK_SCALE_DATE")
  private LocalDate chkScaleDate;

  @Column(name = "CHK_SCALE_RETURN_NO")
  private Integer chkScaleReturnNo;

  @Column(name = "CHK_SCALE_TOTAL_TOPS")
  private Integer chkScaleTotalTops;

  @Column(name = "CHK_SCALE_TOTAL_BUTTS")
  private Integer chkScaleTotalButts;

  @Column(name = "CHK_SCALE_TOTAL_LENGTH")
  private Double chkScaleTotalLength;

  @Column(name = "ENTRY_USERID", updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID")
  private String updateUserid;

  protected CheckScaleEntity() {
    // JPA
  }

  /** A new row: every column the package inserted is set through {@link Builder}. */
  public static Builder builder() {
    return new Builder();
  }

  /** The id the trigger assigned, once the row is inserted. */
  public Long getCheckScaleId() {
    return checkScaleId;
  }

  /** Sets the columns {@code insert_rec} took, one per call; {@link #build} adds the user ids. */
  public static final class Builder {
    private final CheckScaleEntity entity = new CheckScaleEntity();

    public Builder checkScaleTypeCode(String value) {
      entity.checkScaleTypeCode = value;
      return this;
    }

    public Builder ckscType(String value) {
      entity.ckscType = value;
      return this;
    }

    public Builder partialInd(String value) {
      entity.partialInd = value;
      return this;
    }

    public Builder followedGoodPracticeInd(String value) {
      entity.followedGoodPracticeInd = value;
      return this;
    }

    public Builder originalWithinStandardInd(String value) {
      entity.originalWithinStandardInd = value;
      return this;
    }

    public Builder originalScaleNetValue(Double value) {
      entity.originalScaleNetValue = value;
      return this;
    }

    public Builder checkScaleNetValue(Double value) {
      entity.checkScaleNetValue = value;
      return this;
    }

    public Builder chkScalerCommentTxt(String value) {
      entity.chkScalerCommentTxt = value;
      return this;
    }

    public Builder orgLogTallyDocNo(String value) {
      entity.orgLogTallyDocNo = value;
      return this;
    }

    public Builder orgLogTallyVer(Integer value) {
      entity.orgLogTallyVer = value;
      return this;
    }

    public Builder chkLogTallyDocNo(String value) {
      entity.chkLogTallyDocNo = value;
      return this;
    }

    public Builder chkLogTallyVer(Integer value) {
      entity.chkLogTallyVer = value;
      return this;
    }

    public Builder orgSampleLogTallyVer(Integer value) {
      entity.orgSampleLogTallyVer = value;
      return this;
    }

    public Builder orgSampleLogTallyDocNo(String value) {
      entity.orgSampleLogTallyDocNo = value;
      return this;
    }

    public Builder chkSampleLogTallyVer(Integer value) {
      entity.chkSampleLogTallyVer = value;
      return this;
    }

    public Builder chkSampleLogTallyDocNo(String value) {
      entity.chkSampleLogTallyDocNo = value;
      return this;
    }

    public Builder originalScalerLicenceNo(String value) {
      entity.originalScalerLicenceNo = value;
      return this;
    }

    public Builder checkScalerLicenceNo(String value) {
      entity.checkScalerLicenceNo = value;
      return this;
    }

    public Builder scaleSiteIdNmbr(String value) {
      entity.scaleSiteIdNmbr = value;
      return this;
    }

    public Builder timberMark(String value) {
      entity.timberMark = value;
      return this;
    }

    public Builder loadArrivalNumber(String value) {
      entity.loadArrivalNumber = value;
      return this;
    }

    public Builder weighSlipNumber(Integer value) {
      entity.weighSlipNumber = value;
      return this;
    }

    public Builder checkReplacesOriginalInd(String value) {
      entity.checkReplacesOriginalInd = value;
      return this;
    }

    public Builder population(String value) {
      entity.population = value;
      return this;
    }

    public Builder stratum(String value) {
      entity.stratum = value;
      return this;
    }

    public Builder samplingYear(Integer value) {
      entity.samplingYear = value;
      return this;
    }

    public Builder originalScaleDate(LocalDate value) {
      entity.originalScaleDate = value;
      return this;
    }

    public Builder originalScaleReturnNo(Integer value) {
      entity.originalScaleReturnNo = value;
      return this;
    }

    public Builder originalScaleTotalTops(Integer value) {
      entity.originalScaleTotalTops = value;
      return this;
    }

    public Builder originalScaleTotalButts(Integer value) {
      entity.originalScaleTotalButts = value;
      return this;
    }

    public Builder originalScaleTotalLength(Double value) {
      entity.originalScaleTotalLength = value;
      return this;
    }

    public Builder chkScaleDate(LocalDate value) {
      entity.chkScaleDate = value;
      return this;
    }

    public Builder chkScaleReturnNo(Integer value) {
      entity.chkScaleReturnNo = value;
      return this;
    }

    public Builder chkScaleTotalTops(Integer value) {
      entity.chkScaleTotalTops = value;
      return this;
    }

    public Builder chkScaleTotalButts(Integer value) {
      entity.chkScaleTotalButts = value;
      return this;
    }

    public Builder chkScaleTotalLength(Double value) {
      entity.chkScaleTotalLength = value;
      return this;
    }

    /** The row, with the signed-in user as entry and update user, as the package was given them. */
    public CheckScaleEntity build(String userId) {
      entity.entryUserid = userId;
      entity.updateUserid = userId;
      return entity;
    }
  }
}
