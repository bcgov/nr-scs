package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord;
import ca.bc.gov.nrs.scs.backend.domain.authorization.ScalerAuthorizationListEntry;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.CheckScaleSummary;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.ScalerCheckScaleFilter;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.SummaryCheckScaleEntry;
import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkRecord;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskRatingSummary;
import ca.bc.gov.nrs.scs.backend.repository.CheckScaleRepository;
import ca.bc.gov.nrs.scs.backend.repository.PerformanceRemarkRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerAppointmentRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerAuthorizationRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerExamRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRiskRatingRepository;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/** What stops a scaler being deleted, named as the refusal names it (nr-cbr's site delete pattern). */
@ExtendWith(MockitoExtension.class)
class ScalerDeleteBlockersTest {

  private static final String LICENCE = "120Y";

  @Mock private ScalerAuthorizationRepository authorizations;
  @Mock private CheckScaleRepository checkScales;
  @Mock private PerformanceRemarkRepository performanceRemarks;
  @Mock private ScalerRiskRatingRepository riskRatings;
  @Mock private ScalerAppointmentRepository appointments;
  @Mock private ScalerExamRepository exams;

  private ScalerDeleteBlockers blockers;

  @BeforeEach
  void setUp() {
    blockers = new ScalerDeleteBlockers(
        authorizations, checkScales, performanceRemarks, riskRatings, appointments, exams);
  }

  private static <T> List<T> rows(Class<T> type, int count) {
    return IntStream.range(0, count).mapToObj(i -> mock(type)).toList();
  }

  private static CheckScaleSummary checkScale(long id) {
    CheckScaleSummary row = mock(CheckScaleSummary.class);
    when(row.checkScaleId()).thenReturn(id);
    return row;
  }

  private static SummaryCheckScaleEntry summaryCheckScale(long id) {
    SummaryCheckScaleEntry row = mock(SummaryCheckScaleEntry.class);
    when(row.checkScaleId()).thenReturn(id);
    return row;
  }

  @Test
  void nothingBlocks_aScalerWithOneAppointmentAndOneExam() {
    when(appointments.findByScalerLicenceNo(LICENCE)).thenReturn(rows(ScalerAppointmentRecord.class, 1));
    when(exams.findByScalerLicenceNo(LICENCE)).thenReturn(rows(ScalerExamRecord.class, 1));

    assertThat(blockers.of(LICENCE)).isEmpty();
  }

  @Test
  void everyKindOfRecord_isCountedAndNamed_inTabOrder() {
    when(authorizations.listScalerAuthorizationsByLicence(LICENCE))
        .thenReturn(rows(ScalerAuthorizationListEntry.class, 2));
    List<CheckScaleSummary> detailRows = List.of(checkScale(1));
    List<SummaryCheckScaleEntry> summaryRows = List.of(summaryCheckScale(7), summaryCheckScale(8));
    when(checkScales.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, LICENCE))
        .thenReturn(detailRows);
    when(checkScales.searchScalerSummaryCheckScales(LICENCE)).thenReturn(summaryRows);
    when(performanceRemarks.findByScalerLicenceNo(LICENCE))
        .thenReturn(rows(PerformanceRemarkRecord.class, 1));
    when(riskRatings.getScalerRiskRatings(LICENCE)).thenReturn(rows(ScalerRiskRatingSummary.class, 3));
    when(appointments.findByScalerLicenceNo(LICENCE)).thenReturn(rows(ScalerAppointmentRecord.class, 2));
    when(exams.findByScalerLicenceNo(LICENCE)).thenReturn(rows(ScalerExamRecord.class, 3));

    assertThat(blockers.of(LICENCE)).containsExactly(
        "2 authorizations",
        "1 check scale",
        "2 summary check scales",
        "1 performance remark",
        "3 risk assessments",
        "2 appointments",
        "3 exams / upgrades");
  }

  @Test
  void refusal_isOneSentence_withNoNote_whenNoAppointmentOrExamBlocks() {
    when(authorizations.listScalerAuthorizationsByLicence(LICENCE))
        .thenReturn(rows(ScalerAuthorizationListEntry.class, 4));
    when(performanceRemarks.findByScalerLicenceNo(LICENCE))
        .thenReturn(rows(PerformanceRemarkRecord.class, 1));

    assertThat(blockers.refusal(LICENCE)).contains(
        "Scaler 120Y has 4 authorizations and 1 performance remark and cannot be deleted.");
  }

  /** The note about one appointment and one exam is said once, after the list, not per item. */
  @Test
  void refusal_addsTheNoteOnce_whenAnExtraAppointmentOrExamBlocks() {
    when(authorizations.listScalerAuthorizationsByLicence(LICENCE))
        .thenReturn(rows(ScalerAuthorizationListEntry.class, 4));
    when(appointments.findByScalerLicenceNo(LICENCE)).thenReturn(rows(ScalerAppointmentRecord.class, 2));
    when(exams.findByScalerLicenceNo(LICENCE)).thenReturn(rows(ScalerExamRecord.class, 2));

    assertThat(blockers.refusal(LICENCE)).contains(
        "Scaler 120Y has 4 authorizations, 2 appointments and 2 exams / upgrades and cannot be deleted. "
            + "Only one appointment and one exam are removed with a scaler.");
  }

  @Test
  void refusal_isEmpty_whenNothingBlocks() {
    assertThat(blockers.refusal(LICENCE)).isEmpty();
  }

  /** Both tabs read CHECK_SCALE: a record listed on both counts once, on Check Scales. */
  @Test
  void aCheckScaleOnBothLists_isCountedOnce() {
    List<CheckScaleSummary> detailRows = List.of(checkScale(1), checkScale(2));
    List<SummaryCheckScaleEntry> summaryRows = List.of(summaryCheckScale(2));
    when(checkScales.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, LICENCE))
        .thenReturn(detailRows);
    when(checkScales.searchScalerSummaryCheckScales(LICENCE)).thenReturn(summaryRows);

    assertThat(blockers.of(LICENCE)).containsExactly("2 check scales");
  }

  @Test
  void joined_readsAsASentence() {
    assertThat(ScalerDeleteBlockers.joined(List.of("1 a"))).isEqualTo("1 a");
    assertThat(ScalerDeleteBlockers.joined(List.of("1 a", "2 b"))).isEqualTo("1 a and 2 b");
    assertThat(ScalerDeleteBlockers.joined(List.of("1 a", "2 b", "3 c"))).isEqualTo("1 a, 2 b and 3 c");
  }
}
