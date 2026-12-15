package ca.bc.gov.nrs.scs.backend.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.UncategorizedSQLException;

/**
 * The Exams / Upgrades tab's data access delegates to the JPA ports: reads ({@code ScalerExamReadJpaTest})
 * and writes ({@code ScalerWriteJpaTest}).
 */
class ScalerExamRepositoryTest {

  private static final LocalDate COMPLETED = LocalDate.of(2025, 1, 15);
  private static final ScalerExamRecord EXAM =
      new ScalerExamRecord("1234", "EXAM", "2", COMPLETED, null, null, null, null, 0L);

  private final ScalerExamReadRepository reads = mock(ScalerExamReadRepository.class);
  private final ScalerWriteRepository writes = mock(ScalerWriteRepository.class);
  private final ScalerExamRepository repository = new ScalerExamRepository(reads, writes);

  @Test
  void reads_delegateToTheJpaPort() {
    when(reads.findByScalerLicenceNo("1234")).thenReturn(List.of(EXAM));
    when(reads.findById("1234", "EXAM", "2")).thenReturn(EXAM);

    assertEquals(List.of(EXAM), repository.findByScalerLicenceNo("1234"));
    assertEquals(EXAM, repository.findById("1234", "EXAM", "2"));
  }

  @Test
  void insert_writesThenReselects() {
    when(reads.findById("1234", "EXAM", "2")).thenReturn(EXAM);

    assertEquals(EXAM, repository.insert("1234", "EXAM", "2", COMPLETED));
    var order = inOrder(writes, reads);
    order.verify(writes).insertTraining("1234", "EXAM", "2", COMPLETED);
    order.verify(reads).findById("1234", "EXAM", "2");
  }

  @Test
  void update_writesThenReselects_orFailsWhenThereIsNone() {
    when(reads.findById("1234", "EXAM", "2")).thenReturn(EXAM);

    assertEquals(EXAM, repository.update("1234", "EXAM", "2", COMPLETED));
    verify(writes).updateTraining("1234", "EXAM", "2", COMPLETED);
    assertThrows(UncategorizedSQLException.class, () -> repository.update("1234", "EXAM", "9", COMPLETED));
  }

  @Test
  void delete_delegates() {
    repository.delete("1234", "EXAM", "2");

    verify(writes).deleteTraining("1234", "EXAM", "2");
  }
}
