package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils.currentUserIdOrSystem;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerAssignedLicTypeEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerLicenceAttributeEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerTrainingEntity;
import java.time.LocalDate;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Repository;

/**
 * The scaler's writes through JPA, on its own four tables ({@code SCALER}, {@code SCALER_ASSIGNED_LIC_TYPE},
 * {@code SCALER_LICENCE_ATTRIBUTE}, {@code SCALER_TRAINING}): Create Scaler's inserts, Delete Scaler's
 * deletes, and the Summary, Appointments and Exams / Upgrades tabs' writes (see "Tab writes" below).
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
 * <h2>Tab writes</h2>
 * The Summary, Appointments and Exams / Upgrades tabs' writes — a faithful port of
 * {@code scs_scaler_pkg.update_rec}, {@code scs_scaler_assignd_lic_typ_pkg} ({@code search_recs} as an
 * existence check, {@code insert_rec}, {@code delete_rec}), and {@code scs_scaler_licence_attribt_pkg} /
 * {@code scs_scaler_training_pkg} {@code insert_rec} / {@code update_rec} / {@code delete_rec}. Each
 * {@code update_rec} is a plain {@code UPDATE … SET <every column it took but entry_userid> WHERE <key>}
 * then {@code RETURN select_rec(<key>)}: no revision-count check, no {@code SQL%ROWCOUNT} check, no
 * application error. So each is a JPQL bulk {@code UPDATE} of the same columns on the same key; the
 * tables' {@code BEFORE INSERT OR UPDATE} triggers still set {@code update_timestamp} and add one to
 * {@code revision_count}, and keep the {@code update_userid} given ({@code NVL}). The caller re-reads the
 * row as {@code select_rec} did ({@code *ReadRepository.findById}).
 *
 * <p>Runs in the caller's transaction: {@code JpaTransactionManager} binds the JDBC connection the
 * package reads use as well, so the reads that follow see these writes.
 */
@Repository
public class ScalerWriteRepository extends AbstractJpaWriteRepository {

  /** The query parameter every delete binds the scaler's licence number to. */
  private static final String LICENCE = "licence";
  private static final String CLASS_CODE = "classCode";
  private static final String TYPE_ID = "typeId";
  private static final String USER = "user";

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
    entityManager().persist(scaler);
    entityManager().flush();
    return scaler.getScalerLicenceNo();
  }

  /** {@code scs_scaler_assignd_lic_typ_pkg.insert_rec}: a licence type on the scaler's licence. */
  public void insertAssignedLicType(String scalerLicenceNo, String typeCode) {
    insert(ScalerAssignedLicTypeEntity.forInsert(scalerLicenceNo, typeCode, currentUserIdOrSystem()));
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
    return insert(appointment).getScalerLicenceAttributeId();
  }

  /** {@code scs_scaler_training_pkg.insert_rec}: the scaler's first exam / upgrade. */
  public void insertTraining(
      String scalerLicenceNo, String classCode, String typeId, LocalDate completionDate) {
    insert(ScalerTrainingEntity.forInsert(
        scalerLicenceNo, classCode, typeId, completionDate, currentUserIdOrSystem()));
  }

  /**
   * {@code scs_scaler_assignd_lic_typ_pkg.delete_rec}: one licence type off the scaler's licence. Nothing
   * to delete is not an error, as the package's {@code DELETE} was not.
   */
  public void deleteAssignedLicType(String scalerLicenceNo, String typeCode) {
    entityManager().createQuery("""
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
    entityManager().createQuery("""
            SELECT a.scalerLicenceAttributeId FROM ScalerLicenceAttributeEntity a
            WHERE a.scalerLicenceNo = :licence
            ORDER BY a.expiryDate DESC NULLS FIRST, a.scalerLicenceAttributeId""", Long.class)
        .setParameter(LICENCE, scalerLicenceNo)
        .setMaxResults(1)
        .getResultList().stream()
        .findFirst()
        .ifPresent(id -> entityManager().createQuery(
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
    entityManager().createQuery("""
            SELECT t.scalerTrainingClassCode, t.scalerTrainingTypeId FROM ScalerTrainingEntity t
            WHERE t.scalerLicenceNo = :licence
            ORDER BY t.scalerTrainingClassCode, t.scalerTrainingTypeId""", Object[].class)
        .setParameter(LICENCE, scalerLicenceNo)
        .setMaxResults(1)
        .getResultList().stream()
        .findFirst()
        .ifPresent(key -> {
          String classCode = (String) key[0];
          String typeId = (String) key[1];
          entityManager().createQuery("""
                  DELETE FROM ScalerTrainingEntity t
                  WHERE t.scalerLicenceNo = :licence
                    AND t.scalerTrainingClassCode = :classCode
                    AND t.scalerTrainingTypeId = :typeId""")
              .setParameter(LICENCE, scalerLicenceNo)
              .setParameter(CLASS_CODE, classCode)
              .setParameter(TYPE_ID, typeId)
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
      entityManager().createQuery("DELETE FROM ScalerEntity s WHERE s.scalerLicenceNo = :licence")
          .setParameter(LICENCE, scalerLicenceNo)
          .executeUpdate();
    } catch (ConstraintViolationException ex) {
      throw new DataIntegrityViolationException(
          "Scaler " + scalerLicenceNo + " is still referenced: " + ex.getConstraintName(), ex);
    }
  }

  // ---------------------------------------------------------------- Summary tab

  /**
   * {@code scs_scaler_pkg.update_rec}: the scaler's columns as given, {@code update_userid} the signed-in
   * user; {@code entry_userid} is a parameter the procedure never wrote, so it is not written here. The
   * licence number is the key ({@code SET scaler_licence_no = in_scaler_licence_no} rewrote it unchanged).
   * The licence cancelled date is the caller's ({@code ScalerRepository.updateScaler} passes the stored
   * one). Returns the rows updated: none when no scaler has the licence, which the package did not treat
   * as an error either.
   */
  public int updateScaler(ScalerUpdateCommand cmd, LocalDate licenceCancelledDate) {
    return updateScalerRow(cmd.scalerLicenceNo(), cmd.clientNumber(), cmd.orgUnitNo(), cmd.issuedDate(),
        cmd.expiryDate(), YesNo.toCode(cmd.oathTakenInd()), licenceCancelledDate);
  }

  /**
   * The cancel-date form's write, as legacy's {@code cancelScaler} and the JDBC code it replaces did it:
   * read the scaler's columns ({@code select_rec}), then {@code scs_scaler_pkg.update_rec} with those and
   * the new date. The columns are read as the JDBC mapper read them — the client number as stored, the
   * dates as dates — and written back, so the row ends as it did before. Returns the rows updated: none
   * when the scaler is absent ({@code select_rec} found nothing, so the package was never called).
   */
  public int updateLicenceCancelledDate(String scalerLicenceNo, LocalDate licenceCancelledDate) {
    return entityManager().createQuery("""
            SELECT s.clientNumber, s.orgUnitNo, s.issuedDate, s.expiryDate, s.oathTakenInd
            FROM ScalerEntity s WHERE s.scalerLicenceNo = :licence""", Object[].class)
        .setParameter(LICENCE, scalerLicenceNo)
        .setMaxResults(1)
        .getResultList().stream()
        .findFirst()
        .map(row -> updateScalerRow(scalerLicenceNo, (String) row[0], (Long) row[1], (LocalDate) row[2],
            (LocalDate) row[3], (String) row[4], licenceCancelledDate))
        .orElse(0);
  }

  /** {@code scs_scaler_pkg.update_rec}'s {@code UPDATE}: every column it wrote, on the licence. */
  @SuppressWarnings("java:S107") // one argument per column the package wrote
  private int updateScalerRow(String scalerLicenceNo, String clientNumber, Long orgUnitNo, LocalDate issuedDate,
      LocalDate expiryDate, String oathTakenInd, LocalDate licenceCancelledDate) {
    return execute(entityManager().createQuery("""
            UPDATE ScalerEntity s
            SET s.clientNumber = :client, s.orgUnitNo = :orgUnit, s.issuedDate = :issued,
                s.expiryDate = :expiry, s.oathTakenInd = :oath, s.licenceCancelledDate = :cancelled,
                s.updateUserid = :user
            WHERE s.scalerLicenceNo = :licence""")
        .setParameter("client", clientNumber)
        .setParameter("orgUnit", orgUnitNo)
        .setParameter("issued", issuedDate)
        .setParameter("expiry", expiryDate)
        .setParameter("oath", oathTakenInd)
        .setParameter("cancelled", licenceCancelledDate)
        .setParameter(USER, currentUserIdOrSystem())
        .setParameter(LICENCE, scalerLicenceNo));
  }

  /**
   * {@code scs_scaler_assignd_lic_typ_pkg.search_recs} with the licence and type given (no wildcards), as
   * an existence check: {@code LIKE} on a value without {@code %} / {@code _} is {@code =}.
   */
  public boolean assignedLicTypeExists(String scalerLicenceNo, String typeCode) {
    return !entityManager().createQuery("""
            SELECT 1 FROM ScalerAssignedLicTypeEntity t
            WHERE t.scalerLicenceNo LIKE :licence AND t.scalerLicenceTypeCode LIKE :type""", Integer.class)
        .setParameter(LICENCE, scalerLicenceNo)
        .setParameter("type", typeCode)
        .setMaxResults(1)
        .getResultList()
        .isEmpty();
  }

  // ---------------------------------------------------------------- Appointments tab

  /**
   * {@code scs_scaler_licence_attribt_pkg.update_rec}: every column it took but the id (its key, rewritten
   * unchanged) and {@code entry_userid} (never written). Returns the rows updated.
   */
  public int updateAppointment(
      String scalerLicenceNo, Long scalerLicenceAttributeId, ScalerAppointmentCommand command) {
    return execute(entityManager().createQuery("""
            UPDATE ScalerLicenceAttributeEntity a
            SET a.scalerLicenceNo = :licence, a.scalerAppointmentType = :type,
                a.scaleGradingSystemCode = :grading, a.orgUnitNo = :orgUnit,
                a.provinceWideInd = :provinceWide, a.issuedDate = :issued, a.expiryDate = :expiry,
                a.cancellationDate = :cancelled, a.cancellationReasonTxt = :reason,
                a.updateUserid = :user
            WHERE a.scalerLicenceAttributeId = :id""")
        .setParameter(LICENCE, scalerLicenceNo)
        .setParameter("type", command.scalerAppointmentType())
        .setParameter("grading", command.scaleGradingSystemCode())
        .setParameter("orgUnit", command.orgUnitNo())
        .setParameter("provinceWide", YesNo.toCode(command.provinceWideInd()))
        .setParameter("issued", command.issuedDate())
        .setParameter("expiry", command.expiryDate())
        .setParameter("cancelled", command.cancellationDate())
        .setParameter("reason", command.cancellationReasonTxt())
        .setParameter(USER, currentUserIdOrSystem())
        .setParameter("id", scalerLicenceAttributeId));
  }

  /** {@code scs_scaler_licence_attribt_pkg.delete_rec}: the appointment by id; none is not an error. */
  public void deleteAppointment(Long scalerLicenceAttributeId) {
    execute(entityManager().createQuery(
            "DELETE FROM ScalerLicenceAttributeEntity a WHERE a.scalerLicenceAttributeId = :id")
        .setParameter("id", scalerLicenceAttributeId));
  }

  // ---------------------------------------------------------------- Exams / Upgrades tab

  /**
   * {@code scs_scaler_training_pkg.update_rec}: the completion date and {@code update_userid}, on the key
   * (which it rewrote unchanged). Returns the rows updated.
   */
  public int updateTraining(
      String scalerLicenceNo, String classCode, String typeId, LocalDate completionDate) {
    return execute(entityManager().createQuery("""
            UPDATE ScalerTrainingEntity t SET t.completionDate = :completion, t.updateUserid = :user
            WHERE t.scalerLicenceNo = :licence
              AND t.scalerTrainingClassCode = :classCode
              AND t.scalerTrainingTypeId = :typeId""")
        .setParameter("completion", completionDate)
        .setParameter(USER, currentUserIdOrSystem())
        .setParameter(LICENCE, scalerLicenceNo)
        .setParameter(CLASS_CODE, classCode)
        .setParameter(TYPE_ID, typeId));
  }

  /** {@code scs_scaler_training_pkg.delete_rec}: the exam by its key; none is not an error. */
  public void deleteTraining(String scalerLicenceNo, String classCode, String typeId) {
    execute(entityManager().createQuery("""
            DELETE FROM ScalerTrainingEntity t
            WHERE t.scalerLicenceNo = :licence
              AND t.scalerTrainingClassCode = :classCode
              AND t.scalerTrainingTypeId = :typeId""")
        .setParameter(LICENCE, scalerLicenceNo)
        .setParameter(CLASS_CODE, classCode)
        .setParameter(TYPE_ID, typeId));
  }
}
