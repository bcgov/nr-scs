package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SLCT_SLCD_LOV_VW} (a licence type a scaler holds, with its description),
 * read-only — the port of {@code scs_slct_slcd_lov_vw_pkg.search_recs}.
 *
 * <p>Read through JPQL projections in {@code ScalerReadRepository}, never as managed entities, so a read
 * that follows a package write in the same transaction sees the database, not the persistence context.
 * Granted to SCS's proxy role ({@code FSA_SCS_READ_WRITE_ROLE}), so mapped as the view it is.
 */
@Entity
@Immutable
@Table(name = "SCS_SLCT_SLCD_LOV_VW")
@IdClass(ScalerLicenceTypeViewEntity.Key.class)
public class ScalerLicenceTypeViewEntity {

  @Id
  @Column(name = "CODE")
  private String code;

  @Id
  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "DESCRIPTION")
  private String description;

  protected ScalerLicenceTypeViewEntity() {
    // for JPA
  }

  public String getCode() {
    return code;
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getDescription() {
    return description;
  }

  /** The view's natural key. */
  public static class Key implements Serializable {
    private String code;
    private String scalerLicenceNo;

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(code, key.code)
          && Objects.equals(scalerLicenceNo, key.scalerLicenceNo);
    }

    @Override
    public int hashCode() {
      return Objects.hash(code, scalerLicenceNo);
    }
  }
}
