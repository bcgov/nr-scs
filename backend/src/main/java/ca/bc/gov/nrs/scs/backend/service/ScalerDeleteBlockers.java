package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.domain.checkscale.ScalerCheckScaleFilter;
import ca.bc.gov.nrs.scs.backend.repository.CheckScaleRepository;
import ca.bc.gov.nrs.scs.backend.repository.PerformanceRemarkRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerAppointmentRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerAuthorizationRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerExamRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRiskRatingRepository;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * What stops a scaler being deleted, in words a user can act on — nr-cbr's site delete pattern
 * ({@code SiteService.delete}): check first, and refuse naming what is in the way, rather than let the
 * database refuse with {@code ORA-02292}, which says nothing a user can act on.
 *
 * <p>The delete clears the scaler's own sub-records — its assigned licence types, its first appointment
 * and its first exam / upgrade (legacy {@code ScalerDelegate.deleteScaler}) — so a second appointment or
 * exam blocks it, as does every SCS record that refers to the scaler:
 * <ul>
 *   <li>scaler authorizations ({@code SCALER_AUTHORIZATION});</li>
 *   <li>check scales, as the original or the check scaler, and summary check scales
 *       ({@code CHECK_SCALE});</li>
 *   <li>performance remarks ({@code SCALER_PERFORMANCE_REMARK});</li>
 *   <li>risk assessments ({@code RISK_QUESTIONNAIRE}).</li>
 * </ul>
 *
 * <p>Each is read through the list its scaler tab shows, so what blocks the delete is what the user can
 * go and look at. Other systems' tables also refer to {@code SCALER} (log tallies, weigh slips, scale
 * summaries, the scale site arrival ledger, HBS); SCS cannot read those, so they are left to the foreign
 * key, which stays the backstop for everything ({@code ScalerService.deleteScaler}).
 */
@Component
public class ScalerDeleteBlockers {

  private final ScalerAuthorizationRepository authorizations;
  private final CheckScaleRepository checkScales;
  private final PerformanceRemarkRepository performanceRemarks;
  private final ScalerRiskRatingRepository riskRatings;
  private final ScalerAppointmentRepository appointments;
  private final ScalerExamRepository exams;

  public ScalerDeleteBlockers(
      ScalerAuthorizationRepository authorizations,
      CheckScaleRepository checkScales,
      PerformanceRemarkRepository performanceRemarks,
      ScalerRiskRatingRepository riskRatings,
      ScalerAppointmentRepository appointments,
      ScalerExamRepository exams) {
    this.authorizations = authorizations;
    this.checkScales = checkScales;
    this.performanceRemarks = performanceRemarks;
    this.riskRatings = riskRatings;
    this.appointments = appointments;
    this.exams = exams;
  }

  /** Said once, after the list, when a second appointment or exam is among what blocks the delete. */
  static final String ONE_OF_EACH_NOTE = "Only one appointment and one exam are removed with a scaler.";

  /**
   * Why this scaler cannot be deleted, as the 409 says it — "Scaler 0001 has 4 authorizations and
   * 2 appointments and cannot be deleted.", followed by {@link #ONE_OF_EACH_NOTE} when a second
   * appointment or exam is in the way — or empty when nothing blocks the delete.
   */
  public Optional<String> refusal(String scalerLicenceNo) {
    List<String> blocking = of(scalerLicenceNo);
    if (blocking.isEmpty()) {
      return Optional.empty();
    }
    String sentence = "Scaler " + scalerLicenceNo + " has " + joined(blocking) + " and cannot be deleted.";
    boolean extraAppointmentOrExam = blocking.stream()
        .anyMatch(phrase -> phrase.endsWith(" appointments") || phrase.endsWith(" exams / upgrades"));
    return Optional.of(extraAppointmentOrExam ? sentence + " " + ONE_OF_EACH_NOTE : sentence);
  }

  /**
   * What blocks deleting this scaler, each as a counted phrase ("2 authorizations"), in tab order.
   * Empty when nothing does.
   */
  List<String> of(String scalerLicenceNo) {
    List<String> blocking = new ArrayList<>();
    add(blocking, authorizations.listScalerAuthorizationsByLicence(scalerLicenceNo).size(),
        "authorization", "authorizations");
    // Both tabs read CHECK_SCALE; a record listed on both is counted once, on Check Scales.
    Set<Long> checkScaleIds = new HashSet<>();
    checkScales.searchScalerCheckScaleSummaries(ScalerCheckScaleFilter.ALL, scalerLicenceNo)
        .forEach(row -> checkScaleIds.add(row.checkScaleId()));
    add(blocking, checkScaleIds.size(), "check scale", "check scales");
    long summaryOnly = checkScales.searchScalerSummaryCheckScales(scalerLicenceNo).stream()
        .filter(row -> !checkScaleIds.contains(row.checkScaleId()))
        .count();
    add(blocking, (int) summaryOnly, "summary check scale", "summary check scales");
    add(blocking, performanceRemarks.findByScalerLicenceNo(scalerLicenceNo).size(),
        "performance remark", "performance remarks");
    add(blocking, riskRatings.getScalerRiskRatings(scalerLicenceNo).size(),
        "risk assessment", "risk assessments");

    // The delete removes one appointment and one exam with the scaler; more than one of either stays.
    int appointmentCount = appointments.findByScalerLicenceNo(scalerLicenceNo).size();
    if (appointmentCount > 1) {
      blocking.add(appointmentCount + " appointments");
    }
    int examCount = exams.findByScalerLicenceNo(scalerLicenceNo).size();
    if (examCount > 1) {
      blocking.add(examCount + " exams / upgrades");
    }
    return blocking;
  }

  /** "a", "a and b", "a, b and c". */
  static String joined(List<String> phrases) {
    if (phrases.size() <= 1) {
      return String.join("", phrases);
    }
    return String.join(", ", phrases.subList(0, phrases.size() - 1))
        + " and " + phrases.get(phrases.size() - 1);
  }

  private static void add(List<String> blocking, int count, String one, String many) {
    if (count > 0) {
      blocking.add(count + " " + (count == 1 ? one : many));
    }
  }
}
