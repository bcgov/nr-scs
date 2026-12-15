package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SCALER_VW} (a scaler with its district's name), read-only — the port of
 * {@code scs_scaler_vw_pkg.search_recs} for the Summary tab.
 *
 * <p>Read through JPQL projections in {@code ScalerReadRepository}, never as managed entities, so a read
 * that follows a package write in the same transaction sees the database, not the persistence context.
 * Granted to SCS's proxy role ({@code FSA_SCS_READ_WRITE_ROLE}), so mapped as the view it is.
 */
@Entity
@Immutable
@Table(name = "SCS_SCALER_VW")
public class ScalerViewEntity {

  @Id
  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "CLIENT_NUMBER")
  private String clientNumber;

  @Column(name = "ORG_UNIT_NAME")
  private String orgUnitName;

  @Column(name = "ISSUED_DATE")
  private LocalDate issuedDate;

  @Column(name = "EXPIRY_DATE")
  private LocalDate expiryDate;

  @Column(name = "OATH_TAKEN_IND")
  private String oathTakenInd;

  @Column(name = "LICENCE_CANCELLED_DATE")
  private LocalDate licenceCancelledDate;

  protected ScalerViewEntity() {
    // for JPA
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getClientNumber() {
    return clientNumber;
  }

  public String getOrgUnitName() {
    return orgUnitName;
  }

  public LocalDate getIssuedDate() {
    return issuedDate;
  }

  public LocalDate getExpiryDate() {
    return expiryDate;
  }

  public String getOathTakenInd() {
    return oathTakenInd;
  }

  public LocalDate getLicenceCancelledDate() {
    return licenceCancelledDate;
  }
}
