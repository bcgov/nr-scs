package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * The scaler's JPA writes against H2: Delete Scaler's deletes (see the tests under "Delete Scaler") and
 * Create Scaler's inserts.
 *
 * <p>Create Scaler's inserts: H2 has no SCS triggers, so the tables stand in for them with
 * column defaults: the licence number and appointment id, the timestamps and the revision count are
 * filled by the database, as the triggers fill them on Oracle. What this proves is the Java side of the
 * port: the inserts write exactly the columns the packages wrote, leave the rest to the database, and
 * read the database-assigned keys back. The trigger logic itself (licence numbering) is unchanged and
 * stays in Oracle.
 *
 * <p>The tab writes (Summary, Appointments, Exams / Upgrades): the updates write exactly the columns
 * {@code update_rec} wrote, and never {@code entry_userid}, {@code update_timestamp} or
 * {@code revision_count} (on Oracle the trigger sets the last two; here they keep their seeded values,
 * which shows Java left them alone).
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import({
    ScalerWriteRepository.class,
    ScalerAppointmentReadRepository.class,
    ScalerExamReadRepository.class,
    ScalerAppointmentRepository.class,
    ScalerExamRepository.class})
class ScalerWriteJpaTest {

  private static final LocalDate ISSUED = LocalDate.of(2026, 12, 1);

  @Autowired private TestEntityManager em;
  @Autowired private ScalerWriteRepository repository;
  @Autowired private ScalerAppointmentRepository appointments;
  @Autowired private ScalerExamRepository exams;

  @BeforeEach
  void tables() {
    for (String table : List.of(
        "SCALER", "SCALER_ASSIGNED_LIC_TYPE", "SCALER_LICENCE_ATTRIBUTE", "SCALER_TRAINING")) {
      sql("DROP TABLE IF EXISTS " + table + " CASCADE");
    }
    sql("DROP SEQUENCE IF EXISTS SCALER_LICENCE_ATTRIBUTE_SEQ");
    sql("CREATE SEQUENCE SCALER_LICENCE_ATTRIBUTE_SEQ START WITH 500");
    String audit = ", ENTRY_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
        + " ENTRY_USERID VARCHAR(30) NOT NULL,"
        + " UPDATE_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
        + " UPDATE_USERID VARCHAR(30) NOT NULL, REVISION_COUNT NUMERIC(15) DEFAULT 0 NOT NULL";
    // '123A' stands in for the trigger's next licence number.
    sql("CREATE TABLE SCALER (SCALER_LICENCE_NO VARCHAR(4) DEFAULT '123A' PRIMARY KEY,"
        + " CLIENT_NUMBER VARCHAR(8) NOT NULL UNIQUE, ORG_UNIT_NO NUMERIC(10) NOT NULL,"
        + " ISSUED_DATE DATE NOT NULL, EXPIRY_DATE DATE, OATH_TAKEN_IND VARCHAR(1) NOT NULL,"
        + " LICENCE_CANCELLED_DATE DATE" + audit + ")");
    sql("CREATE TABLE SCALER_ASSIGNED_LIC_TYPE (SCALER_LICENCE_NO VARCHAR(4) NOT NULL,"
        + " SCALER_LICENCE_TYPE_CODE VARCHAR(4) NOT NULL" + audit
        + ", PRIMARY KEY (SCALER_LICENCE_NO, SCALER_LICENCE_TYPE_CODE))");
    sql("CREATE TABLE SCALER_LICENCE_ATTRIBUTE (SCALER_LICENCE_ATTRIBUTE_ID NUMERIC(15)"
        + " DEFAULT NEXT VALUE FOR SCALER_LICENCE_ATTRIBUTE_SEQ PRIMARY KEY,"
        + " SCALER_LICENCE_NO VARCHAR(4) NOT NULL, SCALER_APPOINTMENT_TYPE VARCHAR(4) NOT NULL,"
        + " SCALE_GRADING_SYSTEM_CODE VARCHAR(4) NOT NULL, ORG_UNIT_NO NUMERIC(10),"
        + " PROVINCE_WIDE_IND VARCHAR(1) NOT NULL, ISSUED_DATE DATE NOT NULL, EXPIRY_DATE DATE,"
        + " CANCELLATION_DATE DATE, CANCELLATION_REASON_TXT VARCHAR(200)" + audit + ")");
    sql("CREATE TABLE SCALER_TRAINING (SCALER_LICENCE_NO VARCHAR(4) NOT NULL,"
        + " SCALER_TRAINING_CLASS_CODE VARCHAR(4) NOT NULL, SCALER_TRAINING_TYPE_ID VARCHAR(4) NOT NULL,"
        + " COMPLETION_DATE DATE" + audit
        + ", PRIMARY KEY (SCALER_LICENCE_NO, SCALER_TRAINING_CLASS_CODE, SCALER_TRAINING_TYPE_ID))");

    var auth = new UsernamePasswordAuthenticationToken("guid", null, List.of());
    auth.setDetails("JSMITH");
    SecurityContextHolder.getContext().setAuthentication(auth);
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  @Test
  void insertScaler_writesThePackagesColumns_andReturnsTheDatabaseAssignedLicence() {
    String licence = repository.insertScaler(command("00012345"));

    assertThat(licence).isEqualTo("123A");
    Map<String, Object> row = row("SELECT * FROM SCALER WHERE SCALER_LICENCE_NO = '123A'");
    assertThat(row)
        .containsEntry("CLIENT_NUMBER", "00012345")
        .containsEntry("OATH_TAKEN_IND", "Y")
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", java.math.BigDecimal.ZERO);
    assertThat(row.get("ENTRY_TIMESTAMP")).isNotNull();
    assertThat(row.get("EXPIRY_DATE")).isNull();
  }

  @Test
  void insertScaler_aSecondScalerForTheSameClient_isRefusedByTheDatabase() {
    repository.insertScaler(command("00012345"));
    sql("ALTER TABLE SCALER ALTER COLUMN SCALER_LICENCE_NO SET DEFAULT '124A'");
    var second = command("00012345");

    assertThrows(PersistenceException.class, () -> repository.insertScaler(second));
  }

  @Test
  void insertAssignedLicType_andTraining_writeTheirKeysAndUser() {
    repository.insertAssignedLicType("123A", "SCS");
    repository.insertTraining("123A", "EXAM", "2", ISSUED);

    assertThat(row("SELECT * FROM SCALER_ASSIGNED_LIC_TYPE"))
        .containsEntry("SCALER_LICENCE_NO", "123A")
        .containsEntry("SCALER_LICENCE_TYPE_CODE", "SCS")
        .containsEntry("ENTRY_USERID", "JSMITH");
    assertThat(row("SELECT * FROM SCALER_TRAINING"))
        .containsEntry("SCALER_TRAINING_CLASS_CODE", "EXAM")
        .containsEntry("SCALER_TRAINING_TYPE_ID", "2")
        .containsEntry("UPDATE_USERID", "JSMITH");
  }

  @Test
  void insertAppointment_returnsTheSequenceId_withNoCancellation() {
    Long id = repository.insertAppointment("123A", new ScalerAppointmentCommand(
        "FORS", "BC", 1826L, YesNo.N, ISSUED, ISSUED.plusYears(1), null, null));

    assertThat(id).isEqualTo(500L);
    Map<String, Object> row = row("SELECT * FROM SCALER_LICENCE_ATTRIBUTE");
    assertThat(row)
        .containsEntry("SCALER_APPOINTMENT_TYPE", "FORS")
        .containsEntry("PROVINCE_WIDE_IND", "N")
        .containsEntry("ENTRY_USERID", "JSMITH");
    assertThat(row.get("CANCELLATION_DATE")).isNull();
    assertThat(row.get("CANCELLATION_REASON_TXT")).isNull();
  }

  private static ScalerCreateCommand command(String clientNumber) {
    return new ScalerCreateCommand(
        clientNumber, 1826L, ISSUED, null, YesNo.Y, null, List.of(), null, null);
  }

  // ---------------------------------------------------------------- Delete Scaler

  private long count(String select) {
    em.clear();
    return ((Number) em.getEntityManager().createNativeQuery(select).getSingleResult()).longValue();
  }

  /** A scaler with both licence types, two appointments and two exams, inserted as rows. */
  private void scalerWithChildren() {
    String user = ", 'JSMITH', 'JSMITH'";
    sql("INSERT INTO SCALER (SCALER_LICENCE_NO, CLIENT_NUMBER, ORG_UNIT_NO, ISSUED_DATE, OATH_TAKEN_IND,"
        + " ENTRY_USERID, UPDATE_USERID) VALUES ('123A', '00012345', 1826, DATE '2026-01-01', 'Y'" + user + ")");
    sql("INSERT INTO SCALER_ASSIGNED_LIC_TYPE (SCALER_LICENCE_NO, SCALER_LICENCE_TYPE_CODE, ENTRY_USERID,"
        + " UPDATE_USERID) VALUES ('123A', 'SCS'" + user + "), ('123A', 'WA'" + user + ")");
    sql("INSERT INTO SCALER_LICENCE_ATTRIBUTE (SCALER_LICENCE_ATTRIBUTE_ID, SCALER_LICENCE_NO,"
        + " SCALER_APPOINTMENT_TYPE, SCALE_GRADING_SYSTEM_CODE, PROVINCE_WIDE_IND, ISSUED_DATE, EXPIRY_DATE,"
        + " ENTRY_USERID, UPDATE_USERID) VALUES"
        + " (1, '123A', 'FORS', 'BC', 'N', DATE '2020-01-01', DATE '2021-01-01'" + user + "),"
        + " (2, '123A', 'FORS', 'BC', 'N', DATE '2024-01-01', NULL" + user + "),"
        + " (3, '123A', 'FORS', 'BC', 'N', DATE '2025-01-01', DATE '2030-01-01'" + user + ")");
    sql("INSERT INTO SCALER_TRAINING (SCALER_LICENCE_NO, SCALER_TRAINING_CLASS_CODE, SCALER_TRAINING_TYPE_ID,"
        + " ENTRY_USERID, UPDATE_USERID) VALUES ('123A', 'UPGR', '2'" + user + "), ('123A', 'EXAM', '7'"
        + user + ")");
  }

  @Test
  void deleteAssignedLicType_removesThatTypeOnly() {
    scalerWithChildren();

    repository.deleteAssignedLicType("123A", "SCS");

    assertThat(count("SELECT COUNT(*) FROM SCALER_ASSIGNED_LIC_TYPE WHERE SCALER_LICENCE_TYPE_CODE = 'SCS'"))
        .isZero();
    assertThat(count("SELECT COUNT(*) FROM SCALER_ASSIGNED_LIC_TYPE WHERE SCALER_LICENCE_TYPE_CODE = 'WA'"))
        .isEqualTo(1);
  }

  /** search_recs' order: expiry date, latest first, with no expiry first (Oracle's DESC puts nulls first). */
  @Test
  void deleteFirstAppointment_removesTheOneWithNoExpiry_thenTheLatest_one_atATime() {
    scalerWithChildren();

    repository.deleteFirstAppointment("123A");
    assertThat(count("SELECT COUNT(*) FROM SCALER_LICENCE_ATTRIBUTE WHERE SCALER_LICENCE_ATTRIBUTE_ID = 2"))
        .isZero();
    assertThat(count("SELECT COUNT(*) FROM SCALER_LICENCE_ATTRIBUTE")).isEqualTo(2);

    repository.deleteFirstAppointment("123A");
    assertThat(count("SELECT COUNT(*) FROM SCALER_LICENCE_ATTRIBUTE WHERE SCALER_LICENCE_ATTRIBUTE_ID = 3"))
        .isZero();
    assertThat(count("SELECT COUNT(*) FROM SCALER_LICENCE_ATTRIBUTE")).isEqualTo(1);
  }

  @Test
  void deleteFirstTraining_removesTheFirstByKey_only() {
    scalerWithChildren();

    repository.deleteFirstTraining("123A");

    assertThat(count("SELECT COUNT(*) FROM SCALER_TRAINING WHERE SCALER_TRAINING_CLASS_CODE = 'EXAM'"))
        .isZero();
    assertThat(count("SELECT COUNT(*) FROM SCALER_TRAINING")).isEqualTo(1);
  }

  @Test
  void deletes_ofAScalerWithNothing_doNothing() {
    repository.deleteAssignedLicType("999Z", "SCS");
    repository.deleteFirstAppointment("999Z");
    repository.deleteFirstTraining("999Z");
    repository.deleteScaler("999Z");

    assertThat(count("SELECT COUNT(*) FROM SCALER")).isZero();
  }

  @Test
  void deleteScaler_removesTheScalerRow_onceItsChildrenAreGone() {
    scalerWithChildren();
    sql("DELETE FROM SCALER_ASSIGNED_LIC_TYPE");
    sql("DELETE FROM SCALER_LICENCE_ATTRIBUTE");
    sql("DELETE FROM SCALER_TRAINING");

    repository.deleteScaler("123A");

    assertThat(count("SELECT COUNT(*) FROM SCALER")).isZero();
  }

  /** The foreign keys stay the backstop, surfaced as Spring's DataIntegrityViolationException. */
  @Test
  void deleteScaler_refusedByAForeignKey_isADataIntegrityViolation() {
    sql("ALTER TABLE SCALER_TRAINING ADD CONSTRAINT SRTR_SCLR_FK FOREIGN KEY (SCALER_LICENCE_NO)"
        + " REFERENCES SCALER (SCALER_LICENCE_NO)");
    scalerWithChildren();

    assertThrows(DataIntegrityViolationException.class, () -> repository.deleteScaler("123A"));
  }

  // ---------------------------------------------------------------- Tab writes

  /** A scaler with one appointment (id 7) and one exam, every audit column seeded by another user. */
  private void scalerForTabs() {
    String audit = ", 'CREATOR', 'CREATOR', TIMESTAMP '2020-01-01 00:00:00', 4";
    String cols = ", ENTRY_USERID, UPDATE_USERID, UPDATE_TIMESTAMP, REVISION_COUNT";
    sql("INSERT INTO SCALER (SCALER_LICENCE_NO, CLIENT_NUMBER, ORG_UNIT_NO, ISSUED_DATE, OATH_TAKEN_IND,"
        + " LICENCE_CANCELLED_DATE" + cols + ") VALUES ('123A', '12345', 1826, DATE '2026-01-01', 'N',"
        + " DATE '2026-06-01'" + audit + ")");
    sql("INSERT INTO SCALER_LICENCE_ATTRIBUTE (SCALER_LICENCE_ATTRIBUTE_ID, SCALER_LICENCE_NO,"
        + " SCALER_APPOINTMENT_TYPE, SCALE_GRADING_SYSTEM_CODE, ORG_UNIT_NO, PROVINCE_WIDE_IND, ISSUED_DATE,"
        + " EXPIRY_DATE" + cols + ") VALUES (7, '123A', 'FORS', 'BC', 1826, 'N', DATE '2026-01-01',"
        + " DATE '2027-01-01'" + audit + ")");
    sql("INSERT INTO SCALER_TRAINING (SCALER_LICENCE_NO, SCALER_TRAINING_CLASS_CODE, SCALER_TRAINING_TYPE_ID,"
        + " COMPLETION_DATE" + cols + ") VALUES ('123A', 'EXAM', '2', DATE '2026-01-01'" + audit + ")");
  }

  private static void assertLeftToTheTrigger(Map<String, Object> row) {
    assertThat(row)
        .containsEntry("ENTRY_USERID", "CREATOR")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", java.math.BigDecimal.valueOf(4));
    assertThat(row.get("UPDATE_TIMESTAMP").toString()).startsWith("2020-01-01");
  }

  @Test
  void updateScaler_writesTheCommandsColumns_andTheGivenCancelledDate_notTheTriggers() {
    scalerForTabs();
    var cmd = new ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand(
        "123A", "12345", 1900L, ISSUED, ISSUED.plusYears(2), YesNo.Y, true, LocalDate.of(2030, 1, 1),
        List.of(), null, null);

    int updated = repository.updateScaler(cmd, LocalDate.of(2026, 6, 1));

    assertThat(updated).isEqualTo(1);
    Map<String, Object> row = row("SELECT * FROM SCALER");
    assertThat(row)
        .containsEntry("CLIENT_NUMBER", "12345")
        .containsEntry("ORG_UNIT_NO", java.math.BigDecimal.valueOf(1900))
        .containsEntry("OATH_TAKEN_IND", "Y")
        .containsEntry("ISSUED_DATE", java.sql.Date.valueOf(ISSUED))
        .containsEntry("EXPIRY_DATE", java.sql.Date.valueOf(ISSUED.plusYears(2)))
        .containsEntry("LICENCE_CANCELLED_DATE", java.sql.Date.valueOf(LocalDate.of(2026, 6, 1)));
    assertLeftToTheTrigger(row);
  }

  @Test
  void updateScaler_ofNoScaler_updatesNothing_withoutError() {
    var cmd = new ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand(
        "999Z", "1", 1L, ISSUED, null, YesNo.N, false, null, List.of(), null, null);

    assertThat(repository.updateScaler(cmd, null)).isZero();
  }

  @Test
  void updateLicenceCancelledDate_rewritesTheRowAsRead_withTheNewDate() {
    scalerForTabs();

    assertThat(repository.updateLicenceCancelledDate("123A", null)).isEqualTo(1);

    Map<String, Object> row = row("SELECT * FROM SCALER");
    assertThat(row.get("LICENCE_CANCELLED_DATE")).isNull();
    assertThat(row)
        .containsEntry("CLIENT_NUMBER", "12345")
        .containsEntry("OATH_TAKEN_IND", "N")
        .containsEntry("ISSUED_DATE", java.sql.Date.valueOf(LocalDate.of(2026, 1, 1)));
    assertLeftToTheTrigger(row);
    assertThat(repository.updateLicenceCancelledDate("999Z", ISSUED)).isZero();
  }

  @Test
  void assignedLicTypeExists_findsTheLicencesTypeOnly() {
    scalerWithChildren();

    assertThat(repository.assignedLicTypeExists("123A", "SCS")).isTrue();
    assertThat(repository.assignedLicTypeExists("123A", "XX")).isFalse();
    assertThat(repository.assignedLicTypeExists("124A", "SCS")).isFalse();
  }

  @Test
  void appointmentInsert_returnsTheRowWithTheSequenceId() {
    var record = appointments.insert("123A", new ScalerAppointmentCommand(
        "FORS", "BC", 1826L, YesNo.N, ISSUED, ISSUED.plusYears(1), ISSUED, "ignored on insert"));

    assertThat(record.scalerLicenceAttributeId()).isEqualTo(500L);
    assertThat(record.scalerLicenceNo()).isEqualTo("123A");
    assertThat(record.entryUserid()).isEqualTo("JSMITH");
    assertThat(record.revisionCount()).isZero();
    // insert_rec was passed null for both: the tab's insert never wrote a cancellation.
    assertThat(record.cancellationDate()).isNull();
    assertThat(record.cancellationReasonTxt()).isNull();
  }

  @Test
  void appointmentUpdate_writesEveryColumnUpdateRecWrote_andReturnsTheRow() {
    scalerForTabs();
    LocalDate cancelled = LocalDate.of(2026, 3, 1);

    var record = appointments.update("123A", 7L, new ScalerAppointmentCommand(
        "CHKS", "MTR", null, YesNo.Y, ISSUED, null, cancelled, "Moved"));

    assertThat(record.scalerAppointmentType()).isEqualTo("CHKS");
    Map<String, Object> row = row("SELECT * FROM SCALER_LICENCE_ATTRIBUTE");
    assertThat(row)
        .containsEntry("SCALER_LICENCE_NO", "123A")
        .containsEntry("SCALER_APPOINTMENT_TYPE", "CHKS")
        .containsEntry("SCALE_GRADING_SYSTEM_CODE", "MTR")
        .containsEntry("PROVINCE_WIDE_IND", "Y")
        .containsEntry("ISSUED_DATE", java.sql.Date.valueOf(ISSUED))
        .containsEntry("CANCELLATION_DATE", java.sql.Date.valueOf(cancelled))
        .containsEntry("CANCELLATION_REASON_TXT", "Moved");
    assertThat(row.get("ORG_UNIT_NO")).isNull();
    assertThat(row.get("EXPIRY_DATE")).isNull();
    assertLeftToTheTrigger(row);
  }

  /** update_rec re-selected the row; none (the id gone) failed the JDBC caller with a SQLException. */
  @Test
  void appointmentUpdate_ofNoRow_failsAsTheEmptyReselectDid() {
    var command = new ScalerAppointmentCommand("FORS", "BC", 1L, YesNo.N, ISSUED, null, null, null);

    assertThrows(org.springframework.jdbc.UncategorizedSQLException.class,
        () -> appointments.update("123A", 99L, command));
  }

  @Test
  void appointmentDelete_removesThatIdOnly_andNoneIsNotAnError() {
    scalerWithChildren();

    appointments.delete(2L);
    appointments.delete(99L);

    assertThat(count("SELECT COUNT(*) FROM SCALER_LICENCE_ATTRIBUTE WHERE SCALER_LICENCE_ATTRIBUTE_ID = 2"))
        .isZero();
    assertThat(count("SELECT COUNT(*) FROM SCALER_LICENCE_ATTRIBUTE")).isEqualTo(2);
  }

  @Test
  void examInsert_returnsTheRow_andADuplicateIsADuplicateKey() {
    var record = exams.insert("123A", "EXAM", "2", ISSUED);

    assertThat(record.scalerTrainingTypeId()).isEqualTo("2");
    assertThat(record.completionDate()).isEqualTo(ISSUED);
    assertThat(record.updateUserid()).isEqualTo("JSMITH");
    // SRTR_PK: ORA-00001 reached the API as DuplicateKeyException (a 400); so does this.
    assertThrows(DuplicateKeyException.class, () -> exams.insert("123A", "EXAM", "2", null));
  }

  @Test
  void examUpdate_writesTheCompletionDateAndUser_only() {
    scalerForTabs();

    var record = exams.update("123A", "EXAM", "2", null);

    assertThat(record.completionDate()).isNull();
    Map<String, Object> row = row("SELECT * FROM SCALER_TRAINING");
    assertThat(row.get("COMPLETION_DATE")).isNull();
    assertLeftToTheTrigger(row);
    assertThrows(org.springframework.jdbc.UncategorizedSQLException.class,
        () -> exams.update("123A", "EXAM", "9", ISSUED));
  }

  @Test
  void examDelete_removesThatKeyOnly() {
    scalerWithChildren();

    exams.delete("123A", "UPGR", "2");
    exams.delete("123A", "UPGR", "99");

    assertThat(count("SELECT COUNT(*) FROM SCALER_TRAINING")).isEqualTo(1);
    assertThat(count("SELECT COUNT(*) FROM SCALER_TRAINING WHERE SCALER_TRAINING_CLASS_CODE = 'EXAM'"))
        .isEqualTo(1);
  }

  /** A foreign key refusing a tab write surfaces as DataIntegrityViolationException, as ORA-02291 did. */
  @Test
  void appointmentInsert_forNoScaler_isADataIntegrityViolation() {
    sql("ALTER TABLE SCALER_LICENCE_ATTRIBUTE ADD CONSTRAINT SLAT_SCLR_FK FOREIGN KEY (SCALER_LICENCE_NO)"
        + " REFERENCES SCALER (SCALER_LICENCE_NO)");
    var command = new ScalerAppointmentCommand("FORS", "BC", 1L, YesNo.N, ISSUED, null, null, null);

    var thrown = assertThrows(DataIntegrityViolationException.class,
        () -> appointments.insert("999Z", command));
    assertThat(thrown).isNotInstanceOf(DuplicateKeyException.class);
  }

  private void sql(String statement) {
    EntityManager entityManager = em.getEntityManager();
    entityManager.createNativeQuery(statement).executeUpdate();
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> row(String select) {
    em.clear();
    var query = em.getEntityManager().createNativeQuery(select, jakarta.persistence.Tuple.class);
    var tuple = (jakarta.persistence.Tuple) query.getSingleResult();
    var map = new java.util.HashMap<String, Object>();
    tuple.getElements().forEach(e -> map.put(e.getAlias().toUpperCase(), asString(tuple.get(e))));
    return map;
  }

  /** H2 hands a one-character column back as a Character; compare it as the String Oracle gives. */
  private static Object asString(Object value) {
    return value instanceof Character c ? String.valueOf(c) : value;
  }
}
