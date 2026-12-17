package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * The check scale columns the two check scale list views share, {@code SCS_CHECK_SCALE_SUMMARY_VW}
 * ({@link CheckScaleSummaryViewEntity}) and {@code SCS_SUMMARY_CHECK_SCALE_VW}
 * ({@link SummaryCheckScaleViewEntity}): the check scale, its site, the four licence roles, the dates and
 * the variances. Both are read through {@code Tuple} projections in {@code CheckScaleSummaryReadRepository}.
 *
 * <p>{@code CHECK_SCALE_ID} is not unique in either view; it is the {@code @Id} only because JPA needs one,
 * and nothing relies on it, as no row is ever loaded as an entity.
 */
@MappedSuperclass
public abstract class CheckScaleViewColumns {

  @Id
  @Column(name = "CHECK_SCALE_ID")
  private Long checkScaleId;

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
}
