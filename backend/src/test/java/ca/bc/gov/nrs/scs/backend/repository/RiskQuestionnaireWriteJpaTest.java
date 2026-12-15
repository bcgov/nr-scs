package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.dto.QuestionnaireRow;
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
 * A risk assessment's writes ({@link RiskQuestionnaireWriteRepository}), the JPA port of
 * {@code scs_risk_questionnaire_pkg} and {@code scs_risk_question_respons_pkg}, against H2.
 *
 * <p>H2 has no SCS triggers: the ids are column defaults on their sequences, and the timestamps and
 * revision count defaults, as the triggers fill them on Oracle. {@code START_QUESTIONNAIRE_DATE} is left
 * nullable here: the trigger fills it on Oracle, so a null after the insert shows Java passed null, as the
 * package was passed. On update the trigger-set columns keep their seeded values, which shows Java left
 * them alone.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(RiskQuestionnaireWriteRepository.class)
class RiskQuestionnaireWriteJpaTest {

  private static final String AUDIT = ", ENTRY_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
      + " ENTRY_USERID VARCHAR(30) NOT NULL,"
      + " UPDATE_TIMESTAMP TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,"
      + " UPDATE_USERID VARCHAR(30) NOT NULL, REVISION_COUNT NUMERIC(15) DEFAULT 0 NOT NULL";

  @Autowired private TestEntityManager em;
  @Autowired private RiskQuestionnaireWriteRepository repository;

  @BeforeEach
  void tables() {
    sql("DROP TABLE IF EXISTS RISK_QUESTION_RESPONSE CASCADE");
    sql("DROP TABLE IF EXISTS RISK_QUESTIONNAIRE CASCADE");
    for (String seq : List.of("RISK_QUESTIONNAIRE_SEQ", "RISK_QUESTION_RESPONSE_SEQ")) {
      sql("DROP SEQUENCE IF EXISTS " + seq);
    }
    sql("CREATE SEQUENCE RISK_QUESTIONNAIRE_SEQ START WITH 500");
    sql("CREATE SEQUENCE RISK_QUESTION_RESPONSE_SEQ START WITH 900");
    sql("CREATE TABLE RISK_QUESTIONNAIRE (RISK_QUESTIONNAIRE_ID NUMERIC(15)"
        + " DEFAULT NEXT VALUE FOR RISK_QUESTIONNAIRE_SEQ PRIMARY KEY, START_QUESTIONNAIRE_DATE TIMESTAMP,"
        + " COMPLETED_QUESTIONNAIRE_DATE TIMESTAMP, COMMENTS_TEXT VARCHAR(4000), SCALER_LICENCE_NO VARCHAR(4),"
        + " WASTE_ASSESSMENT_AREA_ID NUMERIC(12), SCALE_SITE_ID_NMBR VARCHAR(4), TIMBER_CRUISE_PLAN_ID NUMERIC(15),"
        + " RISK_TEMPLATE_TYPE VARCHAR(4) NOT NULL, RISK_QUESTIONNAIRE_TEMPLATE_ID NUMERIC(15) NOT NULL,"
        + " CHECK_RECOMMEND_IND VARCHAR(1), TIMBER_CRUISE_PARTICIPANT_ID NUMERIC(15),"
        + " CRUISE_PLAN_STAGE_CODE VARCHAR(5)" + AUDIT + ")");
    sql("CREATE TABLE RISK_QUESTION_RESPONSE (RISK_QUESTION_RESPONSE_ID NUMERIC(15)"
        + " DEFAULT NEXT VALUE FOR RISK_QUESTION_RESPONSE_SEQ PRIMARY KEY, RISK_QUESTION_ID NUMERIC(15) NOT NULL,"
        + " RISK_QUESTIONNAIRE_ID NUMERIC(15) NOT NULL REFERENCES RISK_QUESTIONNAIRE,"
        + " RISK_VALID_ANSWER_ID NUMERIC(15)" + AUDIT + ", UNIQUE (RISK_QUESTIONNAIRE_ID, RISK_QUESTION_ID))");
    var auth = new UsernamePasswordAuthenticationToken("guid", null, List.of());
    auth.setDetails("JSMITH");
    SecurityContextHolder.getContext().setAuthentication(auth);
  }

  @AfterEach
  void clearSecurityContext() {
    SecurityContextHolder.clearContext();
  }

  @Test
  void insertQuestionnaire_writesTheOwnerTemplateCommentsAndUser_andReturnsTheSequenceId() {
    Long id = repository.insertQuestionnaire(null, "S001", "SITE", 7L, "note");

    assertThat(id).isEqualTo(500L);
    Map<String, Object> row = row("SELECT * FROM RISK_QUESTIONNAIRE");
    assertThat(row)
        .containsEntry("SCALE_SITE_ID_NMBR", "S001")
        .containsEntry("RISK_TEMPLATE_TYPE", "SITE")
        .containsEntry("RISK_QUESTIONNAIRE_TEMPLATE_ID", BigDecimal.valueOf(7))
        .containsEntry("COMMENTS_TEXT", "note")
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.ZERO);
    for (String passedNull : List.of("SCALER_LICENCE_NO", "START_QUESTIONNAIRE_DATE",
        "COMPLETED_QUESTIONNAIRE_DATE", "WASTE_ASSESSMENT_AREA_ID", "TIMBER_CRUISE_PLAN_ID",
        "TIMBER_CRUISE_PARTICIPANT_ID", "CHECK_RECOMMEND_IND", "CRUISE_PLAN_STAGE_CODE")) {
      assertThat(row.get(passedNull)).as(passedNull).isNull();
    }
  }

  @Test
  void insertQuestionnaire_withoutATemplate_isADataIntegrityViolation() {
    assertThrows(DataIntegrityViolationException.class,
        () -> repository.insertQuestionnaire("1234", null, "SCLE", null, null));
  }

  /** update_rec with every column as read and the new comments: the read date (no time) is written back. */
  @Test
  void updateQuestionnaire_writesTheReadColumnsAndComments_notEntryUserOrTheTriggers() {
    sql("INSERT INTO RISK_QUESTIONNAIRE (RISK_QUESTIONNAIRE_ID, START_QUESTIONNAIRE_DATE, COMMENTS_TEXT,"
        + " SCALER_LICENCE_NO, RISK_TEMPLATE_TYPE, RISK_QUESTIONNAIRE_TEMPLATE_ID, ENTRY_USERID, UPDATE_USERID,"
        + " UPDATE_TIMESTAMP, REVISION_COUNT) VALUES (42, TIMESTAMP '2026-03-04 10:11:12', 'old', '1234', 'SCLE',"
        + " 7, 'CREATOR', 'CREATOR', TIMESTAMP '2020-01-01 00:00:00', 4)");
    QuestionnaireRow existing = new QuestionnaireRow(42L, LocalDate.of(2026, 3, 4), LocalDate.of(2026, 3, 5),
        "old", "1234", 3L, null, null, "SCLE", 7L, null, "Y", null, null, "CREATOR", null, null, 4L);

    assertThat(repository.updateQuestionnaire(existing, "new")).isEqualTo(1);

    Map<String, Object> row = row("SELECT * FROM RISK_QUESTIONNAIRE");
    assertThat(row)
        .containsEntry("COMMENTS_TEXT", "new")
        .containsEntry("WASTE_ASSESSMENT_AREA_ID", BigDecimal.valueOf(3))
        .containsEntry("CHECK_RECOMMEND_IND", "Y")
        .containsEntry("ENTRY_USERID", "CREATOR")
        .containsEntry("UPDATE_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.valueOf(4));
    assertThat(row.get("START_QUESTIONNAIRE_DATE").toString()).isEqualTo("2026-03-04 00:00:00.0");
    assertThat(row.get("COMPLETED_QUESTIONNAIRE_DATE").toString()).isEqualTo("2026-03-05 00:00:00.0");
    assertThat(row.get("UPDATE_TIMESTAMP").toString()).startsWith("2020-01-01");
  }

  @Test
  void responses_insertUpdateAndDelete_byTheirId() {
    Long questionnaire = repository.insertQuestionnaire("1234", null, "SCLE", 7L, null);

    Long id = repository.insertResponse(questionnaire, 11L, 101L);
    assertThat(id).isEqualTo(900L);
    assertThat(row("SELECT * FROM RISK_QUESTION_RESPONSE"))
        .containsEntry("RISK_QUESTIONNAIRE_ID", BigDecimal.valueOf(500))
        .containsEntry("RISK_QUESTION_ID", BigDecimal.valueOf(11))
        .containsEntry("RISK_VALID_ANSWER_ID", BigDecimal.valueOf(101))
        .containsEntry("ENTRY_USERID", "JSMITH")
        .containsEntry("REVISION_COUNT", BigDecimal.ZERO);

    sql("UPDATE RISK_QUESTION_RESPONSE SET ENTRY_USERID = 'CREATOR', UPDATE_USERID = 'CREATOR'");
    assertThat(repository.updateResponse(id, questionnaire, 11L, 102L)).isEqualTo(1);
    assertThat(repository.updateResponse(999L, questionnaire, 11L, 102L)).isZero();
    assertThat(row("SELECT * FROM RISK_QUESTION_RESPONSE"))
        .containsEntry("RISK_VALID_ANSWER_ID", BigDecimal.valueOf(102))
        .containsEntry("ENTRY_USERID", "CREATOR")
        .containsEntry("UPDATE_USERID", "JSMITH");

    repository.deleteResponse(999L);
    assertThat(count("RISK_QUESTION_RESPONSE")).isEqualTo(1);
    repository.deleteResponse(id);
    assertThat(count("RISK_QUESTION_RESPONSE")).isZero();
  }

  /** A unique key refusing a response surfaces as DuplicateKeyException, as ORA-00001 did. */
  @Test
  void insertResponse_refusedByAUniqueKey_isADuplicateKey() {
    Long questionnaire = repository.insertQuestionnaire("1234", null, "SCLE", 7L, null);
    repository.insertResponse(questionnaire, 11L, 101L);

    assertThrows(DuplicateKeyException.class, () -> repository.insertResponse(questionnaire, 11L, 102L));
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
