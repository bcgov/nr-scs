package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/** {@code THE.SCALER_PERFORMANCE_ACTN_CODE} (read-only code table). */
@Entity
@Immutable
@Table(name = "SCALER_PERFORMANCE_ACTN_CODE")
public class ScalerPerformanceActnCodeEntity extends CodeTableEntity {

  @Id
  @Column(name = "SCALER_PERFORMANCE_ACTN_CODE", nullable = false, length = 4)
  private String code;

  protected ScalerPerformanceActnCodeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public ScalerPerformanceActnCodeEntity(String code, String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
  }

  @Override
  public String getCode() {
    return code;
  }
}
