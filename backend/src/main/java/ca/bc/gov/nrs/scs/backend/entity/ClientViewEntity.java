package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code THE.SCS_CLIENT_VW} (through its public synonym), read-only: the client search
 * screen's source, queried through {@link ca.bc.gov.nrs.scs.backend.specification.ClientSearchSpecifications}
 * as nr-cbr's searches are. SCS never writes clients.
 *
 * <p>Identified by client number + location: both are NOT NULL in the view and the pair is unique
 * (178,685 rows on DEV, 2026-12-01). {@code CLIENT} ("00000001 / 00") is the same pair formatted, but
 * the view declares it nullable, and Hibernate drops a row whose id is null.
 */
@Entity
@Immutable
@IdClass(ClientViewId.class)
@Table(name = "SCS_CLIENT_VW")
public class ClientViewEntity {

  /** Attribute names, for sorts and Specifications. */
  public static final String CLIENT_NUMBER_ATTRIBUTE = "clientNumber";
  public static final String CLIENT_LOCN_CODE_ATTRIBUTE = "clientLocnCode";

  @Id
  @Column(name = "CLIENT_NUMBER", nullable = false, length = 8)
  private String clientNumber;

  @Id
  @Column(name = "CLIENT_LOCN_CODE", nullable = false, length = 2)
  private String clientLocnCode;

  @Column(name = "CLIENT", length = 13)
  private String client;

  @Column(name = "COMPANY_NAME", length = 60)
  private String companyName;

  @Column(name = "LAST_NAME", length = 60)
  private String lastName;

  @Column(name = "FIRST_NAME", length = 30)
  private String firstName;

  @Column(name = "CITY", length = 30)
  private String city;

  @Column(name = "BUSINESS_PHONE", length = 10)
  private String businessPhone;

  @Column(name = "CELL_PHONE", length = 10)
  private String cellPhone;

  @Column(name = "EMAIL_ADDRESS", length = 128)
  private String emailAddress;

  protected ClientViewEntity() {
    // JPA
  }

  /**
   * For tests: the view is read-only in the application. The search tests need only the key, names and
   * city; the phone numbers and email address stay null.
   */
  public ClientViewEntity(
      String clientNumber,
      String clientLocnCode,
      String companyName,
      String lastName,
      String firstName,
      String city) {
    this.clientNumber = clientNumber;
    this.clientLocnCode = clientLocnCode;
    this.client = clientNumber + " / " + clientLocnCode;
    this.companyName = companyName;
    this.lastName = lastName;
    this.firstName = firstName;
    this.city = city;
  }

  public String getClientNumber() {
    return clientNumber;
  }

  public String getClientLocnCode() {
    return clientLocnCode;
  }

  public String getClient() {
    return client;
  }

  public String getCompanyName() {
    return companyName;
  }

  public String getLastName() {
    return lastName;
  }

  public String getFirstName() {
    return firstName;
  }

  public String getCity() {
    return city;
  }

  public String getBusinessPhone() {
    return businessPhone;
  }

  public String getCellPhone() {
    return cellPhone;
  }

  public String getEmailAddress() {
    return emailAddress;
  }
}
