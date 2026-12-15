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
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Repository;

/**
 * The scaler's writes through JPA: Create Scaler's inserts and Delete Scaler's deletes.
 *
 * <h2>Inserts</h2>
 * Create Scaler's inserts — a faithful port of the four package calls it replaces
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
 * <h2>Deletes</h2>
 * Delete Scaler's four deletes — a faithful port of the {@code delete_rec} calls it replaces, on the
 * same four tables. Each {@code delete_rec} is a plain {@code DELETE … WHERE <key>} with no logic of its
 * own, and the tables have no delete trigger (only {@code BEFORE INSERT OR UPDATE}), so each is a JPQL
 * {@code DELETE} on the same key, executed at once, in the order the package calls ran. A foreign key
 * still refusing the scaler's delete ({@code ORA-02292}) surfaces as Spring's
 * {@code DataIntegrityViolationException}, translated for this {@code @Repository} as for the package
 * calls.
 *
 * <p>Runs in the caller's transaction: {@code JpaTransactionManager} binds the JDBC connection the
 * package reads use as well, so the reads that follow see these writes.
 */
@Repository
public class ScalerWriteRepository {

  /** The query parameter every delete binds the scaler's licence number to. */
  private static final String LICENCE = "licence";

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

  /**
   * {@code scs_scaler_assignd_lic_typ_pkg.delete_rec}: one licence type off the scaler's licence. Nothing
   * to delete is not an error, as the package's {@code DELETE} was not.
   */
  public void deleteAssignedLicType(String scalerLicenceNo, String typeCode) {
    entityManager.createQuery("""
            DELETE FROM ScalerAssignedLicTypeEntity t
            WHERE t.scalerLicenceNo = :licence AND t.scalerLicenceTypeCode = :type""")
        .setParameter(LICENCE, scalerLicenceNo)
        .setParameter("type", typeCode)
        .executeUpdate();
  }

  /**
   * {@code scs_scaler_licence_attribt_pkg.delete_rec} on the scaler's first appointment, as legacy's
   * {@code ScalerDelegate.deleteScaler} chose it: the first of {@code search_recs}, which orders by expiry
   * date, latest first, with no expiry first (Oracle's {@code DESC} puts nulls first); the id breaks a
   * tie. Any further appointment is left, and refuses the scaler's delete at its foreign key.
   */
  public void deleteFirstAppointment(String scalerLicenceNo) {
    entityManager.createQuery("""
            SELECT a.scalerLicenceAttributeId FROM ScalerLicenceAttributeEntity a
            WHERE a.scalerLicenceNo = :licence
            ORDER BY a.expiryDate DESC NULLS FIRST, a.scalerLicenceAttributeId""", Long.class)
        .setParameter(LICENCE, scalerLicenceNo)
        .setMaxResults(1)
        .getResultStream()
        .findFirst()
        .ifPresent(id -> entityManager.createQuery(
                "DELETE FROM ScalerLicenceAttributeEntity a WHERE a.scalerLicenceAttributeId = :id")
            .setParameter("id", id)
            .executeUpdate());
  }

  /**
   * {@code scs_scaler_training_pkg.delete_rec} on the scaler's first exam / upgrade. Its {@code search_recs}
   * has no {@code ORDER BY}, so legacy's "first" was whichever row Oracle returned; this takes the first
   * by key, so it is at least the same row every time. Any further exam is left, and refuses the scaler's
   * delete at its foreign key.
   */
  public void deleteFirstTraining(String scalerLicenceNo) {
    entityManager.createQuery("""
            SELECT t.scalerTrainingClassCode, t.scalerTrainingTypeId FROM ScalerTrainingEntity t
            WHERE t.scalerLicenceNo = :licence
            ORDER BY t.scalerTrainingClassCode, t.scalerTrainingTypeId""", Object[].class)
        .setParameter(LICENCE, scalerLicenceNo)
        .setMaxResults(1)
        .getResultStream()
        .findFirst()
        .ifPresent(key -> {
          String classCode = (String) key[0];
          String typeId = (String) key[1];
          entityManager.createQuery("""
                  DELETE FROM ScalerTrainingEntity t
                  WHERE t.scalerLicenceNo = :licence
                    AND t.scalerTrainingClassCode = :classCode
                    AND t.scalerTrainingTypeId = :typeId""")
              .setParameter(LICENCE, scalerLicenceNo)
              .setParameter("classCode", classCode)
              .setParameter("typeId", typeId)
              .executeUpdate();
        });
  }

  /**
   * {@code scs_scaler_pkg.delete_rec}: the scaler row. A record still referring to it refuses it, as a
   * {@link DataIntegrityViolationException} — converted here rather than left to Spring's
   * {@code @Repository} translation, which does not reach every way this bean is built (a test slice
   * importing it gets Hibernate's exception), so the caller's 409 cannot quietly become a 500.
   */
  public void deleteScaler(String scalerLicenceNo) {
    try {
      entityManager.createQuery("DELETE FROM ScalerEntity s WHERE s.scalerLicenceNo = :licence")
          .setParameter(LICENCE, scalerLicenceNo)
          .executeUpdate();
    } catch (ConstraintViolationException ex) {
      throw new DataIntegrityViolationException(
          "Scaler " + scalerLicenceNo + " is still referenced: " + ex.getConstraintName(), ex);
    }
  }
}
