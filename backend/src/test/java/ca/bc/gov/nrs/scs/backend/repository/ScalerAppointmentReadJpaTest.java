package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

/**
 * The Appointments tab's JPA reads against H2, each held to the package call it ports
 * ({@code scs_scaler_licence_attribt_pkg.search_recs} / {@code select_rec}; {@link ScalerAppointmentReadRepository}).
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerAppointmentReadRepository.class)
class ScalerAppointmentReadJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScalerAppointmentReadRepository repository;

  private void appointment(long id, String licence, String expiry) {
    em.getEntityManager().createNativeQuery("INSERT INTO SCALER_LICENCE_ATTRIBUTE (SCALER_LICENCE_ATTRIBUTE_ID,"
        + " SCALER_LICENCE_NO, SCALER_APPOINTMENT_TYPE, SCALE_GRADING_SYSTEM_CODE, ORG_UNIT_NO, PROVINCE_WIDE_IND,"
        + " ISSUED_DATE, EXPIRY_DATE, CANCELLATION_DATE, CANCELLATION_REASON_TXT, ENTRY_TIMESTAMP, ENTRY_USERID,"
        + " UPDATE_TIMESTAMP, UPDATE_USERID, REVISION_COUNT) VALUES (" + id + ", '" + licence + "', 'FORS', 'BC',"
        + " 1826, 'Y', DATE '2020-01-01', " + expiry + ", DATE '2024-02-02', 'Retired',"
        + " TIMESTAMP '2026-01-02 03:04:05', 'JSMITH', TIMESTAMP '2026-02-03 04:05:06', 'JDOE', 3)")
        .executeUpdate();
  }

  @BeforeEach
  void rows() {
    appointment(1, "001B", "DATE '2021-01-01'");
    appointment(2, "001B", "DATE '2030-01-01'");
    appointment(3, "001B", "NULL");
    appointment(4, "0010", "DATE '2025-01-01'");
  }

  private static List<Long> ids(List<ScalerAppointmentRecord> rows) {
    return rows.stream().map(ScalerAppointmentRecord::scalerLicenceAttributeId).toList();
  }

  /** ORDER BY expiry_date desc: Oracle's DESC puts no expiry first, then the latest. */
  @Test
  void search_isTheWholeList_byExpiryDescending_noExpiryFirst() {
    assertThat(ids(repository.findByScalerLicenceNo("001B"))).containsExactly(3L, 2L, 1L);
    assertThat(repository.findByScalerLicenceNo("NONE")).isEmpty();
  }

  /** The licence criterion is a LIKE: "_" is any one character. */
  @Test
  void search_matchesTheLicenceWithLike() {
    assertThat(ids(repository.findByScalerLicenceNo("001_"))).containsExactly(3L, 2L, 4L, 1L);
  }

  /** A null criterion filters nothing (col LIKE NVL(p, col)). */
  @Test
  void search_aNullLicenceFiltersNothing() {
    assertThat(ids(repository.findByScalerLicenceNo(null))).containsExactly(3L, 2L, 4L, 1L);
  }

  @Test
  void findById_isAnExactMatch_andMapsAsTheJdbcMapperDid() {
    ScalerAppointmentRecord a = repository.findById(2L);

    assertThat(a.scalerLicenceAttributeId()).isEqualTo(2L);
    assertThat(a.scalerLicenceNo()).isEqualTo("001B");
    assertThat(a.scalerAppointmentType()).isEqualTo("FORS");
    assertThat(a.scaleGradingSystemCode()).isEqualTo("BC");
    assertThat(a.orgUnitNo()).isEqualTo(1826L);
    assertThat(a.provinceWideInd()).isEqualTo(YesNo.Y);
    assertThat(a.issuedDate()).isEqualTo(LocalDate.of(2020, 1, 1));
    assertThat(a.expiryDate()).isEqualTo(LocalDate.of(2030, 1, 1));
    assertThat(a.cancellationDate()).isEqualTo(LocalDate.of(2024, 2, 2));
    assertThat(a.cancellationReasonTxt()).isEqualTo("Retired");
    assertThat(a.entryUserid()).isEqualTo("JSMITH");
    assertThat(a.updateUserid()).isEqualTo("JDOE");
    assertThat(a.revisionCount()).isEqualTo(3L);
    // getOffsetDateTimeNullable: the wall clock in the JVM's zone, expressed in UTC.
    assertThat(a.entryTimestamp()).isEqualTo(LocalDateTime.of(2026, 1, 2, 3, 4, 5)
        .atZone(ZoneId.systemDefault()).toInstant().atOffset(ZoneOffset.UTC));
    assertThat(a.updateTimestamp()).isEqualTo(LocalDateTime.of(2026, 2, 3, 4, 5, 6)
        .atZone(ZoneId.systemDefault()).toInstant().atOffset(ZoneOffset.UTC));

    assertThat(repository.findById(99L)).isNull();
    assertThat(repository.findById(null)).isNull();
  }
}
