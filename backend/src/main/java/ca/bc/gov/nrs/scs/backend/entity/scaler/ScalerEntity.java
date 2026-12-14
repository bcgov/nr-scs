package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;

/**
 * A {@code SCALER} row, for inserting one (Create Scaler) — the JPA port of
 * {@code scs_scaler_pkg.insert_rec}, which inserted exactly these columns and nothing else.
 *
 * <p>The rest belongs to the table's trigger {@code SCS_SCLR_BR_IU_TRG}, which still runs:
 * <ul>
 *   <li>{@code scaler_licence_no} — numbered by the trigger (the next of {@code 001A}…{@code 999A},
 *       {@code 001B}…, skipping the reserved licences); {@link TriggerAssigned} reads it back, as the
 *       package's {@code RETURNING} did;</li>
 *   <li>{@code entry_timestamp}, {@code update_timestamp}, {@code revision_count} — set by the trigger,
 *       so not mapped here;</li>
 *   <li>{@code entry_userid} / {@code update_userid} — the trigger keeps what is given ({@code NVL}), and
 *       the package was given the signed-in user's id, so they are set here as it set them.</li>
 * </ul>
 */
@Entity
@Table(name = "SCALER")
public class ScalerEntity {

  @Id
  @TriggerAssigned
  @Column(name = "SCALER_LICENCE_NO", length = 4)
  private String scalerLicenceNo;

  @Column(name = "CLIENT_NUMBER", length = 8)
  private String clientNumber;

  @Column(name = "ORG_UNIT_NO")
  private Long orgUnitNo;

  @Column(name = "ISSUED_DATE")
  private LocalDate issuedDate;

  @Column(name = "EXPIRY_DATE")
  private LocalDate expiryDate;

  @Column(name = "OATH_TAKEN_IND", length = 1)
  private String oathTakenInd;

  @Column(name = "LICENCE_CANCELLED_DATE")
  private LocalDate licenceCancelledDate;

  @Column(name = "ENTRY_USERID", length = 30, updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID", length = 30)
  private String updateUserid;

  protected ScalerEntity() {
    // JPA
  }

  /** The row {@code insert_rec} inserted, for the given values and user. */
  @SuppressWarnings("java:S107") // one argument per column the package took
  public static ScalerEntity forInsert(
      String clientNumber,
      Long orgUnitNo,
      LocalDate issuedDate,
      LocalDate expiryDate,
      String oathTakenInd,
      LocalDate licenceCancelledDate,
      String userId) {
    ScalerEntity entity = new ScalerEntity();
    entity.clientNumber = clientNumber;
    entity.orgUnitNo = orgUnitNo;
    entity.issuedDate = issuedDate;
    entity.expiryDate = expiryDate;
    entity.oathTakenInd = oathTakenInd;
    entity.licenceCancelledDate = licenceCancelledDate;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  /** The licence number the trigger assigned, once the row is inserted. */
  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getClientNumber() {
    return clientNumber;
  }

  public Long getOrgUnitNo() {
    return orgUnitNo;
  }

  public LocalDate getIssuedDate() {
    return issuedDate;
  }

  public String getOathTakenInd() {
    return oathTakenInd;
  }

  public String getEntryUserid() {
    return entryUserid;
  }
}
