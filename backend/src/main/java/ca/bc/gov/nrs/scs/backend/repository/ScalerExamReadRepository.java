package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
import jakarta.persistence.Tuple;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The Exams / Upgrades tab's reads through JPA, a faithful port of {@code scs_scaler_training_pkg}'s
 * {@code search_recs} and {@code select_rec} (table {@code SCALER_TRAINING}, granted to
 * {@code FSA_SCS_READ_WRITE_ROLE}). {@link ScalerExamRepository}'s reads delegate here; its writes go
 * through JPA too ({@link ScalerWriteRepository}).
 */
@Repository
public class ScalerExamReadRepository extends AbstractJpaReadRepository {

  /** The columns both procedures selected. */
  static final String SELECT = """
      SELECT t.scalerLicenceNo AS licence, t.scalerTrainingClassCode AS classCode,
             t.scalerTrainingTypeId AS typeId, t.completionDate AS completionDate,
             t.entryTimestamp AS entryTimestamp, t.entryUserid AS entryUserid,
             t.updateTimestamp AS updateTimestamp, t.updateUserid AS updateUserid,
             t.revisionCount AS revisionCount
      FROM ScalerTrainingEntity t""";

  /**
   * {@code search_recs} with only the licence given: every exam whose licence is {@code LIKE} it, in no
   * order (the package has no {@code ORDER BY}).
   */
  public List<ScalerExamRecord> findByScalerLicenceNo(String scalerLicenceNo) {
    return query(SELECT, new Where().like("t.scalerLicenceNo", "licence", scalerLicenceNo), "")
        .getResultList().stream().map(ScalerExamReadRepository::map).toList();
  }

  /** {@code select_rec}: the exam whose three key columns {@code =} the ones given, or null. */
  public ScalerExamRecord findById(String scalerLicenceNo, String classCode, String typeId) {
    if (scalerLicenceNo == null || classCode == null || typeId == null) {
      return null; // "= NULL" matches no row
    }
    return first(query(SELECT, new Where()
            .eq("t.scalerLicenceNo", "licence", scalerLicenceNo)
            .eq("t.scalerTrainingClassCode", "classCode", classCode)
            .eq("t.scalerTrainingTypeId", "typeId", typeId), ""))
        .map(ScalerExamReadRepository::map)
        .orElse(null);
  }

  /** As {@code ScalerExamRepository}'s JDBC mapper mapped a row. */
  static ScalerExamRecord map(Tuple t) {
    return new ScalerExamRecord(
        t.get("licence", String.class),
        t.get("classCode", String.class),
        t.get("typeId", String.class),
        t.get("completionDate", LocalDate.class),
        utc(t.get("entryTimestamp", LocalDateTime.class)),
        t.get("entryUserid", String.class),
        utc(t.get("updateTimestamp", LocalDateTime.class)),
        t.get("updateUserid", String.class),
        t.get("revisionCount", Long.class));
  }
}
