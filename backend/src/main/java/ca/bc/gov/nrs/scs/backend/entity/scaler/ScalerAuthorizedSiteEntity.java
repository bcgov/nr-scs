package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

/**
 * A {@code SCALER_AUTHORIZED_SITE} row, for inserting one — the JPA port of {@code scs_scaler_authorized_site_pkg.insert_rec}: the key and the
 * user ids, as it inserted them. The trigger {@code SCS_SAUS_BR_IU_TRG} sets the timestamps and revision count, so
 * they are not mapped. Its {@code delete_rec} is a JPQL bulk {@code DELETE} on the key
 * ({@code ScalerAuthorizationWriteRepository}).
 */
@Entity
@Table(name = "SCALER_AUTHORIZED_SITE")
@IdClass(ScalerAuthorizedSiteEntity.Key.class)
public class ScalerAuthorizedSiteEntity {

  @Id
  @Column(name = "SCALER_AUTHORIZATION_ID")
  private Long scalerAuthorizationId;

  @Id
  @Column(name = "SCALE_SITE_ID_NMBR", length = 4)
  private String scaleSiteIdNmbr;

  @Column(name = "ENTRY_USERID", length = 30, updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID", length = 30)
  private String updateUserid;

  protected ScalerAuthorizedSiteEntity() {
    // JPA
  }

  public static ScalerAuthorizedSiteEntity forInsert(Long scalerAuthorizationId, String scaleSiteIdNmbr, String userId) {
    ScalerAuthorizedSiteEntity entity = new ScalerAuthorizedSiteEntity();
    entity.scalerAuthorizationId = scalerAuthorizationId;
    entity.scaleSiteIdNmbr = scaleSiteIdNmbr;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  /** The primary key: authorization and scale site. */
  public static class Key implements Serializable {
    private Long scalerAuthorizationId;
    private String scaleSiteIdNmbr;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(scalerAuthorizationId, key.scalerAuthorizationId) && Objects.equals(scaleSiteIdNmbr, key.scaleSiteIdNmbr);
    }

    @Override
    public int hashCode() {
      return Objects.hash(scalerAuthorizationId, scaleSiteIdNmbr);
    }
  }
}
