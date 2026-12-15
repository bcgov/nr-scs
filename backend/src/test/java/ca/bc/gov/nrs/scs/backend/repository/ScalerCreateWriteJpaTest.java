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
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Create Scaler's JPA inserts against H2. H2 has no SCS triggers, so the tables stand in for them with
 * column defaults: the licence number and appointment id, the timestamps and the revision count are
 * filled by the database, as the triggers fill them on Oracle. What this proves is the Java side of the
 * port: the inserts write exactly the columns the packages wrote, leave the rest to the database, and
 * read the database-assigned keys back. The trigger logic itself (licence numbering) is unchanged and
 * stays in Oracle.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerCreateWriteRepository.class)
class ScalerCreateWriteJpaTest {

  private static final LocalDate ISSUED = LocalDate.of(2026, 12, 1);

  @Autowired private TestEntityManager em;
  @Autowired private ScalerCreateWriteRepository repository;

  @BeforeEach
  void tables() {
    for (String table : List.of(
        "SCALER", "SCALER_ASSIGNED_LIC_TYPE", "SCALER_LICENCE_ATTRIBUTE", "SCALER_TRAINING")) {
      sql("DROP TABLE IF EXISTS " + table);
    }
    sql("CREATE SEQUENCE IF NOT EXISTS SCALER_LICENCE_ATTRIBUTE_SEQ START WITH 500");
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
