package ca.bc.gov.nrs.scs.backend.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.checkscale.CheckScaleParams;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.CheckScaleSummary;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.LogTallyDetailSummary;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.ScalerCheckScaleFilter;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.SummaryCheckScaleEntry;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.SummaryCheckScaleSpgRowCommand;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

// Sonar S5976 suggests collapsing the three null/empty/whitespace cases into a parameterized test,
// but junit-jupiter-params isn't on this project's test classpath — adding a dependency for a
// stylistic recommendation isn't worth the maintenance cost.
@SuppressWarnings("java:S5976")
@DisplayName("CheckScale Repository Unit Tests")
@ExtendWith(MockitoExtension.class)
class CheckScaleRepositoryTest {

  @Mock JdbcTemplate jdbcTemplate;

  @Mock CheckScaleSummaryReadRepository reads;
  @Mock CheckScaleWriteRepository writes;

  private CheckScaleRepository repository;

  @BeforeEach
  void setUp() {
    repository = new CheckScaleRepository(jdbcTemplate, reads, writes);
  }

  /** The scaler tabs' lists are the JPA port's (CheckScaleSummaryReadJpaTest); no package call. */
  @Test
  void scalerCheckScaleLists_delegateToTheJpaPort() {
    CheckScaleSummary summary = new CheckScaleSummary(
        1L, null, "1234", null, null, null, null, null, null, null, null, null, null, null, null, null);
    SummaryCheckScaleEntry entry = new SummaryCheckScaleEntry(
        2L, null, "1234", null, null, null, null, null, null, null, null, null, null);
    when(reads.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, "1234")).thenReturn(List.of(summary));
    when(reads.searchScalerSummaryCheckScales("1234")).thenReturn(List.of(entry));

    assertEquals(List.of(summary), repository.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, "1234"));
    assertEquals(List.of(entry), repository.searchScalerSummaryCheckScales("1234"));
    verifyNoInteractions(jdbcTemplate);
  }

  @Test
  void getLogTallyDetailSummary_returnsEmpty_forNullDocNo() {
    List<LogTallyDetailSummary> details = repository.getLogTallyDetailSummary(null, 1);
    assertNotNull(details);
    assertTrue(details.isEmpty());
  }

  @Test
  void getLogTallyDetailSummary_returnsEmpty_forEmptyDocNo() {
    List<LogTallyDetailSummary> details = repository.getLogTallyDetailSummary("", 1);
    assertNotNull(details);
    assertTrue(details.isEmpty());
  }

  @Test
  void getLogTallyDetailSummary_returnsEmpty_forWhitespaceDocNo() {
    List<LogTallyDetailSummary> details = repository.getLogTallyDetailSummary("   ", 1);
    assertNotNull(details);
    assertTrue(details.isEmpty());
  }

  /** The writes are the JPA port's (CheckScaleWriteJpaTest); no package call. */
  @Test
  void writes_delegateToTheJpaPort() {
    CheckScaleParams params = mock(CheckScaleParams.class);
    SummaryCheckScaleSpgRowCommand row =
        new SummaryCheckScaleSpgRowCommand("FI", " ", "1", 1, 1.0, 1.0, 1, 1.0, 1.0);
    when(writes.insertCheckScale(params)).thenReturn(200L);
    when(writes.updateCheckScale(200L, params)).thenReturn(1);

    assertEquals(200L, repository.createCheckScale(params));
    assertEquals(200L, repository.updateCheckScale(200L, params));
    assertNull(repository.updateCheckScale(201L, params)); // no row: the re-select returned none
    repository.deleteCheckScale(200L);
    repository.insertSpgSummaryRow(200L, row);
    repository.deleteSpgSummaryRow(200L, "FI", " ", "1");

    verify(writes).deleteCheckScale(200L);
    verify(writes).insertSpgSummaryRow(200L, row);
    verify(writes).deleteSpgSummaryRow(200L, "FI", " ", "1");
    verifyNoInteractions(jdbcTemplate);
  }
}
