package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * A {@code SCALER_AUTHORIZATION} row — the port of {@code scs_scaler_authorization_pkg}: its
 * {@code search_recs} ({@code ScalerAuthorizationReadRepository}) and its {@code insert_rec}
 * ({@link #forInsert}); {@code update_rec} / {@code delete_rec} are JPQL bulk statements
 * ({@code ScalerAuthorizationWriteRepository}). {@code select_rec} still goes through the package. Read
 * through {@code Tuple} projections, never as managed entities.
 *
 * <p>The trigger {@code SCS_SCAU_BR_IU_TRG} owns, and so this never writes: the id (from
 * {@code scaler_authorization_seq}; {@link TriggerAssigned} reads it back, as the package's
 * {@code RETURNING} did), the timestamps and the revision count.
 */
@Entity
@Table(name = "SCALER_AUTHORIZATION")
public class ScalerAuthorizationEntity {

  @Id
  @TriggerAssigned
  @Column(name = "SCALER_AUTHORIZATION_ID")
  private Long scalerAuthorizationId;

  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "ORG_UNIT_NO")
  private Long orgUnitNo;

  @Column(name = "DISTRICT_WIDE_IND")
  private String districtWideInd;

  @Column(name = "LETTER_ARCS_FILE_NUMBER")
  private String letterArcsFileNumber;

  @Column(name = "AUTHORIZATION_EFFECTIVE_DATE")
  private LocalDate authorizationEffectiveDate;

  @Column(name = "AUTHORIZATION_EXPIRY_DATE")
  private LocalDate authorizationExpiryDate;

  @Column(name = "EXPIRY_NOTIFICATION_IND")
  private String expiryNotificationInd;

  @Column(name = "CANCELLATION_DATE")
  private LocalDate cancellationDate;

  @Column(name = "CANCELLATION_REASON_TXT")
  private String cancellationReasonTxt;

  @Column(name = "ENTRY_TIMESTAMP", insertable = false, updatable = false)
  private LocalDateTime entryTimestamp;

  @Column(name = "ENTRY_USERID", updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_TIMESTAMP", insertable = false, updatable = false)
  private LocalDateTime updateTimestamp;

  @Column(name = "UPDATE_USERID")
  private String updateUserid;

  @Column(name = "REVISION_COUNT", insertable = false, updatable = false)
  private Long revisionCount;

  protected ScalerAuthorizationEntity() {
    // for JPA
  }

  /** The row {@code insert_rec} inserted: every column it took, less the id its trigger assigns. */
  @SuppressWarnings("java:S107") // one argument per column the package took
  public static ScalerAuthorizationEntity forInsert(
      String scalerLicenceNo,
      Long orgUnitNo,
      String districtWideInd,
      String letterArcsFileNumber,
      LocalDate authorizationEffectiveDate,
      LocalDate authorizationExpiryDate,
      String expiryNotificationInd,
      LocalDate cancellationDate,
      String cancellationReasonTxt,
      String userId) {
    ScalerAuthorizationEntity entity = new ScalerAuthorizationEntity();
    entity.scalerLicenceNo = scalerLicenceNo;
    entity.orgUnitNo = orgUnitNo;
    entity.districtWideInd = districtWideInd;
    entity.letterArcsFileNumber = letterArcsFileNumber;
    entity.authorizationEffectiveDate = authorizationEffectiveDate;
    entity.authorizationExpiryDate = authorizationExpiryDate;
    entity.expiryNotificationInd = expiryNotificationInd;
    entity.cancellationDate = cancellationDate;
    entity.cancellationReasonTxt = cancellationReasonTxt;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  public Long getScalerAuthorizationId() {
    return scalerAuthorizationId;
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public Long getOrgUnitNo() {
    return orgUnitNo;
  }

  public String getDistrictWideInd() {
    return districtWideInd;
  }

  public String getLetterArcsFileNumber() {
    return letterArcsFileNumber;
  }

  public LocalDate getAuthorizationEffectiveDate() {
    return authorizationEffectiveDate;
  }

  public LocalDate getAuthorizationExpiryDate() {
    return authorizationExpiryDate;
  }

  public String getExpiryNotificationInd() {
    return expiryNotificationInd;
  }

  public LocalDate getCancellationDate() {
    return cancellationDate;
  }

  public String getCancellationReasonTxt() {
    return cancellationReasonTxt;
  }

  public LocalDateTime getEntryTimestamp() {
    return entryTimestamp;
  }

  public String getEntryUserid() {
    return entryUserid;
  }

  public LocalDateTime getUpdateTimestamp() {
    return updateTimestamp;
  }

  public String getUpdateUserid() {
    return updateUserid;
  }

  public Long getRevisionCount() {
    return revisionCount;
  }
}
