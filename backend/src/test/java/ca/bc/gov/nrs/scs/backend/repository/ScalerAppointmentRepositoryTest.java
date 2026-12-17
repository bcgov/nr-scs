package ca.bc.gov.nrs.scs.backend.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentCommand;
import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.UncategorizedSQLException;

/**
 * The Appointments tab's data access delegates to the JPA ports: reads ({@code ScalerAppointmentReadJpaTest})
 * and writes ({@code ScalerWriteJpaTest}).
 */
class ScalerAppointmentRepositoryTest {

  private final ScalerAppointmentReadRepository reads = mock(ScalerAppointmentReadRepository.class);
  private final ScalerWriteRepository writes = mock(ScalerWriteRepository.class);
  private final ScalerAppointmentRepository repository = new ScalerAppointmentRepository(reads, writes);

  private static final ScalerAppointmentRecord APPOINTMENT = new ScalerAppointmentRecord(5001L, "1234", "O",
      "BC", 10L, YesNo.Y, null, null, null, null, null, null, null, null, null);
  private static final ScalerAppointmentCommand COMMAND = new ScalerAppointmentCommand(
      "O", "BC", 10L, YesNo.Y, LocalDate.of(2025, 1, 15), LocalDate.of(2026, 1, 15), null, null);

  @Test
  void reads_delegateToTheJpaPort() {
    when(reads.findByScalerLicenceNo("1234")).thenReturn(List.of(APPOINTMENT));
    when(reads.findById(5001L)).thenReturn(APPOINTMENT);

    assertEquals(List.of(APPOINTMENT), repository.findByScalerLicenceNo("1234"));
    assertEquals(APPOINTMENT, repository.findById(5001L));
  }

  @Test
  void insert_returnsTheRowOfTheAssignedId() {
    when(writes.insertAppointment("1234", COMMAND)).thenReturn(5001L);
    when(reads.findById(5001L)).thenReturn(APPOINTMENT);

    assertEquals(APPOINTMENT, repository.insert("1234", COMMAND));
  }

  @Test
  void update_returnsTheReselectedRow_orFailsWhenThereIsNone() {
    when(reads.findById(5001L)).thenReturn(APPOINTMENT);

    assertEquals(APPOINTMENT, repository.update("1234", 5001L, COMMAND));
    verify(writes).updateAppointment("1234", 5001L, COMMAND);
    assertThrows(UncategorizedSQLException.class, () -> repository.update("1234", 9L, COMMAND));
  }

  @Test
  void delete_delegates() {
    repository.delete(5001L);

    verify(writes).deleteAppointment(5001L);
  }
}
