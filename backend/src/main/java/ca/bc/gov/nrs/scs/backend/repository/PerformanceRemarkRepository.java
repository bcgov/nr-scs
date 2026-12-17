package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils.currentUserIdOrSystem;

import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkRecord;
import ca.bc.gov.nrs.scs.backend.domain.performanceremark.PerformanceRemarkUpdateCommand;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerPerformanceRemarkEntity;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The Performance Remarks tab's data access ({@code SCALER_PERFORMANCE_REMARK}), through JPA: a faithful
 * port of {@code scs_scaler_performanc_rmrk_pkg}. Reads delegate to {@link PerformanceRemarkReadRepository}.
 *
 * <p><b>Writes.</b> {@code insert_rec} / {@code update_rec} are a plain {@code INSERT} / {@code UPDATE …
 * WHERE scaler_performance_remark_id = :id} of their parameters, then {@code RETURN select_rec(id)};
 * {@code delete_rec} a plain {@code DELETE} by id. No revision-count check, no row-count check, no
 * application error. The trigger {@code SCS_SCPR_BR_IU_TRG} assigns the id from its sequence, sets
 * {@code logged_userid} (on insert from {@code entry_userid}, on update kept as it was), the timestamps
 * and the revision count; none of those is written here ({@link ScalerPerformanceRemarkEntity}). Entry
 * and update user are the signed-in user, as legacy's actions passed them.
 */
@Repository
public class PerformanceRemarkRepository extends AbstractJpaWriteRepository {

  private static final String NO_ROW = "Stored procedure did not return a performance-remark row.";

  private final PerformanceRemarkReadRepository reads;

  public PerformanceRemarkRepository(PerformanceRemarkReadRepository reads) {
    this.reads = reads;
  }

  /** {@code search_recs} by licence, now through JPA ({@link PerformanceRemarkReadRepository}). */
  public List<PerformanceRemarkRecord> findByScalerLicenceNo(String scalerLicenceNo) {
    return reads.findByScalerLicenceNo(scalerLicenceNo);
  }

  /**
   * {@code select_rec} by id, now through JPA ({@link PerformanceRemarkReadRepository}), or {@code null}
   * when no row exists. Used to confirm a remark exists and belongs to the scaler before an update.
   */
  public PerformanceRemarkRecord findById(Long scalerPerformanceRemarkId) {
    return reads.findById(scalerPerformanceRemarkId);
  }

  /**
   * {@code insert_rec}: the remark, its id from the trigger's sequence; then {@code select_rec} of that id.
   * Mirrors {@code ScalerPerformanceRemarkCreateAction}.
   */
  public PerformanceRemarkRecord insert(
      String scalerLicenceNo,
      PerformanceRemarkCreateCommand command
  ) {
    ScalerPerformanceRemarkEntity remark = insert(ScalerPerformanceRemarkEntity.forInsert(
        scalerLicenceNo,
        command.loggedTimestamp(),
        command.performanceRemarkDesc(),
        command.scalerPerformanceActnCode(),
        command.scalerPerformanceOutcmCode(),
        command.outcomeDesc(),
        command.suspendStartDate(),
        command.checkScaleId(),
        command.suspendEndDate(),
        currentUserIdOrSystem()));
    return requireRow(reads.findById(remark.getScalerPerformanceRemarkId()), "insert_rec", NO_ROW);
  }

  /**
   * {@code update_rec}: every column it took but the id (its key, rewritten unchanged),
   * {@code logged_userid} (the trigger keeps the old one) and {@code entry_userid} (never written); then
   * {@code select_rec}. Mirrors {@code ScalerPerformanceRemarkUpdateAction}.
   */
  public PerformanceRemarkRecord update(
      String scalerLicenceNo,
      Long scalerPerformanceRemarkId,
      PerformanceRemarkUpdateCommand command
  ) {
    execute(entityManager().createQuery("""
            UPDATE ScalerPerformanceRemarkEntity r
            SET r.scalerLicenceNo = :licence, r.loggedTimestamp = :logged,
                r.performanceRemarkDesc = :remark, r.scalerPerformanceActnCode = :action,
                r.scalerPerformanceOutcmCode = :outcome, r.outcomeDesc = :outcomeDesc,
                r.suspendStartDate = :suspendStart, r.checkScaleId = :checkScale,
                r.suspendEndDate = :suspendEnd, r.updateUserid = :user
            WHERE r.scalerPerformanceRemarkId = :id""")
        .setParameter("licence", scalerLicenceNo)
        .setParameter("logged",
            command.loggedTimestamp() == null ? null : command.loggedTimestamp().atStartOfDay())
        .setParameter("remark", command.performanceRemarkDesc())
        .setParameter("action", command.scalerPerformanceActnCode())
        .setParameter("outcome", command.scalerPerformanceOutcmCode())
        .setParameter("outcomeDesc", command.outcomeDesc())
        .setParameter("suspendStart", command.suspendStartDate())
        .setParameter("checkScale", command.checkScaleId())
        .setParameter("suspendEnd", command.suspendEndDate())
        .setParameter("user", currentUserIdOrSystem())
        .setParameter("id", scalerPerformanceRemarkId));
    return requireRow(reads.findById(scalerPerformanceRemarkId), "update_rec", NO_ROW);
  }

  /** {@code delete_rec}: the remark by id; none is not an error. Mirrors {@code ScalerPerformanceRemarkDeleteAction}. */
  public void delete(Long scalerPerformanceRemarkId) {
    execute(entityManager().createQuery(
            "DELETE FROM ScalerPerformanceRemarkEntity r WHERE r.scalerPerformanceRemarkId = :id")
        .setParameter("id", scalerPerformanceRemarkId));
  }
}
