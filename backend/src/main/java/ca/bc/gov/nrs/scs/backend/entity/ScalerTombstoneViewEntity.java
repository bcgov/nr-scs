package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SCALER_TOMBSTONE_VW} (the scaler record's header: names, region and district),
 * read-only — the port of {@code scs_scaler_tombstone_vw_pkg.search_recs}.
 *
 * <p>Read through JPQL projections in {@code ScalerReadRepository}, never as managed entities, so a read
 * that follows a package write in the same transaction sees the database, not the persistence context.
 * Granted to SCS's proxy role ({@code FSA_SCS_READ_WRITE_ROLE}), so mapped as the view it is.
 */
@Entity
@Immutable
@Table(name = "SCS_SCALER_TOMBSTONE_VW")
public class ScalerTombstoneViewEntity {

  @Id
  @Column(name = "SCALER_LICENSE_NO")
  private String scalerLicenseNo;

  @Column(name = "DISTRICT_NAME")
  private String districtName;

  @Column(name = "REGION_NAME")
  private String regionName;

  @Column(name = "CLIENT_NAME")
  private String clientName;

  @Column(name = "LEGAL_FIRST_NAME")
  private String legalFirstName;

  protected ScalerTombstoneViewEntity() {
    // for JPA
  }

  public String getScalerLicenseNo() {
    return scalerLicenseNo;
  }

  public String getDistrictName() {
    return districtName;
  }

  public String getRegionName() {
    return regionName;
  }

  public String getClientName() {
    return clientName;
  }

  public String getLegalFirstName() {
    return legalFirstName;
  }
}
