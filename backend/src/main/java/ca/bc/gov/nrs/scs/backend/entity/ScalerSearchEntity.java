package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.Subselect;
import org.hibernate.annotations.Synchronize;

/**
 * One row of the scaler search: a scaler with its district, its client's name and its licence types.
 *
 * <p>The legacy search read {@code THE.SCS_QUERIES_SCALARS_VW} through
 * {@code scs_queries_scalars_vw_pkg.search_recs}. SCS's proxy account is not granted SELECT on that
 * view, only on the tables beneath it, so this entity is the view written out over them. Checked on
 * DEV on 2026-12-02: every one of the 6,312 scalers, every column, identical to the package's rows.
 *
 * <p>Read-only ({@code @Immutable}), as nr-cbr's search entities: scalers are written through the
 * scaler packages, never through JPA. Licence type, appointment type and exam/upgrade filters are
 * "has any", matched against {@link ScalerSearchCriterionEntity}.
 */
@Entity
@Immutable
@Subselect("""
    SELECT s.scaler_licence_no,
           s.client_number,
           s.org_unit_no,
           o.org_unit_name,
           c.client_name,
           c.legal_first_name,
           c.legal_middle_name,
           (SELECT LISTAGG(t.description, ', ') WITHIN GROUP (ORDER BY t.description)
              FROM scaler_assigned_lic_type a
              JOIN scaler_licence_type_code t
                ON t.scaler_licence_type_code = a.scaler_licence_type_code
             WHERE a.scaler_licence_no = s.scaler_licence_no) AS licence_type,
           s.client_number || ' / 00' AS scaler_client_loc
      FROM scaler s
      LEFT JOIN org_unit o ON o.org_unit_no = s.org_unit_no
      LEFT JOIN v_client_public c ON c.client_number = s.client_number
    """)
@Synchronize({"SCALER", "ORG_UNIT", "V_CLIENT_PUBLIC", "SCALER_ASSIGNED_LIC_TYPE", "SCALER_LICENCE_TYPE_CODE"})
public class ScalerSearchEntity {

  /** Attribute names, for sorts and Specifications. */
  public static final String SCALER_LICENCE_NO_ATTRIBUTE = "scalerLicenceNo";

  @Id
  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "CLIENT_NUMBER")
  private String clientNumber;

  @Column(name = "ORG_UNIT_NO")
  private Long orgUnitNo;

  @Column(name = "ORG_UNIT_NAME")
  private String orgUnitName;

  @Column(name = "CLIENT_NAME")
  private String clientName;

  @Column(name = "LEGAL_FIRST_NAME")
  private String legalFirstName;

  @Column(name = "LEGAL_MIDDLE_NAME")
  private String legalMiddleName;

  @Column(name = "LICENCE_TYPE")
  private String licenceType;

  @Column(name = "SCALER_CLIENT_LOC")
  private String scalerClientLoc;

  protected ScalerSearchEntity() {
    // JPA
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getClientNumber() {
    return clientNumber;
  }

  public Long getOrgUnitNo() {
    return orgUnitNo;
  }

  public String getOrgUnitName() {
    return orgUnitName;
  }

  public String getClientName() {
    return clientName;
  }

  public String getLegalFirstName() {
    return legalFirstName;
  }

  public String getLegalMiddleName() {
    return legalMiddleName;
  }

  public String getLicenceType() {
    return licenceType;
  }

  public String getScalerClientLoc() {
    return scalerClientLoc;
  }
}
