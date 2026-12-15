package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkRecord;
import jakarta.persistence.Tuple;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The Performance Remarks tab's reads through JPA, a faithful port of
 * {@code scs_scaler_performanc_rmrk_pkg}'s {@code search_recs} and {@code select_rec} (table
 * {@code SCALER_PERFORMANCE_REMARK}, granted to {@code FSA_SCS_READ_WRITE_ROLE}).
 * {@link PerformanceRemarkRepository}'s reads delegate here; it writes through JPA too.
 */
@Repository
public class PerformanceRemarkReadRepository extends AbstractJpaReadRepository {

  private static final String SELECT = """
      SELECT r.scalerPerformanceRemarkId AS id, r.scalerLicenceNo AS licence,
             r.loggedTimestamp AS loggedTimestamp, r.loggedUserid AS loggedUserid,
             r.performanceRemarkDesc AS remark, r.scalerPerformanceActnCode AS actionCode,
             r.scalerPerformanceOutcmCode AS outcomeCode, r.outcomeDesc AS outcomeDesc,
             r.suspendStartDate AS suspendStartDate, r.checkScaleId AS checkScaleId,
             r.suspendEndDate AS suspendEndDate, r.entryTimestamp AS entryTimestamp,
             r.entryUserid AS entryUserid, r.updateTimestamp AS updateTimestamp,
             r.updateUserid AS updateUserid, r.revisionCount AS revisionCount
      FROM ScalerPerformanceRemarkEntity r""";

  /**
   * {@code search_recs} with only the licence given: every remark whose licence is {@code LIKE} it, in the
   * package's {@code ORDER BY logged_timestamp desc, scaler_performance_remark_id} — by the logged date
   * <em>and time</em>, latest first (Oracle's DESC: none first), then by id.
   */
  public List<PerformanceRemarkRecord> findByScalerLicenceNo(String scalerLicenceNo) {
    return query(SELECT, new Where().like("r.scalerLicenceNo", "licence", scalerLicenceNo),
        " ORDER BY r.loggedTimestamp DESC NULLS FIRST, r.scalerPerformanceRemarkId ASC NULLS LAST")
        .getResultList().stream().map(PerformanceRemarkReadRepository::map).toList();
  }

  /** {@code select_rec}: the remark whose id {@code =} the one given, or null. */
  public PerformanceRemarkRecord findById(Long scalerPerformanceRemarkId) {
    if (scalerPerformanceRemarkId == null) {
      return null; // "= NULL" matches no row
    }
    return first(query(SELECT, new Where().eq("r.scalerPerformanceRemarkId", "id", scalerPerformanceRemarkId), ""))
        .map(PerformanceRemarkReadRepository::map)
        .orElse(null);
  }

  /**
   * As {@code PerformanceRemarkRepository}'s JDBC mapper mapped a row: {@code logged_timestamp} read with
   * {@code getLocalDateNullable}, so only its date.
   */
  private static PerformanceRemarkRecord map(Tuple r) {
    LocalDateTime logged = r.get("loggedTimestamp", LocalDateTime.class);
    return new PerformanceRemarkRecord(
        r.get("id", Long.class),
        r.get("licence", String.class),
        logged == null ? null : logged.toLocalDate(),
        r.get("loggedUserid", String.class),
        r.get("remark", String.class),
        r.get("actionCode", String.class),
        r.get("outcomeCode", String.class),
        r.get("outcomeDesc", String.class),
        r.get("suspendStartDate", LocalDate.class),
        r.get("checkScaleId", Long.class),
        r.get("suspendEndDate", LocalDate.class),
        utc(r.get("entryTimestamp", LocalDateTime.class)),
        r.get("entryUserid", String.class),
        utc(r.get("updateTimestamp", LocalDateTime.class)),
        r.get("updateUserid", String.class),
        r.get("revisionCount", Long.class));
  }
}
