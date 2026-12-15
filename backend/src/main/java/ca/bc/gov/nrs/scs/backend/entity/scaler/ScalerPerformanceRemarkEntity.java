package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * A {@code SCALER_PERFORMANCE_REMARK} row — the port of {@code scs_scaler_performanc_rmrk_pkg}: its reads
 * ({@code search_recs} / {@code select_rec}, {@code PerformanceRemarkReadRepository}) and its
 * {@code insert_rec} ({@link #forInsert}); {@code update_rec} / {@code delete_rec} are JPQL bulk statements
 * ({@code PerformanceRemarkRepository}).
 *
 * <p>The trigger {@code SCS_SCPR_BR_IU_TRG} owns, and so this never writes: the id (from
 * {@code scaler_performance_remark_seq}; {@link TriggerAssigned} reads it back, as the package's
 * {@code RETURNING} did), {@code logged_userid} (on insert {@code NVL(entry_userid, USER)}, on update
 * {@code :OLD.logged_userid} — whatever the package passed for it was overwritten), the timestamps and
 * the revision count.
 *
 * <p>{@code LOGGED_TIMESTAMP} is a {@code DATE} carrying a time: it is mapped as one, so the package's
 * {@code ORDER BY logged_timestamp DESC} orders by the time too; the remark's mapper keeps only its date,
 * as {@code getLocalDateNullable} did. Read through {@code Tuple} projections, never as managed entities.
 */
@Entity
@Table(name = "SCALER_PERFORMANCE_REMARK")
public class ScalerPerformanceRemarkEntity {

  @Id
  @TriggerAssigned
  @Column(name = "SCALER_PERFORMANCE_REMARK_ID")
  private Long scalerPerformanceRemarkId;

  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "LOGGED_TIMESTAMP")
  private LocalDateTime loggedTimestamp;

  @Column(name = "LOGGED_USERID", insertable = false, updatable = false)
  private String loggedUserid;

  @Column(name = "PERFORMANCE_REMARK_DESC")
  private String performanceRemarkDesc;

  @Column(name = "SCALER_PERFORMANCE_ACTN_CODE")
  private String scalerPerformanceActnCode;

  @Column(name = "SCALER_PERFORMANCE_OUTCM_CODE")
  private String scalerPerformanceOutcmCode;

  @Column(name = "OUTCOME_DESC")
  private String outcomeDesc;

  @Column(name = "SUSPEND_START_DATE")
  private LocalDate suspendStartDate;

  @Column(name = "CHECK_SCALE_ID")
  private Long checkScaleId;

  @Column(name = "SUSPEND_END_DATE")
  private LocalDate suspendEndDate;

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

  protected ScalerPerformanceRemarkEntity() {
    // for JPA
  }

  /**
   * The row {@code insert_rec} inserted, less what the trigger sets. {@code logged_timestamp} is a
   * {@code DATE} the package was bound a date for ({@code setDate}), so midnight of the logged date.
   */
  @SuppressWarnings("java:S107") // one argument per column the package took
  public static ScalerPerformanceRemarkEntity forInsert(
      String scalerLicenceNo,
      LocalDate loggedDate,
      String performanceRemarkDesc,
      String scalerPerformanceActnCode,
      String scalerPerformanceOutcmCode,
      String outcomeDesc,
      LocalDate suspendStartDate,
      Long checkScaleId,
      LocalDate suspendEndDate,
      String userId) {
    ScalerPerformanceRemarkEntity entity = new ScalerPerformanceRemarkEntity();
    entity.scalerLicenceNo = scalerLicenceNo;
    entity.loggedTimestamp = loggedDate == null ? null : loggedDate.atStartOfDay();
    entity.performanceRemarkDesc = performanceRemarkDesc;
    entity.scalerPerformanceActnCode = scalerPerformanceActnCode;
    entity.scalerPerformanceOutcmCode = scalerPerformanceOutcmCode;
    entity.outcomeDesc = outcomeDesc;
    entity.suspendStartDate = suspendStartDate;
    entity.checkScaleId = checkScaleId;
    entity.suspendEndDate = suspendEndDate;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  public Long getScalerPerformanceRemarkId() {
    return scalerPerformanceRemarkId;
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public LocalDateTime getLoggedTimestamp() {
    return loggedTimestamp;
  }

  public String getLoggedUserid() {
    return loggedUserid;
  }

  public String getPerformanceRemarkDesc() {
    return performanceRemarkDesc;
  }

  public String getScalerPerformanceActnCode() {
    return scalerPerformanceActnCode;
  }

  public String getScalerPerformanceOutcmCode() {
    return scalerPerformanceOutcmCode;
  }

  public String getOutcomeDesc() {
    return outcomeDesc;
  }

  public LocalDate getSuspendStartDate() {
    return suspendStartDate;
  }

  public Long getCheckScaleId() {
    return checkScaleId;
  }

  public LocalDate getSuspendEndDate() {
    return suspendEndDate;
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
