package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * A {@code SCALER_LICENCE_ATTRIBUTE} row (a scaler's appointment), for inserting one — the JPA port of
 * {@code scs_scaler_licence_attribt_pkg.insert_rec}, which inserted exactly these columns: the
 * appointment, with no cancellation (both null on insert, as the check constraint {@code SLAT_CK1}
 * requires together), and the user ids.
 *
 * <p>The trigger {@code SCS_SLAT_BR_IU_TRG} takes the id from {@code scaler_licence_attribute_seq}
 * ({@link TriggerAssigned} reads it back, as the package's {@code RETURNING} did) and sets the
 * timestamps and revision count.
 */
@Entity
@Table(name = "SCALER_LICENCE_ATTRIBUTE")
public class ScalerLicenceAttributeEntity {

  @Id
  @TriggerAssigned
  @Column(name = "SCALER_LICENCE_ATTRIBUTE_ID")
  private Long scalerLicenceAttributeId;

  @Column(name = "SCALER_LICENCE_NO", length = 4)
  private String scalerLicenceNo;

  @Column(name = "SCALER_APPOINTMENT_TYPE", length = 4)
  private String scalerAppointmentType;

  @Column(name = "SCALE_GRADING_SYSTEM_CODE", length = 4)
  private String scaleGradingSystemCode;

  @Column(name = "ORG_UNIT_NO")
  private Long orgUnitNo;

  @Column(name = "PROVINCE_WIDE_IND", length = 1)
  private String provinceWideInd;

  @Column(name = "ISSUED_DATE")
  private LocalDate issuedDate;

  @Column(name = "EXPIRY_DATE")
  private LocalDate expiryDate;

  @Column(name = "CANCELLATION_DATE")
  private LocalDate cancellationDate;

  @Column(name = "CANCELLATION_REASON_TXT", length = 200)
  private String cancellationReasonTxt;

  @Column(name = "ENTRY_USERID", length = 30, updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID", length = 30)
  private String updateUserid;

  // Read-only: set by the table's BEFORE INSERT OR UPDATE trigger, never written from Java. Mapped for
  // ScalerReadRepository's reads (the select_rec / search_recs ports).
  @Column(name = "ENTRY_TIMESTAMP", insertable = false, updatable = false)
  private LocalDateTime entryTimestamp;

  @Column(name = "UPDATE_TIMESTAMP", insertable = false, updatable = false)
  private LocalDateTime updateTimestamp;

  @Column(name = "REVISION_COUNT", insertable = false, updatable = false)
  private Long revisionCount;

  protected ScalerLicenceAttributeEntity() {
    // JPA
  }

  /** The row {@code insert_rec} inserted: no cancellation on insert. */
  @SuppressWarnings("java:S107") // one argument per column the package took
  public static ScalerLicenceAttributeEntity forInsert(
      String scalerLicenceNo,
      String scalerAppointmentType,
      String scaleGradingSystemCode,
      Long orgUnitNo,
      String provinceWideInd,
      LocalDate issuedDate,
      LocalDate expiryDate,
      String userId) {
    ScalerLicenceAttributeEntity entity = new ScalerLicenceAttributeEntity();
    entity.scalerLicenceNo = scalerLicenceNo;
    entity.scalerAppointmentType = scalerAppointmentType;
    entity.scaleGradingSystemCode = scaleGradingSystemCode;
    entity.orgUnitNo = orgUnitNo;
    entity.provinceWideInd = provinceWideInd;
    entity.issuedDate = issuedDate;
    entity.expiryDate = expiryDate;
    entity.cancellationDate = null;
    entity.cancellationReasonTxt = null;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  /** The id the trigger assigned, once the row is inserted. */
  public Long getScalerLicenceAttributeId() {
    return scalerLicenceAttributeId;
  }

  public LocalDateTime getEntryTimestamp() {
    return entryTimestamp;
  }

  public LocalDateTime getUpdateTimestamp() {
    return updateTimestamp;
  }

  public Long getRevisionCount() {
    return revisionCount;
  }
}
