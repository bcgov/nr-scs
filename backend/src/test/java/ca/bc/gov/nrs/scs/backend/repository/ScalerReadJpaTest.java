package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.domain.scaler.Scaler;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceStatus;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceType;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceTypeEntry;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

/**
 * The Summary tab's JPA reads against H2, each held to the package call it ports
 * ({@link ScalerReadRepository}).
 *
 * <p>H2 stands in for the views with tables of the same name and columns (Hibernate creates them from the
 * view entities), filled with the rows the views would return. So what this proves is the port's side: the
 * {@code LIKE} match, the sort, the first row, and the mapping. What each view computes (the status against
 * {@code SYSDATE}, the address's company-or-person split) is unchanged and stays in Oracle.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerReadRepository.class)
class ScalerReadJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScalerReadRepository repository;

  private void sql(String statement) {
    em.getEntityManager().createNativeQuery(statement).executeUpdate();
  }

  @BeforeEach
  void rows() {
    sql("INSERT INTO SCS_SCALER_TOMBSTONE_VW (SCALER_LICENSE_NO, CLIENT_NAME, LEGAL_FIRST_NAME, DISTRICT_NAME,"
        + " REGION_NAME) VALUES ('001B', 'WENTZEL', 'ANASTAS', 'Quesnel District', 'Cariboo Region')");
    sql("INSERT INTO SCS_SCALER_VW (SCALER_LICENCE_NO, CLIENT_NUMBER, ORG_UNIT_NAME, ISSUED_DATE, EXPIRY_DATE,"
        + " OATH_TAKEN_IND, LICENCE_CANCELLED_DATE) VALUES"
        + " ('001B', '48273', 'Quesnel District', DATE '2020-01-01', DATE '2030-01-01', 'Y', NULL),"
        + " ('0010', '00000002', 'Cascades District', DATE '2021-01-01', NULL, 'N', DATE '2024-06-01')");
    sql("INSERT INTO SCS_SLCT_SLCD_LOV_VW (CODE, SCALER_LICENCE_NO, DESCRIPTION) VALUES"
        + " ('WA', '001B', 'Waste'), ('SCS', '001B', 'Scaling'), ('SCS', '0010', 'Scaling')");
    sql("INSERT INTO SCS_SCALER_LICENSE_STATUS_VW (SCALER_LICENCE_NO, SCALER_LICENSE_STATUS) VALUES"
        + " ('001B', 'VALID'), ('0010', 'ERROR')");
    sql("INSERT INTO SCS_SCALER_ADDRESS_VW (SCALER_LICENCE_NO, COMPANY, LAST_NAME, FIRST_NAME, CITY, POSTAL_CODE)"
        + " VALUES ('001B', NULL, 'WENTZEL', 'ANASTAS', 'QUESNEL', 'V2J 1A1')");
  }

  // ------------------------------------------------------------------- the packages' LIKE match

  @Test
  void summaryCore_matchesTheLicenceWithLike_padsTheClient_andDecodesTheOath() {
    var core = repository.getScalerSummaryCore("001B");

    assertThat(core.scalerLicenceNo()).isEqualTo("001B");
    assertThat(core.clientNumber()).isEqualTo("00048273");
    assertThat(core.orgUnitName()).isEqualTo("Quesnel District");
    assertThat(core.issuedDate()).isEqualTo(LocalDate.of(2020, 1, 1));
    assertThat(core.oathTakenInd()).isEqualTo(YesNo.Y);
    assertThat(repository.getScalerSummaryCore("NONE")).isNull();
  }

  /** search_recs' criterion is a LIKE: a wildcard matches, and the call's sort (1: licence) picks the row. */
  @Test
  void summaryCore_aWildcardMatches_andTheFirstRowIsByLicence() {
    assertThat(repository.getScalerSummaryCore("00%").scalerLicenceNo()).isEqualTo("0010");
    // "_" is one character: "001_" matches 0010 and 001B, and the licence sort puts 0010 first.
    assertThat(repository.getScalerSummaryCore("001_").scalerLicenceNo()).isEqualTo("0010");
    assertThat(repository.getScalerSummaryCore("_01B").scalerLicenceNo()).isEqualTo("001B");
  }

  /** A null criterion filters nothing (the package's {@code col LIKE NVL(p, col)}). */
  @Test
  void summaryCore_aNullLicenceFiltersNothing() {
    assertThat(repository.getScalerSummaryCore(null).scalerLicenceNo()).isEqualTo("0010");
  }

  @Test
  void tombstone_mapsTheHeader() {
    var tombstone = repository.getScalerTombstone("001B");

    assertThat(tombstone.scalerLicenceNo()).isEqualTo("001B");
    assertThat(tombstone.clientName()).isEqualTo("WENTZEL");
    assertThat(tombstone.legalFirstName()).isEqualTo("ANASTAS");
    assertThat(tombstone.districtName()).isEqualTo("Quesnel District");
    assertThat(tombstone.regionName()).isEqualTo("Cariboo Region");
    assertThat(repository.getScalerTombstone("NONE")).isNull();
  }

  @Test
  void licenceTypes_areTheScalersOwn_byDescription() {
    assertThat(repository.getScalerSummaryLicenceTypes("001B")).containsExactly(
        new ScalerLicenceTypeEntry("SCS", "Scaling"), new ScalerLicenceTypeEntry("WA", "Waste"));
    assertThat(repository.getScalerSummaryLicenceTypes("NONE")).isEmpty();
  }

  @Test
  void status_isTheViews_andAnUnknownOneIsDropped() {
    assertThat(repository.getScalerSummaryStatus("001B")).isEqualTo(ScalerLicenceStatus.VALID);
    assertThat(repository.getScalerSummaryStatus("0010")).isNull();
    assertThat(repository.getScalerSummaryStatus("NONE")).isNull();
  }

  @Test
  void address_mapsTheViewsColumns() {
    var address = repository.getScalerAddress("001B");

    assertThat(address.scalerLicenceNo()).isEqualTo("001B");
    assertThat(address.company()).isNull();
    assertThat(address.lastName()).isEqualTo("WENTZEL");
    assertThat(address.firstName()).isEqualTo("ANASTAS");
    assertThat(address.city()).isEqualTo("QUESNEL");
    assertThat(address.postalCode()).isEqualTo("V2J 1A1");
    assertThat(repository.getScalerAddress("NONE")).isNull();
  }

  // ------------------------------------------------------------------------- the edit form's load

  private void scalerTables() {
    String audit = "TIMESTAMP '2026-01-02 03:04:05', 'JSMITH', TIMESTAMP '2026-02-03 04:05:06', 'JDOE', 3";
    sql("INSERT INTO SCALER (SCALER_LICENCE_NO, CLIENT_NUMBER, ORG_UNIT_NO, ISSUED_DATE, EXPIRY_DATE,"
        + " OATH_TAKEN_IND, LICENCE_CANCELLED_DATE, ENTRY_TIMESTAMP, ENTRY_USERID, UPDATE_TIMESTAMP,"
        + " UPDATE_USERID, REVISION_COUNT) VALUES ('001B', '48273', 1826, DATE '2020-01-01', NULL, 'Y', NULL, "
        + audit + "), ('0010', '00000002', 1826, DATE '2021-01-01', NULL, 'N', NULL, " + audit + ")");
    sql("INSERT INTO SCALER_ASSIGNED_LIC_TYPE (SCALER_LICENCE_NO, SCALER_LICENCE_TYPE_CODE, ENTRY_USERID,"
        + " UPDATE_USERID) VALUES ('001B', 'SCS', 'JSMITH', 'JSMITH'), ('001B', 'ZZ', 'JSMITH', 'JSMITH')");
  }

  private void appointment(long id, String expiry) {
    sql("INSERT INTO SCALER_LICENCE_ATTRIBUTE (SCALER_LICENCE_ATTRIBUTE_ID, SCALER_LICENCE_NO,"
        + " SCALER_APPOINTMENT_TYPE, SCALE_GRADING_SYSTEM_CODE, PROVINCE_WIDE_IND, ISSUED_DATE, EXPIRY_DATE,"
        + " ENTRY_USERID, UPDATE_USERID, REVISION_COUNT) VALUES (" + id + ", '001B', 'FORS', 'BC', 'Y',"
        + " DATE '2020-01-01', " + expiry + ", 'JSMITH', 'JSMITH', 0)");
  }

  @Test
  void scaler_readsTheRowAndItsLicenceTypes_droppingAnUnknownCode() {
    scalerTables();

    Scaler scaler = repository.getScaler("001B");

    assertThat(scaler.scalerLicenceNo()).isEqualTo("001B");
    assertThat(scaler.clientNumber()).isEqualTo("00048273");
    assertThat(scaler.orgUnitNo()).isEqualTo(1826L);
    assertThat(scaler.oathTakenInd()).isEqualTo(YesNo.Y);
    assertThat(scaler.licenceTypes()).containsExactly(ScalerLicenceType.SCS);
    assertThat(scaler.entryUserid()).isEqualTo("JSMITH");
    assertThat(scaler.updateUserid()).isEqualTo("JDOE");
    assertThat(scaler.revisionCount()).isEqualTo(3L);
    // As getOffsetDateTimeNullable read it: the wall clock in the JVM's zone, expressed in UTC.
    assertThat(scaler.entryTimestamp()).isEqualTo(LocalDateTime.of(2026, 1, 2, 3, 4, 5)
        .atZone(ZoneId.systemDefault()).toInstant().atOffset(ZoneOffset.UTC));
  }

  /** select_rec matches on =, not LIKE: a wildcard finds no scaler. */
  @Test
  void scaler_isAnExactMatch() {
    scalerTables();

    assertThat(repository.getScaler("00%")).isNull();
    assertThat(repository.getScaler("NONE")).isNull();
  }

  /** search_recs orders appointments by expiry date descending, Oracle's DESC putting no expiry first. */
  @Test
  void scaler_takesTheFirstAppointment_noExpiryFirst_thenTheLatest_andNoExam() {
    scalerTables();
    appointment(1, "DATE '2021-01-01'");
    appointment(2, "DATE '2030-01-01'");
    sql("INSERT INTO SCALER_TRAINING (SCALER_LICENCE_NO, SCALER_TRAINING_CLASS_CODE, SCALER_TRAINING_TYPE_ID,"
        + " ENTRY_USERID, UPDATE_USERID) VALUES ('001B', 'EXAM', '2', 'JSMITH', 'JSMITH')");

    Scaler withDates = repository.getScaler("001B");
    assertThat(withDates.appointment().scalerLicenceAttributeId()).isEqualTo(2L);
    assertThat(withDates.appointment().provinceWideInd()).isEqualTo(YesNo.Y);
    // Legacy: the appointment wins, so the exam is not read.
    assertThat(withDates.exam()).isNull();

    appointment(3, "NULL");
    assertThat(repository.getScaler("001B").appointment().scalerLicenceAttributeId()).isEqualTo(3L);
  }

  @Test
  void scaler_readsTheExam_whenThereIsNoAppointment() {
    scalerTables();
    sql("INSERT INTO SCALER_TRAINING (SCALER_LICENCE_NO, SCALER_TRAINING_CLASS_CODE, SCALER_TRAINING_TYPE_ID,"
        + " COMPLETION_DATE, ENTRY_USERID, UPDATE_USERID) VALUES ('001B', 'EXAM', '2', DATE '2025-05-05',"
        + " 'JSMITH', 'JSMITH')");

    Scaler scaler = repository.getScaler("001B");

    assertThat(scaler.appointment()).isNull();
    assertThat(scaler.exam().scalerTrainingClassCode()).isEqualTo("EXAM");
    assertThat(scaler.exam().scalerTrainingTypeId()).isEqualTo("2");
    assertThat(scaler.exam().completionDate()).isEqualTo(LocalDate.of(2025, 5, 5));
  }

  /**
   * Why the reads are projections: the packages still write over JDBC in the same transaction, and a read
   * after such a write must see it. A managed entity read first would be handed back unchanged.
   */
  @Test
  void scaler_seesAWriteMadeOutsideJpaInTheSameTransaction() {
    scalerTables();
    assertThat(repository.getScaler("001B").oathTakenInd()).isEqualTo(YesNo.Y);

    sql("UPDATE SCALER SET OATH_TAKEN_IND = 'N', REVISION_COUNT = 4 WHERE SCALER_LICENCE_NO = '001B'");

    Scaler after = repository.getScaler("001B");
    assertThat(after.oathTakenInd()).isEqualTo(YesNo.N);
    assertThat(after.revisionCount()).isEqualTo(4L);
  }
}
