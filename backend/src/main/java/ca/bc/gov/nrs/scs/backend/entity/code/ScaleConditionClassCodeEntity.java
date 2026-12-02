package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/** {@code THE.SCALE_CONDITION_CLASS_CODE} (read-only code table). */
@Entity
@Immutable
@Table(name = "SCALE_CONDITION_CLASS_CODE")
public class ScaleConditionClassCodeEntity extends CodeTableEntity {

  @Id
  @Column(name = "SCALE_CONDITION_CLASS_CODE", nullable = false, length = 4)
  private String code;

  protected ScaleConditionClassCodeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public ScaleConditionClassCodeEntity(String code, String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
  }

  @Override
  public String getCode() {
    return code;
  }
}
