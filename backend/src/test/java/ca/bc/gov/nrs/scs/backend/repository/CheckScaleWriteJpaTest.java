package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.domain.checkscale.CheckScaleParams;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.SummaryCheckScaleSpgRowCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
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
 * The check scale's writes ({@link CheckScaleWriteRepository}), the JPA port of {@code scs_check_scale_pkg}
 * and {@code scs_check_scale_spg_summry_pkg}, against H2.
 *
 * <p>H2 has no SCS triggers: the check scale id is a column default on its sequence, and the timestamps and
 * revision count defaults, as the triggers fill them on Oracle. On update the trigger-set columns keep their
 * seeded values here, which shows Java left them alone.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(CheckScaleWriteRepository.class)
class CheckScaleWriteJpaTest {

  private static final String AUDIT = ", ENTRY_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
      + " ENTRY_USERID VARCHAR(30) NOT NULL,"
      + " UPDATE_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
      + " UPDATE_USERID VARCHAR(30) NOT NULL, REVISION_COUNT NUMERIC(15) DEFAULT 0 NOT NULL";

  @Autowired private TestEntityManager em;
  @Autowired private CheckScaleWriteRepository repository;

  @BeforeEach
  void tables() {
    sql("DROP TABLE IF EXISTS CHECK_SCALE_SPG_SUMMARY CASCADE");
    sql("DROP TABLE IF EXISTS CHECK_SCALE CASCADE");
    sql("DROP SEQUENCE IF EXISTS CHECK_SCALE_SEQ");
    sql("CREATE SEQUENCE CHECK_SCALE_SEQ START WITH 200");
    sql("CREATE TABLE CHECK_SCALE (CHECK_SCALE_ID NUMERIC(15) DEFAULT NEXT VALUE FOR CHECK_SCALE_SEQ PRIMARY KEY,"
        + " CHECK_SCALE_TYPE_CODE VARCHAR(4) NOT NULL,"
        + " CKSC_TYPE VARCHAR(10) NOT NULL CHECK (CKSC_TYPE IN ('HBCS', 'LGCS', 'LTSCS', 'SFPSCS', 'SLTSCS')),"
        + " FOLLOWED_GOOD_PRACTICE_IND VARCHAR(1) NOT NULL, PARTIAL_IND VARCHAR(1),"
        + " ORIGINAL_WITHIN_STANDARD_IND VARCHAR(1) NOT NULL, ORIGINAL_SCALE_NET_VALUE NUMERIC(8,2),"
        + " CHECK_SCALE_NET_VALUE NUMERIC(8,2), CHK_SCALER_COMMENT_TXT VARCHAR(4000),"
        + " ORG_LOG_TALLY_DOC_NO VARCHAR(13), ORG_LOG_TALLY_VER NUMERIC(2), CHK_LOG_TALLY_DOC_NO VARCHAR(13),"
        + " CHK_LOG_TALLY_VER NUMERIC(2), ORG_SAMPLE_LOG_TALLY_VER NUMERIC(2),"
        + " ORG_SAMPLE_LOG_TALLY_DOC_NO VARCHAR(13), CHK_SAMPLE_LOG_TALLY_VER NUMERIC(2),"
        + " CHK_SAMPLE_LOG_TALLY_DOC_NO VARCHAR(13), ORIGINAL_SCALER_LICENCE_NO VARCHAR(4),"
        + " CHECK_SCALER_LICENCE_NO VARCHAR(4), SCALE_SITE_ID_NMBR VARCHAR(4), TIMBER_MARK VARCHAR(6),"
        + " LOAD_ARRIVAL_NUMBER VARCHAR(10), WEIGH_SLIP_NUMBER NUMERIC(10), CHECK_REPLACES_ORIGINAL_IND VARCHAR(1),"
        + " POPULATION VARCHAR(4), STRATUM VARCHAR(2), SAMPLING_YEAR NUMERIC(5), ORIGINAL_SCALE_DATE DATE,"
        + " ORIGINAL_SCALE_RETURN_NO NUMERIC(4), ORIGINAL_SCALE_TOTAL_TOPS NUMERIC(6),"
        + " ORIGINAL_SCALE_TOTAL_BUTTS NUMERIC(6), ORIGINAL_SCALE_TOTAL_LENGTH NUMERIC(7), CHK_SCALE_DATE DATE,"
        + " CHK_SCALE_RETURN_NO NUMERIC(4), CHK_SCALE_TOTAL_TOPS NUMERIC(6), CHK_SCALE_TOTAL_BUTTS NUMERIC(6),"
        + " CHK_SCALE_TOTAL_LENGTH NUMERIC(7)" + AUDIT + ")");
    sql("CREATE TABLE CHECK_SCALE_SPG_SUMMARY (CHECK_SCALE_ID NUMERIC(15) NOT NULL REFERENCES CHECK_SCALE,"
        + " SCALE_SPECIES_CODE VARCHAR(4) NOT NULL, SCALE_PRODUCT_CODE VARCHAR(4) NOT NULL,"
        + " SCALE_GRADE_CODE VARCHAR(4) NOT NULL, ORIGINAL_SCALE_PIECE_CNT NUMERIC(4) NOT NULL,"
        + " ORIGINAL_SCALE_NET_VOLUME NUMERIC(7,3) NOT NULL, ORIGINAL_SCALE_NET_VALUE NUMERIC(8,2),"
        + " CHECK_SCALE_PIECE_CNT NUMERIC(4) NOT NULL, CHECK_SCALE_NET_VOLUME NUMERIC(7,3) NOT NULL,"
        + " CHECK_SCALE_NET_VALUE NUMERIC(8,2)" + AUDIT
        + ", PRIMARY KEY (CHECK_SCALE_ID, SCALE_SPECIES_CODE, SCALE_PRODUCT_CODE, SCALE_GRADE_CODE))");
    var auth = new UsernamePasswordAuthenticationToken("guid", null, List.of());
    auth.setDetails("JSMITH");
    SecurityContextHolder.getContext().setAuthentication(auth);
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  /** Every column given; entry / update user deliberately not the signed-in one (the package ignored them). */
  private static CheckScaleParams params(String ckscType, String comment) {
    return new CheckScaleParams(
        ckscType, "CS", "Y", YesNo.Y, YesNo.N, YesNo.Y, comment, 123.45, 120.5,
        "CHKDOC", 2, "CHKSDOC", 3, "ORGDOC", 4, "ORGSDOC", 5,
        "001A", "002B", "003C", "S001", "TM1", "LAN1", 99,
        "POP1", "S1", 2025,
        LocalDate.of(2026, 1, 2), 7, 10, 11, 120.0,
        LocalDate.of(2026, 1, 3), 8, 12, 13, 130.0,
        "IGNORED", "IGNORED");
  }

  @Test
  void insertCheckScale_writesEveryColumnTheInsertTook_andReturnsTheSequenceId() {
    Long id = repository.insertCheckScale(params("HBCS", "First"));

    assertThat(id).isEqualTo(200L);
    Map<String, Object> row = row("SELECT * FROM CHECK_SCALE");
    assertThat(row)
        .containsEntry("CHECK_SCALE_ID", BigDecimal.valueOf(200))
        .containsEntry("CHECK_SCALE_TYPE_CODE", "CS")
        .containsEntry("CKSC_TYPE", "HBCS")
        .containsEntry("PARTIAL_IND", "Y")
        .containsEntry("FOLLOWED_GOOD_PRACTICE_IND", "Y")
        .containsEntry("ORIGINAL_WITHIN_STANDARD_IND", "N")
        .containsEntry("CHECK_REPLACES_ORIGINAL_IND", "Y")
        .containsEntry("ORIGINAL_SCALE_NET_VALUE", new BigDecimal("123.45"))
        .containsEntry("CHECK_SCALE_NET_VALUE", new BigDecimal("120.50"))
        .containsEntry("CHK_SCALER_COMMENT_TXT", "First")
        .containsEntry("CHK_LOG_TALLY_DOC_NO", "CHKDOC")
        .containsEntry("CHK_LOG_TALLY_VER", BigDecimal.valueOf(2))
        .containsEntry("CHK_SAMPLE_LOG_TALLY_DOC_NO", "CHKSDOC")
        .containsEntry("CHK_SAMPLE_LOG_TALLY_VER", BigDecimal.valueOf(3))
        .containsEntry("ORG_LOG_TALLY_DOC_NO", "ORGDOC")
        .containsEntry("ORG_LOG_TALLY_VER", BigDecimal.valueOf(4))
        .containsEntry("ORG_SAMPLE_LOG_TALLY_DOC_NO", "ORGSDOC")
        .containsEntry("ORG_SAMPLE_LOG_TALLY_VER", BigDecimal.valueOf(5))
        .containsEntry("ORIGINAL_SCALER_LICENCE_NO", "001A")
        .containsEntry("CHECK_SCALER_LICENCE_NO", "002B")
        .containsEntry("SCALE_SITE_ID_NMBR", "S001")
        .containsEntry("TIMBER_MARK", "TM1")
        .containsEntry("LOAD_ARRIVAL_NUMBER", "LAN1")
        .containsEntry("WEIGH_SLIP_NUMBER", BigDecimal.valueOf(99))
        .containsEntry("POPULATION", "POP1")
        .containsEntry("STRATUM", "S1")
        .containsEntry("SAMPLING_YEAR", BigDecimal.valueOf(2025))
        .containsEntry("ORIGINAL_SCALE_DATE", java.sql.Date.valueOf("2026-01-02"))
        .containsEntry("ORIGINAL_SCALE_RETURN_NO", BigDecimal.valueOf(7))
        .containsEntry("ORIGINAL_SCALE_TOTAL_TOPS", BigDecimal.valueOf(10))
        .containsEntry("ORIGINAL_SCALE_TOTAL_BUTTS", BigDecimal.valueOf(11))
        .containsEntry("ORIGINAL_SCALE_TOTAL_LENGTH", BigDecimal.valueOf(120))
        .containsEntry("CHK_SCALE_DATE", java.sql.Date.valueOf("2026-01-03"))
        .containsEntry("CHK_SCALE_RETURN_NO", BigDecimal.valueOf(8))
        .containsEntry("CHK_SCALE_TOTAL_TOPS", BigDecimal.valueOf(12))
        .containsEntry("CHK_SCALE_TOTAL_BUTTS", BigDecimal.valueOf(13))
        .containsEntry("CHK_SCALE_TOTAL_LENGTH", BigDecimal.valueOf(130))
        // the signed-in user, not the params' entry/update user — as bindWriteParams passed it
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.ZERO);
  }

  @Test
  void insertCheckScale_refusedByACheckConstraint_isADataIntegrityViolation() {
    var bad = params("NOPE", "x");

    assertThrows(DataIntegrityViolationException.class, () -> repository.insertCheckScale(bad));
  }

  @Test
  void updateCheckScale_writesEveryColumnUpdateRecWrote_notEntryUserOrTheTriggers() {
    sql("INSERT INTO CHECK_SCALE (CHECK_SCALE_ID, CHECK_SCALE_TYPE_CODE, CKSC_TYPE, FOLLOWED_GOOD_PRACTICE_IND,"
        + " ORIGINAL_WITHIN_STANDARD_IND, CHK_SCALER_COMMENT_TXT, ENTRY_USERID, UPDATE_USERID, UPDATE_TIMESTAMP,"
        + " REVISION_COUNT) VALUES (9, 'XX', 'LGCS', 'N', 'N', 'Old', 'CREATOR', 'CREATOR',"
        + " TIMESTAMP '2020-01-01 00:00:00', 4)");

    assertThat(repository.updateCheckScale(9L, params("SLTSCS", "New"))).isEqualTo(1);
    assertThat(repository.updateCheckScale(99L, params("SLTSCS", "New"))).isZero();

    Map<String, Object> row = row("SELECT * FROM CHECK_SCALE");
    assertThat(row)
        .containsEntry("CHECK_SCALE_TYPE_CODE", "CS")
        .containsEntry("CKSC_TYPE", "SLTSCS")
        .containsEntry("CHK_SCALER_COMMENT_TXT", "New")
        .containsEntry("FOLLOWED_GOOD_PRACTICE_IND", "Y")
        .containsEntry("CHK_SCALE_TOTAL_LENGTH", BigDecimal.valueOf(130))
        .containsEntry("ENTRY_USERID", "CREATOR")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.valueOf(4));
    assertThat(row.get("UPDATE_TIMESTAMP").toString()).startsWith("2020-01-01");
  }

  @Test
  void spgSummaryRows_insertEveryColumn_andDeleteByTheirKey() {
    Long id = repository.insertCheckScale(params("SFPSCS", null));
    repository.insertSpgSummaryRow(id, new SummaryCheckScaleSpgRowCommand("FI", " ", "1", 3, 1.234, 5.5, 4, 2.5, null));
    repository.insertSpgSummaryRow(id, new SummaryCheckScaleSpgRowCommand("CE", " ", "1", 1, 1.0, null, 1, 1.0, null));

    Map<String, Object> row = row("SELECT * FROM CHECK_SCALE_SPG_SUMMARY WHERE SCALE_SPECIES_CODE = 'FI'");
    assertThat(row)
        .containsEntry("SCALE_PRODUCT_CODE", " ")
        .containsEntry("SCALE_GRADE_CODE", "1")
        .containsEntry("ORIGINAL_SCALE_PIECE_CNT", BigDecimal.valueOf(3))
        .containsEntry("ORIGINAL_SCALE_NET_VOLUME", new BigDecimal("1.234"))
        .containsEntry("ORIGINAL_SCALE_NET_VALUE", new BigDecimal("5.50"))
        .containsEntry("CHECK_SCALE_PIECE_CNT", BigDecimal.valueOf(4))
        .containsEntry("CHECK_SCALE_NET_VOLUME", new BigDecimal("2.500"))
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("UPDATE_USERID", "JSMITH");
    assertThat(row.get("CHECK_SCALE_NET_VALUE")).isNull();

    repository.deleteSpgSummaryRow(id, "FI", "X", "1"); // no such row: nothing, no error
    assertThat(count("CHECK_SCALE_SPG_SUMMARY")).isEqualTo(2);
    repository.deleteSpgSummaryRow(id, "FI", " ", "1");
    assertThat(count("CHECK_SCALE_SPG_SUMMARY")).isEqualTo(1);
  }

  @Test
  void spgSummaryRow_twice_isADuplicateKey() {
    Long id = repository.insertCheckScale(params("SFPSCS", null));
    var row = new SummaryCheckScaleSpgRowCommand("FI", " ", "1", 3, 1.0, null, 4, 2.0, null);
    repository.insertSpgSummaryRow(id, row);

    assertThrows(DuplicateKeyException.class, () -> repository.insertSpgSummaryRow(id, row));
  }

  /** delete_rec: the SPG children first, then the header — so a summary check scale goes in one call. */
  @Test
  void deleteCheckScale_removesItsSpgRowsThenItself_andNoneIsNotAnError() {
    Long id = repository.insertCheckScale(params("SFPSCS", null));
    Long other = repository.insertCheckScale(params("SFPSCS", null));
    repository.insertSpgSummaryRow(id, new SummaryCheckScaleSpgRowCommand("FI", " ", "1", 1, 1.0, null, 1, 1.0, null));
    repository.insertSpgSummaryRow(other, new SummaryCheckScaleSpgRowCommand("FI", " ", "1", 1, 1.0, null, 1, 1.0, null));

    repository.deleteCheckScale(id);
    repository.deleteCheckScale(999L);

    assertThat(count("CHECK_SCALE")).isEqualTo(1);
    assertThat(count("CHECK_SCALE_SPG_SUMMARY")).isEqualTo(1);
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
