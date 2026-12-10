package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import java.time.LocalDateTime;

/**
 * The shape every SCS code table shares (THE.*_CODE): a code, its description, and the period it is
 * in effect. Read-only — SCS never writes these tables — so each subclass is {@code @Immutable} and
 * maps only its own code column as the id.
 *
 * <p>Read through {@link ca.bc.gov.nrs.scs.backend.repository.CodeTableRepository} and cached by
 * {@link ca.bc.gov.nrs.scs.backend.service.LovService}. These replace {@code
 * scs_static_lov_pkg.static_lov_recs} and the per-table LOV view packages, as nr-cbr reads its
 * code tables.
 */
@MappedSuperclass
public abstract class CodeTableEntity {

  @Column(name = "DESCRIPTION", nullable = false, length = 120)
  private String description;

  @Column(name = "EFFECTIVE_DATE", nullable = false)
  private LocalDateTime effectiveDate;

  /** NOT NULL in every SCS code table (an open-ended code carries a far-future date). */
  @Column(name = "EXPIRY_DATE")
  private LocalDateTime expiryDate;

  protected CodeTableEntity() {
    // JPA
  }

  protected CodeTableEntity(String description, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    this.description = description;
    this.effectiveDate = effectiveDate;
    this.expiryDate = expiryDate;
  }

  /** The row's code (its own column in each table). */
  public abstract String getCode();

  public String getDescription() {
    return description;
  }

  public LocalDateTime getEffectiveDate() {
    return effectiveDate;
  }

  public LocalDateTime getExpiryDate() {
    return expiryDate;
  }
}
