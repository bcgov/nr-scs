package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import java.time.LocalDateTime;

/**
 * A {@link UserStampedEntity} that also maps the columns its table's {@code BEFORE INSERT OR UPDATE} trigger
 * sets, read-only: the timestamps and {@code REVISION_COUNT}. Never written from Java (the trigger owns
 * them); mapped so the read repositories' JPQL can select them, as the packages' {@code select_rec} did.
 */
@MappedSuperclass
public abstract class AuditedEntity extends UserStampedEntity {

  @Column(name = "ENTRY_TIMESTAMP", insertable = false, updatable = false)
  private LocalDateTime entryTimestamp;

  @Column(name = "UPDATE_TIMESTAMP", insertable = false, updatable = false)
  private LocalDateTime updateTimestamp;

  @Column(name = "REVISION_COUNT", insertable = false, updatable = false)
  private Long revisionCount;
}
