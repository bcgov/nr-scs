package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SCALE_SITE_SEARCH_VW}, read-only: the scale site search's source, queried through
 * {@link ca.bc.gov.nrs.scs.backend.specification.ScaleSiteSearchSpecifications} as nr-cbr's searches are.
 * It replaces {@code scs_scale_site_search_vw_pkg.search_recs}, which read the same view. SCS writes
 * scale sites through the scale site packages, never through JPA.
 *
 * <p>Unlike the scaler search's view, this one is granted to SCS's proxy account, so it is mapped as it
 * is (no {@code @Subselect}). Checked on DEV on 2026-12-03: 3,159 rows, one per scale site # (never
 * null), owner client numbers all eight digits.
 *
 * <p>{@code METHOD_TYPE_CODE_NAME} is the site's method descriptions each followed by ", " ("Piece Scale,
 * Weight Scale, "); the package trimmed the last separator, as {@link #getMethodTypeCodeName()} does.
 * {@code WS} / {@code PS} / {@code SF} / {@code CB} are 'Y' when the site has that method, else null.
 */
@Entity
@Immutable
@Table(name = "SCS_SCALE_SITE_SEARCH_VW")
public class ScaleSiteSearchEntity {

  /** Attribute names, for sorts and Specifications. */
  public static final String SCALE_SITE_ID_NMBR_ATTRIBUTE = "scaleSiteIdNmbr";

  private static final String METHOD_SEPARATOR = ", ";

  @Id
  @Column(name = "SCALE_SITE_ID_NMBR", nullable = false, length = 4)
  private String scaleSiteIdNmbr;

  @Column(name = "ORG_UNIT_NO")
  private Long orgUnitNo;

  @Column(name = "METHOD_TYPE_CODE_NAME", length = 488)
  private String methodTypeCodeName;

  @Column(name = "WS", length = 1)
  private String ws;

  @Column(name = "PS", length = 1)
  private String ps;

  @Column(name = "SF", length = 1)
  private String sf;

  @Column(name = "CB", length = 1)
  private String cb;

  @Column(name = "OWNER_CLIENT_NUMBER", length = 8)
  private String ownerClientNumber;

  @Column(name = "SITE_NAME", length = 40)
  private String siteName;

  @Column(name = "OWNER_CLIENT_LOCN_CODE", length = 2)
  private String ownerClientLocnCode;

  @Column(name = "DISTRICT", length = 100)
  private String district;

  @Column(name = "REGION", length = 100)
  private String region;

  protected ScaleSiteSearchEntity() {
    // JPA
  }

  public String getScaleSiteIdNmbr() {
    return scaleSiteIdNmbr;
  }

  public Long getOrgUnitNo() {
    return orgUnitNo;
  }

  /** The site's methods, "Piece Scale, Weight Scale": the view's value without its trailing ", ". */
  public String getMethodTypeCodeName() {
    if (methodTypeCodeName == null) {
      return null;
    }
    String trimmed = methodTypeCodeName.endsWith(METHOD_SEPARATOR)
        ? methodTypeCodeName.substring(0, methodTypeCodeName.length() - METHOD_SEPARATOR.length())
        : methodTypeCodeName;
    return trimmed.isEmpty() ? null : trimmed;
  }

  public String getWs() {
    return ws;
  }

  public String getPs() {
    return ps;
  }

  public String getSf() {
    return sf;
  }

  public String getCb() {
    return cb;
  }

  public String getOwnerClientNumber() {
    return ownerClientNumber;
  }

  public String getSiteName() {
    return siteName;
  }

  public String getOwnerClientLocnCode() {
    return ownerClientLocnCode;
  }

  public String getDistrict() {
    return district;
  }

  public String getRegion() {
    return region;
  }
}
