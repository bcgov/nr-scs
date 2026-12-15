package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SCALER_ADDRESS_VW} (the scaler's client's contact details and location 00
 * address), read-only — the port of {@code scs_scaler_address_vw_pkg.search_recs}.
 *
 * <p>Read through JPQL projections in {@code ScalerReadRepository}, never as managed entities, so a read
 * that follows a package write in the same transaction sees the database, not the persistence context.
 * Granted to SCS's proxy role ({@code FSA_SCS_READ_WRITE_ROLE}), so mapped as the view it is.
 */
@Entity
@Immutable
@Table(name = "SCS_SCALER_ADDRESS_VW")
public class ScalerAddressViewEntity {

  @Id
  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "COMPANY")
  private String company;

  @Column(name = "LAST_NAME")
  private String lastName;

  @Column(name = "FIRST_NAME")
  private String firstName;

  @Column(name = "BUSINESS_PHONE")
  private String businessPhone;

  @Column(name = "HOME_PHONE")
  private String homePhone;

  @Column(name = "CELL_PHONE")
  private String cellPhone;

  @Column(name = "FAX_NUMBER")
  private String faxNumber;

  @Column(name = "EMAIL_ADDRESS")
  private String emailAddress;

  @Column(name = "ADDRESS1")
  private String address1;

  @Column(name = "ADDRESS2")
  private String address2;

  @Column(name = "ADDRESS3")
  private String address3;

  @Column(name = "CITY")
  private String city;

  @Column(name = "PROVINCE")
  private String province;

  @Column(name = "COUNTRY")
  private String country;

  @Column(name = "POSTAL_CODE")
  private String postalCode;

  protected ScalerAddressViewEntity() {
    // for JPA
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getCompany() {
    return company;
  }

  public String getLastName() {
    return lastName;
  }

  public String getFirstName() {
    return firstName;
  }

  public String getBusinessPhone() {
    return businessPhone;
  }

  public String getHomePhone() {
    return homePhone;
  }

  public String getCellPhone() {
    return cellPhone;
  }

  public String getFaxNumber() {
    return faxNumber;
  }

  public String getEmailAddress() {
    return emailAddress;
  }

  public String getAddress1() {
    return address1;
  }

  public String getAddress2() {
    return address2;
  }

  public String getAddress3() {
    return address3;
  }

  public String getCity() {
    return city;
  }

  public String getProvince() {
    return province;
  }

  public String getCountry() {
    return country;
  }

  public String getPostalCode() {
    return postalCode;
  }
}
