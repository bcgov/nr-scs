package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.scaler.Scaler;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceType;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * The Summary tab's writes delegate to the JPA port ({@link ScalerWriteRepository}, pinned against H2 in
 * {@code ScalerWriteJpaTest}); the package is no longer called for them.
 */
class ScalerRepositoryTest {

  private static final LocalDate ISSUED = LocalDate.of(2025, 1, 15);

  private final JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
  private final ScalerReadRepository reads = mock(ScalerReadRepository.class);
  private final ScalerWriteRepository writes = mock(ScalerWriteRepository.class);
  private final ScalerRepository repository = new ScalerRepository(jdbcTemplate, reads, writes);

  private static ScalerUpdateCommand updateCommand(List<ScalerLicenceType> types) {
    return new ScalerUpdateCommand(
        "1234", "12345678", 1234L, ISSUED, LocalDate.of(2027, 12, 31), YesNo.Y,
        false, null, types, null, null);
  }

  /**
   * AC 11/12 pin: the general update carries the PERSISTED licence cancelled date forward — never a
   * request value — then reconciles licence types: a checked one absent is added, an unchecked one
   * present is removed.
   */
  @Test
  void updateScaler_carriesPersistedCancelledDateForward_andReconcilesLicenceTypes() {
    LocalDate persisted = LocalDate.of(2026, 6, 1);
    ScalerUpdateCommand cmd = updateCommand(List.of(ScalerLicenceType.SCS));
    when(writes.assignedLicTypeExists("1234", "SCS")).thenReturn(false);
    when(writes.assignedLicTypeExists("1234", "WA")).thenReturn(true);

    repository.updateScaler(cmd, persisted);

    var order = inOrder(writes);
    order.verify(writes).updateScaler(cmd, persisted);
    order.verify(writes).insertAssignedLicType("1234", "SCS");
    order.verify(writes).deleteAssignedLicType("1234", "WA");
    verifyNoInteractions(jdbcTemplate);
  }

  @Test
  void updateScaler_leavesLicenceTypesAlreadyAsChecked() {
    when(writes.assignedLicTypeExists("1234", "SCS")).thenReturn(true);
    when(writes.assignedLicTypeExists("1234", "WA")).thenReturn(false);

    repository.updateScaler(updateCommand(List.of(ScalerLicenceType.SCS)), null);

    verify(writes, never()).insertAssignedLicType(anyString(), anyString());
    verify(writes, never()).deleteAssignedLicType(anyString(), anyString());
  }

  @Test
  void updateLicenceCancelledDate_updatesThenReReads_orIsNullForNoScaler() {
    Scaler scaler = mock(Scaler.class);
    when(writes.updateLicenceCancelledDate("1234", ISSUED)).thenReturn(1);
    when(reads.getScaler("1234")).thenReturn(scaler);

    assertThat(repository.updateLicenceCancelledDate("1234", ISSUED)).isSameAs(scaler);

    when(writes.updateLicenceCancelledDate("9999", ISSUED)).thenReturn(0);
    assertThat(repository.updateLicenceCancelledDate("9999", ISSUED)).isNull();
    verify(reads, never()).getScaler("9999");
    verifyNoInteractions(jdbcTemplate);
  }
}
