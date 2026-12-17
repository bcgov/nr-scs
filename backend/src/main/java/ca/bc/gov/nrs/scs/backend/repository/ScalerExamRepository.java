package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The Exams / Upgrades tab's data access ({@code SCALER_TRAINING}), through JPA: the reads
 * ({@link ScalerExamReadRepository}) and the writes ({@link ScalerWriteRepository}), each a port of
 * {@code scs_scaler_training_pkg}. The insert / update return the row as the package's
 * {@code RETURN select_rec(…)} did.
 */
@Repository
public class ScalerExamRepository {

  private static final String NO_ROW = "Stored procedure did not return an exam row.";

  private final ScalerExamReadRepository reads;
  private final ScalerWriteRepository writes;

  public ScalerExamRepository(ScalerExamReadRepository reads, ScalerWriteRepository writes) {
    this.reads = reads;
    this.writes = writes;
  }

  /** {@code search_recs} by licence, now through JPA ({@link ScalerExamReadRepository}). */
  public List<ScalerExamRecord> findByScalerLicenceNo(String scalerLicenceNo) {
    return reads.findByScalerLicenceNo(scalerLicenceNo);
  }

  /** {@code select_rec}, now through JPA ({@link ScalerExamReadRepository}). */
  public ScalerExamRecord findById(String scalerLicenceNo, String classCode, String typeId) {
    return reads.findById(scalerLicenceNo, classCode, typeId);
  }

  /**
   * {@code insert_rec}, then {@code select_rec} of the key. An exam the scaler already has is refused by
   * the primary key {@code SRTR_PK} as a {@code DuplicateKeyException}, as the package call's
   * {@code ORA-00001} was.
   */
  public ScalerExamRecord insert(
      String scalerLicenceNo,
      String classCode,
      String typeId,
      LocalDate completionDate
  ) {
    writes.insertTraining(scalerLicenceNo, classCode, typeId, completionDate);
    return AbstractJpaWriteRepository.requireRow(
        reads.findById(scalerLicenceNo, classCode, typeId), "insert_rec", NO_ROW);
  }

  /** {@code update_rec}, then {@code select_rec} of the key. */
  public ScalerExamRecord update(
      String scalerLicenceNo,
      String classCode,
      String typeId,
      LocalDate completionDate
  ) {
    writes.updateTraining(scalerLicenceNo, classCode, typeId, completionDate);
    return AbstractJpaWriteRepository.requireRow(
        reads.findById(scalerLicenceNo, classCode, typeId), "update_rec", NO_ROW);
  }

  /** {@code delete_rec}. */
  public void delete(String scalerLicenceNo, String classCode, String typeId) {
    writes.deleteTraining(scalerLicenceNo, classCode, typeId);
  }
}
