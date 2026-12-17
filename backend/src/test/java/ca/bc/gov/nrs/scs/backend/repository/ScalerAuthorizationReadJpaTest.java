package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationDetail;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

/**
 * The Authorizations tab's list read against H2, held to {@code scs_scaler_authorization_pkg.search_recs}
 * ({@link ScalerAuthorizationReadRepository}).
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerAuthorizationReadRepository.class)
class ScalerAuthorizationReadJpaTest {

  private static final LocalDate TODAY = LocalDate.now();

  @Autowired private TestEntityManager em;
  @Autowired private ScalerAuthorizationReadRepository repository;
  @Autowired private DataSource dataSource;

  private static String date(LocalDate d) {
    return d == null ? "NULL" : "DATE '" + d + "'";
  }

  private void authorization(long id, String licence, LocalDate effective, LocalDate expiry, LocalDate cancelled) {
    em.getEntityManager().createNativeQuery("INSERT INTO SCALER_AUTHORIZATION (SCALER_AUTHORIZATION_ID,"
        + " SCALER_LICENCE_NO, ORG_UNIT_NO, DISTRICT_WIDE_IND, LETTER_ARCS_FILE_NUMBER,"
        + " AUTHORIZATION_EFFECTIVE_DATE, AUTHORIZATION_EXPIRY_DATE, EXPIRY_NOTIFICATION_IND, CANCELLATION_DATE,"
        + " CANCELLATION_REASON_TXT, ENTRY_TIMESTAMP, ENTRY_USERID, UPDATE_TIMESTAMP, UPDATE_USERID,"
        + " REVISION_COUNT) VALUES (" + id + ", '" + licence + "', 1826, 'N', '18500-20/1', " + date(effective)
        + ", " + date(expiry) + ", 'Y', " + date(cancelled) + ", 'Left', TIMESTAMP '2026-01-02 03:04:05',"
        + " 'JSMITH', TIMESTAMP '2026-02-03 04:05:06', 'JDOE', 5)").executeUpdate();
  }

  /**
   * The package orders by a CASE against {@code SYSDATE}, and the port keeps {@code SYSDATE}: Hibernate
   * renders it as is, which Oracle evaluates as the package did. H2 knows {@code SYSDATE} only in its
   * Oracle mode, which would also turn Hibernate's H2 {@code ESCAPE ''} into {@code ESCAPE NULL}; so this
   * test gives H2 a {@code SYSDATE} constant (now, as the test starts) instead. It is DDL, which H2
   * commits, so it is created over a connection of its own, outside the test's transaction.
   */
  @BeforeEach
  void setUp() throws SQLException {
    sysdate();
    rows();
  }

  private void sysdate() throws SQLException {
    try (Connection connection = dataSource.getConnection(); Statement statement = connection.createStatement()) {
      statement.execute("CREATE CONSTANT IF NOT EXISTS SYSDATE VALUE LOCALTIMESTAMP");
    }
  }

  private void rows() {
    authorization(1, "001B", TODAY.minusDays(100), TODAY.plusDays(100), TODAY.minusDays(1)); // CANCELLED
    authorization(2, "001B", TODAY.minusDays(100), TODAY.minusDays(10), null);              // EXPIRED
    authorization(3, "001B", TODAY.minusDays(10), TODAY.plusDays(10), null);                // ACTIVE
    authorization(4, "001B", TODAY.minusDays(10), TODAY.plusDays(50), null);                // ACTIVE
    authorization(5, "001B", TODAY.plusDays(10), TODAY.plusDays(20), null);                 // ERROR
    // SYSDATE >= an expiry date of today (midnight) already: the package's STATUS calls it EXPIRED.
    authorization(6, "001B", TODAY.minusDays(5), TODAY, null);
    authorization(7, "0010", TODAY.minusDays(10), TODAY.plusDays(30), null);                // ACTIVE
  }

  private static List<Long> ids(List<ScalerAuthorizationDetail> rows) {
    return rows.stream().map(ScalerAuthorizationDetail::getScalerAuthorizationId).toList();
  }

  /**
   * ORDER BY STATUS ASC (its CASE against SYSDATE: ACTIVE, CANCELLED, ERROR, EXPIRED as strings), then
   * authorization_expiry_date DESC.
   */
  @Test
  void search_isTheWholeList_byThePackagesStatus_thenLatestExpiry() {
    assertThat(ids(repository.findByScalerLicenceNo("001B"))).containsExactly(4L, 3L, 1L, 5L, 6L, 2L);
    assertThat(repository.findByScalerLicenceNo("NONE")).isEmpty();
  }

  @Test
  void search_matchesTheLicenceWithLike_andANullLicenceFiltersNothing() {
    assertThat(ids(repository.findByScalerLicenceNo("001_"))).containsExactly(4L, 7L, 3L, 1L, 5L, 6L, 2L);
    assertThat(ids(repository.findByScalerLicenceNo(null))).containsExactly(4L, 7L, 3L, 1L, 5L, 6L, 2L);
  }

  @Test
  void search_mapsAsTheJdbcMapperDid() {
    ScalerAuthorizationDetail a = repository.findByScalerLicenceNo("001B").get(3); // id 5

    assertThat(a.getScalerAuthorizationId()).isEqualTo(5L);
    assertThat(a.getScalerLicenceNo()).isEqualTo("001B");
    assertThat(a.getOrgUnitNo()).isEqualTo(1826L);
    assertThat(a.getDistrictWideInd()).isEqualTo("N");
    assertThat(a.getLetterArcsFileNumber()).isEqualTo("18500-20/1");
    assertThat(a.getAuthorizationEffectiveDate()).isEqualTo(TODAY.plusDays(10));
    assertThat(a.getAuthorizationExpiryDate()).isEqualTo(TODAY.plusDays(20));
    assertThat(a.getExpiryNotificationInd()).isEqualTo("Y");
    assertThat(a.getCancellationDate()).isNull();
    assertThat(a.getCancellationReasonTxt()).isEqualTo("Left");
    assertThat(a.getEntryUserid().get()).isEqualTo("JSMITH");
    assertThat(a.getUpdateUserid().get()).isEqualTo("JDOE");
    assertThat(a.getRevisionCount().get()).isEqualTo(5L);
    assertThat(a.getEntryTimestamp().get()).isEqualTo(LocalDateTime.of(2026, 1, 2, 3, 4, 5)
        .atZone(ZoneId.systemDefault()).toInstant().atOffset(ZoneOffset.UTC));
  }
}
