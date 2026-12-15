package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

/**
 * A {@code AUTHORIZED_FOREST_PRODUCT} row, for inserting one — the JPA port of {@code scs_authorized_forst_prdct_pkg.insert_rec}: the key and the
 * user ids, as it inserted them. The trigger {@code SCS_AUFP_BR_IU_TRG} sets the timestamps and revision count, so
 * they are not mapped. Its {@code delete_rec} is a JPQL bulk {@code DELETE} on the key
 * ({@code ScalerAuthorizationWriteRepository}).
 */
@Entity
@Table(name = "AUTHORIZED_FOREST_PRODUCT")
@IdClass(AuthorizedForestProductEntity.Key.class)
public class AuthorizedForestProductEntity {

  @Id
  @Column(name = "SCALER_AUTHORIZATION_ID")
  private Long scalerAuthorizationId;

  @Id
  @Column(name = "SCALE_PRODUCT_CODE", length = 4)
  private String scaleProductCode;

  @Column(name = "ENTRY_USERID", length = 30, updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID", length = 30)
  private String updateUserid;

  protected AuthorizedForestProductEntity() {
    // JPA
  }

  public static AuthorizedForestProductEntity forInsert(Long scalerAuthorizationId, String scaleProductCode, String userId) {
    AuthorizedForestProductEntity entity = new AuthorizedForestProductEntity();
    entity.scalerAuthorizationId = scalerAuthorizationId;
    entity.scaleProductCode = scaleProductCode;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  /** The primary key: authorization and scale product. */
  public static class Key implements Serializable {
    private Long scalerAuthorizationId;
    private String scaleProductCode;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(scalerAuthorizationId, key.scalerAuthorizationId) && Objects.equals(scaleProductCode, key.scaleProductCode);
    }

    @Override
    public int hashCode() {
      return Objects.hash(scalerAuthorizationId, scaleProductCode);
    }
  }
}
