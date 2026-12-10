package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_HAUL_MARK_AUTH_SRCH_VW}, read-only: the mark site designation search's source
 * (Queries – Mark Site Designations), queried through
 * {@link ca.bc.gov.nrs.scs.backend.specification.MarkSiteDesignationSearchSpecifications} as nr-cbr's
 * searches are. It replaces {@code scs_haul_mark_auth_srch_vw_pkg.search_recs}, which read the same view
 * and returned its five columns untransformed. SCS writes mark site designations through the hauling
 * mark packages, never through JPA.
 *
 * <p>The view is {@code HAULING_MARK_AUTHORIZATION} joined to {@code ORG_UNIT} on its org unit, so it has
 * one row per authorization. It is granted to SCS's proxy account, so it is mapped as it is (no
 * {@code @Subselect}). Checked on DEV on 2026-12-03: 1,259 rows, 1,259 distinct
 * {@code HAULING_MARK_AUTHORIZATION_ID}s (never null, so it is the id); every column NOT NULL; timber
 * marks at most six characters, all upper case; effective and expiry dates all at midnight (so
 * {@link LocalDate} loses nothing).
 */
@Entity
@Immutable
@Table(name = "SCS_HAUL_MARK_AUTH_SRCH_VW")
public class MarkSiteDesignationSearchEntity {

  @Id
  @Column(name = "HAULING_MARK_AUTHORIZATION_ID", nullable = false)
  private Long haulingMarkAuthorizationId;

  @Column(name = "TIMBER_MARK", length = 6)
  private String timberMark;

  @Column(name = "EFFECTIVE_DATE")
  private LocalDate effectiveDate;

  @Column(name = "EXPIRY_DATE")
  private LocalDate expiryDate;

  @Column(name = "ORG_UNIT_NAME", length = 100)
  private String orgUnitName;

  protected MarkSiteDesignationSearchEntity() {
    // JPA
  }

  public Long getHaulingMarkAuthorizationId() {
    return haulingMarkAuthorizationId;
  }

  public String getTimberMark() {
    return timberMark;
  }

  public LocalDate getEffectiveDate() {
    return effectiveDate;
  }

  public LocalDate getExpiryDate() {
    return expiryDate;
  }

  /** The designated district's name. */
  public String getOrgUnitName() {
    return orgUnitName;
  }
}
