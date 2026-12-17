package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.domain.authorization.ScalerAuthorizationRecord;
import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationCreate;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * The scaler authorization's writes ({@link ScalerAuthorizationWriteRepository}), the JPA port of
 * {@code scs_scaler_authorization_pkg} and its four association packages, against H2.
 *
 * <p>H2 has no SCS triggers: the authorization id is a column default on its sequence, and the
 * timestamps and revision count defaults, as the triggers fill them on Oracle. On update the trigger-set
 * columns keep their seeded values here, which shows Java left them alone.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerAuthorizationWriteRepository.class)
class ScalerAuthorizationWriteJpaTest {

  private static final String AUDIT = ", ENTRY_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
      + " ENTRY_USERID VARCHAR(30) NOT NULL,"
      + " UPDATE_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
      + " UPDATE_USERID VARCHAR(30) NOT NULL, REVISION_COUNT NUMERIC(15) DEFAULT 0 NOT NULL";

  @Autowired private TestEntityManager em;
  @Autowired private ScalerAuthorizationWriteRepository repository;

  @BeforeEach
  void tables() {
    for (String table : List.of("SCALER_AUTHORIZATION_CONDITION", "SCALE_JOB_FUNCTION",
        "AUTHORIZED_FOREST_PRODUCT", "SCALER_AUTHORIZED_SITE", "SCALER_AUTHORIZATION")) {
      sql("DROP TABLE IF EXISTS " + table + " CASCADE");
    }
    sql("DROP SEQUENCE IF EXISTS SCALER_AUTHORIZATION_SEQ");
    sql("CREATE SEQUENCE SCALER_AUTHORIZATION_SEQ START WITH 4000");
    sql("CREATE TABLE SCALER_AUTHORIZATION (SCALER_AUTHORIZATION_ID NUMERIC(15)"
        + " DEFAULT NEXT VALUE FOR SCALER_AUTHORIZATION_SEQ PRIMARY KEY,"
        + " SCALER_LICENCE_NO VARCHAR(4) NOT NULL, ORG_UNIT_NO NUMERIC(10) NOT NULL,"
        + " DISTRICT_WIDE_IND VARCHAR(1) NOT NULL CHECK (DISTRICT_WIDE_IND IN ('N', 'Y')),"
        + " LETTER_ARCS_FILE_NUMBER VARCHAR(20), AUTHORIZATION_EFFECTIVE_DATE DATE NOT NULL,"
        + " AUTHORIZATION_EXPIRY_DATE DATE NOT NULL, EXPIRY_NOTIFICATION_IND VARCHAR(1) NOT NULL,"
        + " CANCELLATION_DATE DATE, CANCELLATION_REASON_TXT VARCHAR(200)" + AUDIT + ")");
    String fk = ", FOREIGN KEY (SCALER_AUTHORIZATION_ID) REFERENCES SCALER_AUTHORIZATION";
    sql("CREATE TABLE SCALER_AUTHORIZATION_CONDITION (SCALER_AUTHORIZATION_ID NUMERIC(15) NOT NULL,"
        + " SCALE_CONDITION_CLASS_CODE VARCHAR(4) NOT NULL, SCALE_AUTH_CONDITION_ID NUMERIC(15) NOT NULL"
        + AUDIT + ", PRIMARY KEY (SCALER_AUTHORIZATION_ID, SCALE_CONDITION_CLASS_CODE, SCALE_AUTH_CONDITION_ID)"
        + fk + ")");
    for (String[] t : List.of(new String[] {"SCALE_JOB_FUNCTION", "SCALE_METHOD_TYPE_CODE"},
        new String[] {"AUTHORIZED_FOREST_PRODUCT", "SCALE_PRODUCT_CODE"},
        new String[] {"SCALER_AUTHORIZED_SITE", "SCALE_SITE_ID_NMBR"})) {
      sql("CREATE TABLE " + t[0] + " (SCALER_AUTHORIZATION_ID NUMERIC(15) NOT NULL, " + t[1]
          + " VARCHAR(4) NOT NULL" + AUDIT + ", PRIMARY KEY (SCALER_AUTHORIZATION_ID, " + t[1] + ")" + fk + ")");
    }
    var auth = new UsernamePasswordAuthenticationToken("guid", null, List.of());
    auth.setDetails("JSMITH");
    SecurityContextHolder.getContext().setAuthentication(auth);
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  /** Authorization 9, seeded by another user at revision 4. */
  private void seeded() {
    sql("INSERT INTO SCALER_AUTHORIZATION (SCALER_AUTHORIZATION_ID, SCALER_LICENCE_NO, ORG_UNIT_NO,"
        + " DISTRICT_WIDE_IND, LETTER_ARCS_FILE_NUMBER, AUTHORIZATION_EFFECTIVE_DATE, AUTHORIZATION_EXPIRY_DATE,"
        + " EXPIRY_NOTIFICATION_IND, ENTRY_USERID, UPDATE_USERID, UPDATE_TIMESTAMP, REVISION_COUNT) VALUES"
        + " (9, '123A', 1826, 'N', 'ARCS-0', DATE '2026-01-01', DATE '2026-12-31', 'N', 'CREATOR', 'CREATOR',"
        + " TIMESTAMP '2020-01-01 00:00:00', 4)");
  }

  @Test
  void insertAuthorization_writesThePackagesColumns_andReturnsTheSequenceId() {
    ScalerAuthorizationCreate req = new ScalerAuthorizationCreate();
    req.setScalerLicenceNo("123A");
    req.setOrgUnitNo(1826L);
    req.setDistrictWideInd("Y");
    req.setLetterArcsFileNumber("ARCS-1");
    req.setAuthorizationEffectiveDate(LocalDate.of(2026, 1, 1));
    req.setAuthorizationExpiryDate(LocalDate.of(2026, 12, 31));
    req.setExpiryNotificationInd("N");
    req.setCancellationDate(LocalDate.of(2026, 6, 1));
    req.setCancellationReasonTxt("Why");

    Long id = repository.insertAuthorization(req);

    assertThat(id).isEqualTo(4000L);
    assertThat(row("SELECT * FROM SCALER_AUTHORIZATION"))
        .containsEntry("SCALER_LICENCE_NO", "123A")
        .containsEntry("ORG_UNIT_NO", BigDecimal.valueOf(1826))
        .containsEntry("DISTRICT_WIDE_IND", "Y")
        .containsEntry("LETTER_ARCS_FILE_NUMBER", "ARCS-1")
        .containsEntry("AUTHORIZATION_EFFECTIVE_DATE", java.sql.Date.valueOf("2026-01-01"))
        .containsEntry("AUTHORIZATION_EXPIRY_DATE", java.sql.Date.valueOf("2026-12-31"))
        .containsEntry("EXPIRY_NOTIFICATION_IND", "N")
        .containsEntry("CANCELLATION_DATE", java.sql.Date.valueOf("2026-06-01"))
        .containsEntry("CANCELLATION_REASON_TXT", "Why")
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.ZERO);
  }

  @Test
  void insertAuthorization_refusedByACheckConstraint_isADataIntegrityViolation() {
    ScalerAuthorizationCreate req = new ScalerAuthorizationCreate();
    req.setScalerLicenceNo("123A");
    req.setOrgUnitNo(1826L);
    req.setDistrictWideInd("X");
    req.setAuthorizationEffectiveDate(LocalDate.of(2026, 1, 1));
    req.setAuthorizationExpiryDate(LocalDate.of(2026, 12, 31));
    req.setExpiryNotificationInd("N");

    var thrown = assertThrows(DataIntegrityViolationException.class, () -> repository.insertAuthorization(req));
    assertThat(thrown).isNotInstanceOf(DuplicateKeyException.class);
  }

  @Test
  void updateAuthorization_writesEveryColumnUpdateRecWrote_notEntryUserOrTheTriggers() {
    seeded();

    int updated = repository.updateAuthorization(new ScalerAuthorizationRecord(
        9L, "123A", 1900L, "Y", null, LocalDate.of(2026, 2, 1), LocalDate.of(2027, 1, 31), "Y",
        LocalDate.of(2026, 6, 1), "Moved", "IGNORED"));

    assertThat(updated).isEqualTo(1);
    Map<String, Object> row = row("SELECT * FROM SCALER_AUTHORIZATION");
    assertThat(row)
        .containsEntry("ORG_UNIT_NO", BigDecimal.valueOf(1900))
        .containsEntry("DISTRICT_WIDE_IND", "Y")
        .containsEntry("AUTHORIZATION_EFFECTIVE_DATE", java.sql.Date.valueOf("2026-02-01"))
        .containsEntry("AUTHORIZATION_EXPIRY_DATE", java.sql.Date.valueOf("2027-01-31"))
        .containsEntry("EXPIRY_NOTIFICATION_IND", "Y")
        .containsEntry("CANCELLATION_DATE", java.sql.Date.valueOf("2026-06-01"))
        .containsEntry("CANCELLATION_REASON_TXT", "Moved")
        .containsEntry("ENTRY_USERID", "CREATOR")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.valueOf(4));
    assertThat(row.get("LETTER_ARCS_FILE_NUMBER")).isNull();
    assertThat(row.get("UPDATE_TIMESTAMP").toString()).startsWith("2020-01-01");
    assertThat(repository.updateAuthorization(new ScalerAuthorizationRecord(
        99L, "123A", 1L, "N", null, null, null, "N", null, null, null))).isZero();
  }

  @Test
  void associations_insertTheirKeysAndUser_andDeleteByKey() {
    seeded();

    repository.insertCondition(9L, "SCA", 77L);
    repository.insertJobFunction(9L, "P");
    repository.insertForestProduct(9L, "SHAK");
    repository.insertScaleSite(9L, "A123");

    assertThat(row("SELECT * FROM SCALER_AUTHORIZATION_CONDITION"))
        .containsEntry("SCALE_CONDITION_CLASS_CODE", "SCA")
        .containsEntry("SCALE_AUTH_CONDITION_ID", BigDecimal.valueOf(77))
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.ZERO);
    assertThat(row("SELECT * FROM SCALE_JOB_FUNCTION")).containsEntry("SCALE_METHOD_TYPE_CODE", "P");
    assertThat(row("SELECT * FROM AUTHORIZED_FOREST_PRODUCT")).containsEntry("SCALE_PRODUCT_CODE", "SHAK");
    assertThat(row("SELECT * FROM SCALER_AUTHORIZED_SITE")).containsEntry("SCALE_SITE_ID_NMBR", "A123");

    // A key matching nothing deletes nothing, without error.
    repository.deleteCondition(9L, "SCA", 78L);
    repository.deleteJobFunction(9L, "W");
    assertThat(count("SCALER_AUTHORIZATION_CONDITION")).isEqualTo(1);
    assertThat(count("SCALE_JOB_FUNCTION")).isEqualTo(1);

    repository.deleteCondition(9L, "SCA", 77L);
    repository.deleteJobFunction(9L, "P");
    repository.deleteForestProduct(9L, "SHAK");
    repository.deleteScaleSite(9L, "A123");
    for (String table : List.of("SCALER_AUTHORIZATION_CONDITION", "SCALE_JOB_FUNCTION",
        "AUTHORIZED_FOREST_PRODUCT", "SCALER_AUTHORIZED_SITE")) {
      assertThat(count(table)).as(table).isZero();
    }
  }

  /** An association already held is refused by its primary key, as ORA-00001 was: DuplicateKeyException. */
  @Test
  void associationInsert_twice_isADuplicateKey() {
    seeded();
    repository.insertJobFunction(9L, "P");

    assertThrows(DuplicateKeyException.class, () -> repository.insertJobFunction(9L, "P"));
  }

  /** The authorization's delete, while an association still refers to it: refused at the foreign key. */
  @Test
  void deleteAuthorization_removesIt_orIsRefusedByAForeignKey() {
    seeded();
    repository.insertScaleSite(9L, "A123");

    assertThrows(DataIntegrityViolationException.class, () -> repository.deleteAuthorization(9L));

    repository.deleteScaleSite(9L, "A123");
    repository.deleteAuthorization(9L);
    repository.deleteAuthorization(99L);
    assertThat(count("SCALER_AUTHORIZATION")).isZero();
  }

  private void sql(String statement) {
    em.getEntityManager().createNativeQuery(statement).executeUpdate();
  }

  private long count(String table) {
    em.clear();
    return ((Number) em.getEntityManager().createNativeQuery("SELECT COUNT(*) FROM " + table)
        .getSingleResult()).longValue();
  }

  private Map<String, Object> row(String select) {
    em.clear();
    var tuple = (jakarta.persistence.Tuple) em.getEntityManager()
        .createNativeQuery(select, jakarta.persistence.Tuple.class).getSingleResult();
    Map<String, Object> map = new HashMap<>();
    tuple.getElements().forEach(e -> map.put(e.getAlias().toUpperCase(),
        tuple.get(e) instanceof Character c ? String.valueOf(c) : tuple.get(e)));
    return map;
  }
}
