package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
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
 * The Exams / Upgrades tab's JPA reads against H2, each held to the package call it ports
 * ({@code scs_scaler_training_pkg.search_recs} / {@code select_rec}; {@link ScalerExamReadRepository}).
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(ScalerExamReadRepository.class)
class ScalerExamReadJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private ScalerExamReadRepository repository;

  private void exam(String licence, String classCode, String typeId) {
    em.getEntityManager().createNativeQuery("INSERT INTO SCALER_TRAINING (SCALER_LICENCE_NO,"
        + " SCALER_TRAINING_CLASS_CODE, SCALER_TRAINING_TYPE_ID, COMPLETION_DATE, ENTRY_TIMESTAMP, ENTRY_USERID,"
        + " UPDATE_TIMESTAMP, UPDATE_USERID, REVISION_COUNT) VALUES ('" + licence + "', '" + classCode + "', '"
        + typeId + "', DATE '2025-05-05', TIMESTAMP '2026-01-02 03:04:05', 'JSMITH',"
        + " TIMESTAMP '2026-02-03 04:05:06', 'JDOE', 2)").executeUpdate();
  }

  @BeforeEach
  void rows() {
    exam("001B", "EXAM", "2");
    exam("001B", "UPG", "3");
    exam("0010", "EXAM", "2");
  }

  private static List<String> keys(List<ScalerExamRecord> rows) {
    return rows.stream()
        .map(e -> e.scalerLicenceNo() + "/" + e.scalerTrainingClassCode() + "/" + e.scalerTrainingTypeId())
        .toList();
  }

  /** The package has no ORDER BY, so neither has the port: only the set of rows is the package's. */
  @Test
  void search_isTheWholeList_ofTheLicence() {
    assertThat(keys(repository.findByScalerLicenceNo("001B")))
        .containsExactlyInAnyOrder("001B/EXAM/2", "001B/UPG/3");
    assertThat(repository.findByScalerLicenceNo("NONE")).isEmpty();
  }

  @Test
  void search_matchesTheLicenceWithLike_andANullLicenceFiltersNothing() {
    assertThat(repository.findByScalerLicenceNo("00%")).hasSize(3);
    assertThat(repository.findByScalerLicenceNo("_01B")).hasSize(2);
    assertThat(repository.findByScalerLicenceNo(null)).hasSize(3);
  }

  /** select_rec matches its three key columns on =: a wildcard, or a null, finds nothing. */
  @Test
  void findById_isAnExactMatch_andMapsAsTheJdbcMapperDid() {
    ScalerExamRecord e = repository.findById("001B", "UPG", "3");

    assertThat(e.scalerLicenceNo()).isEqualTo("001B");
    assertThat(e.scalerTrainingClassCode()).isEqualTo("UPG");
    assertThat(e.scalerTrainingTypeId()).isEqualTo("3");
    assertThat(e.completionDate()).isEqualTo(LocalDate.of(2025, 5, 5));
    assertThat(e.entryUserid()).isEqualTo("JSMITH");
    assertThat(e.updateUserid()).isEqualTo("JDOE");
    assertThat(e.revisionCount()).isEqualTo(2L);
    assertThat(e.entryTimestamp()).isEqualTo(LocalDateTime.of(2026, 1, 2, 3, 4, 5)
        .atZone(ZoneId.systemDefault()).toInstant().atOffset(ZoneOffset.UTC));

    assertThat(repository.findById("001_", "UPG", "3")).isNull();
    assertThat(repository.findById("001B", "UPG", null)).isNull();
  }
}
