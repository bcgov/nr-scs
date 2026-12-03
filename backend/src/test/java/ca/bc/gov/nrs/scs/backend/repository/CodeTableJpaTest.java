package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.entity.code.CodeTable;
import ca.bc.gov.nrs.scs.backend.entity.code.CodeTableEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScaleSpeciesCodeEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScalerAppointmentTypeEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScalerTrainingTypeEntity;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

/**
 * The code-table queries against H2 (nr-cbr's approach). The schema is generated from the entities
 * ({@code ddl-auto=create-drop}, test only), so building it also checks every code-table mapping.
 * In Oracle these are THE's code tables.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(CodeTableRepository.class)
class CodeTableJpaTest {

  private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 2, 12, 0);

  @Autowired private TestEntityManager em;
  @Autowired private CodeTableRepository repository;

  @Test
  void findCurrent_keepsOnlyRowsInEffect_byDescription() {
    em.persist(new ScaleSpeciesCodeEntity("SP", "Spruce", NOW.minusYears(5), NOW.plusYears(5)));
    em.persist(new ScaleSpeciesCodeEntity("BA", "Balsam", NOW.minusYears(5), NOW.plusYears(5)));
    em.persist(new ScaleSpeciesCodeEntity("XX", "Expired", NOW.minusYears(5), NOW.minusDays(1)));
    em.persist(new ScaleSpeciesCodeEntity("FU", "Future", NOW.plusDays(1), NOW.plusYears(5)));
    em.persist(new ScaleSpeciesCodeEntity("ED", "Expires today", NOW.minusYears(5), NOW));
    em.flush();

    assertThat(repository.findCurrent(ScaleSpeciesCodeEntity.class, NOW))
        .extracting(CodeTableEntity::getCode)
        .containsExactly("BA", "ED", "SP");
  }

  @Test
  void findCurrent_treatsANullExpiryAsOpenEnded() {
    // SCALER_TRAINING_TYPE is the one table whose EXPIRY_DATE is nullable.
    em.persist(new ScalerTrainingTypeEntity("001", "EXAM", "Y", "Exam", NOW.minusYears(1), null));
    em.persist(new ScalerTrainingTypeEntity("002", "UPGD", "N", "Upgrade", NOW.minusYears(1), NOW.minusDays(1)));
    em.flush();

    assertThat(repository.findCurrent(ScalerTrainingTypeEntity.class, NOW))
        .extracting(ScalerTrainingTypeEntity::getCode, ScalerTrainingTypeEntity::getScalerTrainingClassCode)
        .containsExactly(org.assertj.core.groups.Tuple.tuple("001", "EXAM"));
  }

  @Test
  void findAllAppointmentTypes_includesExpiredOnes() {
    em.persist(new ScalerAppointmentTypeEntity("CHK", "Check", "N", NOW.minusYears(1), NOW.plusYears(1)));
    em.persist(new ScalerAppointmentTypeEntity("OLD", "Old", "Y", NOW.minusYears(3), NOW.minusYears(2)));
    em.flush();

    assertThat(repository.findAllAppointmentTypes())
        .extracting(ScalerAppointmentTypeEntity::getCode, ScalerAppointmentTypeEntity::getActingInd)
        .containsExactlyInAnyOrder(
            org.assertj.core.groups.Tuple.tuple("CHK", "N"), org.assertj.core.groups.Tuple.tuple("OLD", "Y"));
    assertThat(repository.findCurrent(ScalerAppointmentTypeEntity.class, NOW))
        .extracting(CodeTableEntity::getCode)
        .containsExactly("CHK");
  }

  @Test
  void everyStaticLovTable_isMappedAndQueryable() {
    for (CodeTable table : CodeTable.values()) {
      assertThat(repository.findCurrent(table.entity(), NOW)).as(table.tableKey()).isEmpty();
    }
  }
}
