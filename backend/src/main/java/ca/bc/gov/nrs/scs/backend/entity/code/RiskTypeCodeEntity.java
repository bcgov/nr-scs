package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/** {@code THE.RISK_TYPE_CODE} (read-only code table). */
@Entity
@Immutable
@Table(name = "RISK_TYPE_CODE")
public class RiskTypeCodeEntity extends CodeTableEntity {

  @Id
  @Column(name = "RISK_TYPE_CODE", nullable = false, length = 4)
  private String code;

  protected RiskTypeCodeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public RiskTypeCodeEntity(String code, String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
  }

  @Override
  public String getCode() {
    return code;
  }
}
