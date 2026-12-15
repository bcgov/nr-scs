package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Objects;

/**
 * A {@code SCALER_TRAINING} row (a scaler's exam / upgrade), for inserting one — the JPA port of
 * {@code scs_scaler_training_pkg.insert_rec}: the key, the completion date and the user ids, as it
 * inserted them. The trigger {@code SCS_SRTR_BR_IU_TRG} sets the timestamps and revision count.
 */
@Entity
@Table(name = "SCALER_TRAINING")
@IdClass(ScalerTrainingEntity.Key.class)
public class ScalerTrainingEntity {

  @Id
  @Column(name = "SCALER_LICENCE_NO", length = 4)
  private String scalerLicenceNo;

  @Id
  @Column(name = "SCALER_TRAINING_CLASS_CODE", length = 4)
  private String scalerTrainingClassCode;

  @Id
  @Column(name = "SCALER_TRAINING_TYPE_ID", length = 4)
  private String scalerTrainingTypeId;

  @Column(name = "COMPLETION_DATE")
  private LocalDate completionDate;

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

  protected ScalerTrainingEntity() {
    // JPA
  }

  public static ScalerTrainingEntity forInsert(
      String scalerLicenceNo, String classCode, String typeId, LocalDate completionDate, String userId) {
    ScalerTrainingEntity entity = new ScalerTrainingEntity();
    entity.scalerLicenceNo = scalerLicenceNo;
    entity.scalerTrainingClassCode = classCode;
    entity.scalerTrainingTypeId = typeId;
    entity.completionDate = completionDate;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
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

  /** The primary key {@code SRTR_PK}: licence, class and type. */
  public static class Key implements Serializable {
    private String scalerLicenceNo;
    private String scalerTrainingClassCode;
    private String scalerTrainingTypeId;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(scalerLicenceNo, key.scalerLicenceNo)
          && Objects.equals(scalerTrainingClassCode, key.scalerTrainingClassCode)
          && Objects.equals(scalerTrainingTypeId, key.scalerTrainingTypeId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(scalerLicenceNo, scalerTrainingClassCode, scalerTrainingTypeId);
    }
  }
}
