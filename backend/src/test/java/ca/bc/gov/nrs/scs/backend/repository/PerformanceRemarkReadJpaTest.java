package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkRecord;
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
 * The Performance Remarks tab's JPA reads against H2, each held to the package call it ports
 * ({@code scs_scaler_performanc_rmrk_pkg.search_recs} / {@code select_rec};
 * {@link PerformanceRemarkReadRepository}).
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(PerformanceRemarkReadRepository.class)
class PerformanceRemarkReadJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private PerformanceRemarkReadRepository repository;

  private void remark(long id, String licence, String logged) {
    em.getEntityManager().createNativeQuery("INSERT INTO SCALER_PERFORMANCE_REMARK (SCALER_PERFORMANCE_REMARK_ID,"
        + " SCALER_LICENCE_NO, LOGGED_TIMESTAMP, LOGGED_USERID, PERFORMANCE_REMARK_DESC,"
        + " SCALER_PERFORMANCE_ACTN_CODE, SCALER_PERFORMANCE_OUTCM_CODE, OUTCOME_DESC, SUSPEND_START_DATE,"
        + " CHECK_SCALE_ID, SUSPEND_END_DATE, ENTRY_TIMESTAMP, ENTRY_USERID, UPDATE_TIMESTAMP, UPDATE_USERID,"
        + " REVISION_COUNT) VALUES (" + id + ", '" + licence + "', TIMESTAMP '" + logged + "', 'JSMITH',"
        + " 'Late submission', 'WARN', 'SUSP', 'Suspended', DATE '2025-02-01', 77, DATE '2025-03-01',"
        + " TIMESTAMP '2026-01-02 03:04:05', 'JSMITH', TIMESTAMP '2026-02-03 04:05:06', 'JDOE', 4)")
        .executeUpdate();
  }

  @BeforeEach
  void rows() {
    remark(10, "001B", "2025-01-10 09:00:00");
    remark(12, "001B", "2025-01-10 15:00:00");
    remark(11, "001B", "2025-01-10 15:00:00");
    remark(13, "001B", "2024-12-01 08:00:00");
    remark(20, "0010", "2025-06-01 08:00:00");
  }

  private static List<Long> ids(List<PerformanceRemarkRecord> rows) {
    return rows.stream().map(PerformanceRemarkRecord::scalerPerformanceRemarkId).toList();
  }

  /**
   * ORDER BY logged_timestamp desc, scaler_performance_remark_id: by the logged date and time (two remarks
   * on one day are ordered by their time), latest first, then by id ascending.
   */
  @Test
  void search_isTheWholeList_latestLoggedFirst_byTimeOfDay_thenById() {
    assertThat(ids(repository.findByScalerLicenceNo("001B"))).containsExactly(11L, 12L, 10L, 13L);
    assertThat(repository.findByScalerLicenceNo("NONE")).isEmpty();
  }

  @Test
  void search_matchesTheLicenceWithLike_andANullLicenceFiltersNothing() {
    assertThat(ids(repository.findByScalerLicenceNo("00%"))).containsExactly(20L, 11L, 12L, 10L, 13L);
    assertThat(ids(repository.findByScalerLicenceNo(null))).containsExactly(20L, 11L, 12L, 10L, 13L);
  }

  /** The JDBC mapper read logged_timestamp with getLocalDateNullable: its date only. */
  @Test
  void findById_isAnExactMatch_andMapsAsTheJdbcMapperDid() {
    PerformanceRemarkRecord r = repository.findById(12L);

    assertThat(r.scalerPerformanceRemarkId()).isEqualTo(12L);
    assertThat(r.scalerLicenceNo()).isEqualTo("001B");
    assertThat(r.loggedTimestamp()).isEqualTo(LocalDate.of(2025, 1, 10));
    assertThat(r.loggedUserid()).isEqualTo("JSMITH");
    assertThat(r.performanceRemarkDesc()).isEqualTo("Late submission");
    assertThat(r.scalerPerformanceActnCode()).isEqualTo("WARN");
    assertThat(r.scalerPerformanceOutcmCode()).isEqualTo("SUSP");
    assertThat(r.outcomeDesc()).isEqualTo("Suspended");
    assertThat(r.suspendStartDate()).isEqualTo(LocalDate.of(2025, 2, 1));
    assertThat(r.checkScaleId()).isEqualTo(77L);
    assertThat(r.suspendEndDate()).isEqualTo(LocalDate.of(2025, 3, 1));
    assertThat(r.updateUserid()).isEqualTo("JDOE");
    assertThat(r.revisionCount()).isEqualTo(4L);
    assertThat(r.updateTimestamp()).isEqualTo(LocalDateTime.of(2026, 2, 3, 4, 5, 6)
        .atZone(ZoneId.systemDefault()).toInstant().atOffset(ZoneOffset.UTC));

    assertThat(repository.findById(99L)).isNull();
    assertThat(repository.findById(null)).isNull();
  }
}
