package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/**
 * {@code THE.SCALER_TRAINING_TYPE} (Exam / Upgrade), read-only here: a code table keyed by
 * {@code SCALER_TRAINING_TYPE_ID}, with its class and licence-accreditation flag. The Exam / Upgrades
 * maintenance screen writes it through its PL/SQL package and evicts the cache (ExamUpgradeService).
 * Unlike the other code tables its EXPIRY_DATE is nullable.
 */
@Entity
@Immutable
@Table(name = "SCALER_TRAINING_TYPE")
public class ScalerTrainingTypeEntity extends CodeTableEntity {

  @Id
  @Column(name = "SCALER_TRAINING_TYPE_ID", nullable = false, length = 4)
  private String code;

  @Column(name = "SCALER_TRAINING_CLASS_CODE", nullable = false, length = 4)
  private String scalerTrainingClassCode;

  @Column(name = "LICENCE_ACCREDIT_IND", nullable = false, length = 1)
  private String licenceAccreditInd;

  protected ScalerTrainingTypeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public ScalerTrainingTypeEntity(
      String code,
      String scalerTrainingClassCode,
      String licenceAccreditInd,
      String description,
      LocalDateTime effectiveDate,
      LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
    this.scalerTrainingClassCode = scalerTrainingClassCode;
    this.licenceAccreditInd = licenceAccreditInd;
  }

  @Override
  public String getCode() {
    return code;
  }

  public String getScalerTrainingClassCode() {
    return scalerTrainingClassCode;
  }

  public String getLicenceAccreditInd() {
    return licenceAccreditInd;
  }
}
