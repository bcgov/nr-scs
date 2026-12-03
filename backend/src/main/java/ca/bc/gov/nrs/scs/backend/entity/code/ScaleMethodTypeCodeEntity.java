package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/** {@code THE.SCALE_METHOD_TYPE_CODE} (read-only code table). */
@Entity
@Immutable
@Table(name = "SCALE_METHOD_TYPE_CODE")
public class ScaleMethodTypeCodeEntity extends CodeTableEntity {

  @Id
  @Column(name = "SCALE_METHOD_TYPE_CODE", nullable = false, length = 4)
  private String code;

  protected ScaleMethodTypeCodeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public ScaleMethodTypeCodeEntity(String code, String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
  }

  @Override
  public String getCode() {
    return code;
  }
}
