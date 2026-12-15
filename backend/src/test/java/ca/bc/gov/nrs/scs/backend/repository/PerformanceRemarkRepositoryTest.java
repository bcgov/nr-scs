package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkRecord;
import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkUpdateCommand;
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
import org.springframework.jdbc.UncategorizedSQLException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * The Performance Remarks tab's writes, the JPA port of {@code scs_scaler_performanc_rmrk_pkg}
 * {@code insert_rec} / {@code update_rec} / {@code delete_rec}, against H2.
 *
 * <p>H2 has no trigger: the id is a column default on the remark sequence, and the timestamps and
 * revision count defaults, as {@code SCS_SCPR_BR_IU_TRG} fills them on Oracle. {@code LOGGED_USERID} is
 * the trigger's alone (it overwrote what the package passed), so here it stays null on insert and keeps
 * its seeded value on update — which shows Java never writes it.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import({PerformanceRemarkRepository.class, PerformanceRemarkReadRepository.class})
class PerformanceRemarkRepositoryTest {

  private static final LocalDate LOGGED = LocalDate.of(2026, 3, 4);

  @Autowired private TestEntityManager em;
  @Autowired private PerformanceRemarkRepository repository;

  @BeforeEach
  void table() {
    sql("DROP TABLE IF EXISTS SCALER_PERFORMANCE_REMARK CASCADE");
    sql("DROP SEQUENCE IF EXISTS SCALER_PERFORMANCE_REMARK_SEQ");
    sql("CREATE SEQUENCE SCALER_PERFORMANCE_REMARK_SEQ START WITH 300");
    sql("CREATE TABLE SCALER_PERFORMANCE_REMARK (SCALER_PERFORMANCE_REMARK_ID NUMERIC(15)"
        + " DEFAULT NEXT VALUE FOR SCALER_PERFORMANCE_REMARK_SEQ PRIMARY KEY,"
        + " SCALER_LICENCE_NO VARCHAR(4) NOT NULL, LOGGED_TIMESTAMP TIMESTAMP NOT NULL, LOGGED_USERID VARCHAR(30),"
        + " PERFORMANCE_REMARK_DESC VARCHAR(2000), SCALER_PERFORMANCE_ACTN_CODE VARCHAR(4),"
        + " SCALER_PERFORMANCE_OUTCM_CODE VARCHAR(4), OUTCOME_DESC VARCHAR(2000), SUSPEND_START_DATE DATE,"
        + " CHECK_SCALE_ID NUMERIC(15), SUSPEND_END_DATE DATE,"
        + " ENTRY_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL, ENTRY_USERID VARCHAR(30) NOT NULL,"
        + " UPDATE_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL, UPDATE_USERID VARCHAR(30) NOT NULL,"
        + " REVISION_COUNT NUMERIC(15) DEFAULT 0 NOT NULL)");
    var auth = new UsernamePasswordAuthenticationToken("guid", null, List.of());
    auth.setDetails("JSMITH");
    SecurityContextHolder.getContext().setAuthentication(auth);
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  private static PerformanceRemarkCreateCommand create() {
    return new PerformanceRemarkCreateCommand(LOGGED, "Late submission", "WARN", "SUSP", "Suspended",
        LocalDate.of(2026, 4, 1), LocalDate.of(2026, 5, 1), 77L);
  }

  /** A remark seeded by another user: id 9, revision 4, logged by CREATOR. */
  private void seeded() {
    sql("INSERT INTO SCALER_PERFORMANCE_REMARK (SCALER_PERFORMANCE_REMARK_ID, SCALER_LICENCE_NO,"
        + " LOGGED_TIMESTAMP, LOGGED_USERID, PERFORMANCE_REMARK_DESC, CHECK_SCALE_ID, ENTRY_USERID,"
        + " UPDATE_USERID, UPDATE_TIMESTAMP, REVISION_COUNT) VALUES (9, '123A', TIMESTAMP '2025-01-10 15:00:00',"
        + " 'CREATOR', 'Old', 5, 'CREATOR', 'CREATOR', TIMESTAMP '2020-01-01 00:00:00', 4)");
  }

  @Test
  void insert_writesThePackagesColumns_andReturnsTheRowOfTheSequenceId() {
    PerformanceRemarkRecord created = repository.insert("123A", create());

    assertThat(created.scalerPerformanceRemarkId()).isEqualTo(300L);
    assertThat(created.scalerLicenceNo()).isEqualTo("123A");
    assertThat(created.loggedTimestamp()).isEqualTo(LOGGED);
    assertThat(created.revisionCount()).isZero();
    Map<String, Object> row = row();
    assertThat(row)
        .containsEntry("PERFORMANCE_REMARK_DESC", "Late submission")
        .containsEntry("SCALER_PERFORMANCE_ACTN_CODE", "WARN")
        .containsEntry("SCALER_PERFORMANCE_OUTCM_CODE", "SUSP")
        .containsEntry("OUTCOME_DESC", "Suspended")
        .containsEntry("SUSPEND_START_DATE", java.sql.Date.valueOf(LocalDate.of(2026, 4, 1)))
        .containsEntry("SUSPEND_END_DATE", java.sql.Date.valueOf(LocalDate.of(2026, 5, 1)))
        .containsEntry("CHECK_SCALE_ID", BigDecimal.valueOf(77))
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("UPDATE_USERID", "JSMITH");
    // setDate bound the logged date: midnight.
    assertThat(row.get("LOGGED_TIMESTAMP").toString()).isEqualTo("2026-03-04 00:00:00.0");
    assertThat(row.get("LOGGED_USERID")).isNull(); // the trigger's
  }

  @Test
  void insert_refusedByTheTable_isADataIntegrityViolation() {
    var noLogged = new PerformanceRemarkCreateCommand(null, "x", null, null, null, null, null, null);

    assertThrows(DataIntegrityViolationException.class, () -> repository.insert("123A", noLogged));
  }

  @Test
  void update_writesEveryColumnUpdateRecWrote_notTheTriggers() {
    seeded();

    PerformanceRemarkRecord updated = repository.update("123A", 9L, new PerformanceRemarkUpdateCommand(
        LOGGED, "New", "WARN", null, null, null, null, null));

    assertThat(updated.performanceRemarkDesc()).isEqualTo("New");
    Map<String, Object> row = row();
    assertThat(row)
        .containsEntry("PERFORMANCE_REMARK_DESC", "New")
        .containsEntry("SCALER_PERFORMANCE_ACTN_CODE", "WARN")
        .containsEntry("LOGGED_USERID", "CREATOR")
        .containsEntry("ENTRY_USERID", "CREATOR")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.valueOf(4));
    assertThat(row.get("CHECK_SCALE_ID")).isNull();
    assertThat(row.get("LOGGED_TIMESTAMP").toString()).isEqualTo("2026-03-04 00:00:00.0");
    assertThat(row.get("UPDATE_TIMESTAMP").toString()).startsWith("2020-01-01");
  }

  /** update_rec re-selected the row; none failed the JDBC caller with a SQLException. */
  @Test
  void update_ofNoRow_failsAsTheEmptyReselectDid() {
    var command = new PerformanceRemarkUpdateCommand(LOGGED, "x", null, null, null, null, null, null);

    assertThrows(UncategorizedSQLException.class, () -> repository.update("123A", 99L, command));
  }

  @Test
  void delete_removesThatRemark_andNoneIsNotAnError() {
    seeded();

    repository.delete(99L);
    assertThat(count()).isEqualTo(1);
    repository.delete(9L);
    assertThat(count()).isZero();
  }

  private void sql(String statement) {
    em.getEntityManager().createNativeQuery(statement).executeUpdate();
  }

  private long count() {
    em.clear();
    return ((Number) em.getEntityManager()
        .createNativeQuery("SELECT COUNT(*) FROM SCALER_PERFORMANCE_REMARK").getSingleResult()).longValue();
  }

  private Map<String, Object> row() {
    em.clear();
    var tuple = (jakarta.persistence.Tuple) em.getEntityManager()
        .createNativeQuery("SELECT * FROM SCALER_PERFORMANCE_REMARK", jakarta.persistence.Tuple.class)
        .getSingleResult();
    Map<String, Object> map = new HashMap<>();
    tuple.getElements().forEach(e -> map.put(e.getAlias().toUpperCase(), tuple.get(e)));
    return map;
  }
}
