package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;

/**
 * The user columns the packages' {@code insert_rec} wrote on every SCS table: {@code ENTRY_USERID} (never
 * changed after the insert) and {@code UPDATE_USERID}. A JPQL bulk update sets {@code updateUserid} itself.
 * The timestamps and revision count are the tables' triggers' (see {@link AuditedEntity}).
 */
@MappedSuperclass
public abstract class UserStampedEntity {

  @Column(name = "ENTRY_USERID", length = 30, updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID", length = 30)
  private String updateUserid;

  /** A new row's user columns, as {@code insert_rec} set both to the caller. */
  protected void stampUser(String userId) {
    this.entryUserid = userId;
    this.updateUserid = userId;
  }
}
