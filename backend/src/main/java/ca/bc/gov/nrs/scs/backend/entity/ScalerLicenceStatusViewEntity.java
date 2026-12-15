package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SCALER_LICENSE_STATUS_VW}, read-only — the port of
 * {@code scs_scaler_license_stts_vw_pkg.search_recs}. The status (VALID, EXPIRED, SUSPENDED, CANCELLED)
 * is worked out by the view against {@code SYSDATE}, so it stays in Oracle.
 *
 * <p>Read through JPQL projections in {@code ScalerReadRepository}, never as managed entities, so a read
 * that follows a package write in the same transaction sees the database, not the persistence context.
 * Granted to SCS's proxy role ({@code FSA_SCS_READ_WRITE_ROLE}), so mapped as the view it is.
 */
@Entity
@Immutable
@Table(name = "SCS_SCALER_LICENSE_STATUS_VW")
public class ScalerLicenceStatusViewEntity {

  @Id
  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "SCALER_LICENSE_STATUS")
  private String scalerLicenseStatus;

  protected ScalerLicenceStatusViewEntity() {
    // for JPA
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getScalerLicenseStatus() {
    return scalerLicenseStatus;
  }
}
