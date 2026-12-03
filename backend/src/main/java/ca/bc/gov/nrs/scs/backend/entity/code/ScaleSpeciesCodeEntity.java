package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/** {@code THE.SCALE_SPECIES_CODE} (read-only code table). */
@Entity
@Immutable
@Table(name = "SCALE_SPECIES_CODE")
public class ScaleSpeciesCodeEntity extends CodeTableEntity {

  @Id
  @Column(name = "SCALE_SPECIES_CODE", nullable = false, length = 2)
  private String code;

  protected ScaleSpeciesCodeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public ScaleSpeciesCodeEntity(String code, String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
  }

  @Override
  public String getCode() {
    return code;
  }
}
