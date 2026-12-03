package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/** {@code THE.INSPECTION_ANSWER_CODE} (read-only code table). */
@Entity
@Immutable
@Table(name = "INSPECTION_ANSWER_CODE")
public class InspectionAnswerCodeEntity extends CodeTableEntity {

  @Id
  @Column(name = "INSPECTION_ANSWER_CODE", nullable = false, length = 4)
  private String code;

  protected InspectionAnswerCodeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public InspectionAnswerCodeEntity(String code, String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
  }

  @Override
  public String getCode() {
    return code;
  }
}
