package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/** {@code THE.SCALER_PERFORMANCE_OUTCM_CODE} (read-only code table). */
@Entity
@Immutable
@Table(name = "SCALER_PERFORMANCE_OUTCM_CODE")
public class ScalerPerformanceOutcmCodeEntity extends CodeTableEntity {

  @Id
  @Column(name = "SCALER_PERFORMANCE_OUTCM_CODE", nullable = false, length = 4)
  private String code;

  protected ScalerPerformanceOutcmCodeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public ScalerPerformanceOutcmCodeEntity(String code, String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
  }

  @Override
  public String getCode() {
    return code;
  }
}
