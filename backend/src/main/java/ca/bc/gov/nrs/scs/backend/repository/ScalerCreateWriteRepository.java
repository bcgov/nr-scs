package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils.currentUserIdOrSystem;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerAssignedLicTypeEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerLicenceAttributeEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerTrainingEntity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.LocalDate;
import org.springframework.stereotype.Repository;

/**
 * Create Scaler's inserts, through JPA — a faithful port of the four package calls it replaces
 * ({@code scs_scaler_pkg}, {@code scs_scaler_assignd_lic_typ_pkg}, {@code scs_scaler_licence_attribt_pkg}
 * and {@code scs_scaler_training_pkg} {@code .insert_rec}).
 *
 * <p><b>What the packages did, and so what this does.</b> Each {@code insert_rec} is a plain
 * {@code INSERT … VALUES (…)} of its parameters, then a re-select by key; it holds no logic of its own.
 * The logic lives in each table's {@code BEFORE INSERT OR UPDATE} row trigger — licence numbering
 * ({@code SCS_SCLR_BR_IU_TRG}), the appointment id sequence ({@code SCS_SLAT_BR_IU_TRG}), and the audit
 * timestamps and revision count (all four) — and a trigger fires on any insert, this one included. So
 * this inserts the same columns with the same values (the signed-in user as entry/update user, as the
 * package calls were given it), leaves the trigger-set columns to the triggers, and reads the generated
 * keys back ({@code TriggerAssigned}).
 *
 * <p>Each insert is flushed at once, so it runs (and its trigger with it) in the order the package
 * calls ran, and a child row's insert sees its parent; a failure (e.g. {@code SCLR_UK}, a scaler for the
 * client already) surfaces where the package call's did. Uses {@code persist}, never {@code merge}: an
 * insert is all the packages did, with no read first.
 *
 * <p>Runs in the caller's transaction: {@code JpaTransactionManager} binds the JDBC connection the
 * package reads use as well, so the reads that follow see these rows.
 */
@Repository
public class ScalerCreateWriteRepository {

  @PersistenceContext
  private EntityManager entityManager;

  /** {@code scs_scaler_pkg.insert_rec}: the new scaler; returns the licence number its trigger assigned. */
  public String insertScaler(ScalerCreateCommand cmd) {
    String userId = currentUserIdOrSystem();
    ScalerEntity scaler = ScalerEntity.forInsert(
        cmd.clientNumber(),
        cmd.orgUnitNo(),
        cmd.issuedDate(),
        cmd.expiryDate(),
        YesNo.toCode(cmd.oathTakenInd()),
        cmd.licenceCancelledDate(),
        userId);
    entityManager.persist(scaler);
    entityManager.flush();
    return scaler.getScalerLicenceNo();
  }

  /** {@code scs_scaler_assignd_lic_typ_pkg.insert_rec}: a licence type on the scaler's licence. */
  public void insertAssignedLicType(String scalerLicenceNo, String typeCode) {
    entityManager.persist(
        ScalerAssignedLicTypeEntity.forInsert(scalerLicenceNo, typeCode, currentUserIdOrSystem()));
    entityManager.flush();
  }

  /**
   * {@code scs_scaler_licence_attribt_pkg.insert_rec}: the scaler's first appointment, with no
   * cancellation; returns the id its trigger assigned.
   */
  public Long insertAppointment(String scalerLicenceNo, ScalerAppointmentCommand command) {
    ScalerLicenceAttributeEntity appointment = ScalerLicenceAttributeEntity.forInsert(
        scalerLicenceNo,
        command.scalerAppointmentType(),
        command.scaleGradingSystemCode(),
        command.orgUnitNo(),
        YesNo.toCode(command.provinceWideInd()),
        command.issuedDate(),
        command.expiryDate(),
        currentUserIdOrSystem());
    entityManager.persist(appointment);
    entityManager.flush();
    return appointment.getScalerLicenceAttributeId();
  }

  /** {@code scs_scaler_training_pkg.insert_rec}: the scaler's first exam / upgrade. */
  public void insertTraining(
      String scalerLicenceNo, String classCode, String typeId, LocalDate completionDate) {
    entityManager.persist(ScalerTrainingEntity.forInsert(
        scalerLicenceNo, classCode, typeId, completionDate, currentUserIdOrSystem()));
    entityManager.flush();
  }
}
