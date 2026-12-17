package ca.bc.gov.nrs.scs.backend.entity.scaler;

import ca.bc.gov.nrs.scs.backend.entity.UserStampedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

/**
 * A {@code SCALER_AUTHORIZATION_CONDITION} row, for inserting one — the JPA port of {@code scs_scaler_authorztn_cndtn_pkg.insert_rec}: the key and the
 * user ids, as it inserted them. The trigger {@code SCS_SAUC_BR_IU_TRG} sets the timestamps and revision count, so
 * they are not mapped. Its {@code delete_rec} is a JPQL bulk {@code DELETE} on the key
 * ({@code ScalerAuthorizationWriteRepository}).
 */
@Entity
@Table(name = "SCALER_AUTHORIZATION_CONDITION")
@IdClass(ScalerAuthorizationConditionEntity.Key.class)
public class ScalerAuthorizationConditionEntity extends UserStampedEntity {

  @Id
  @Column(name = "SCALER_AUTHORIZATION_ID")
  private Long scalerAuthorizationId;

  @Id
  @Column(name = "SCALE_CONDITION_CLASS_CODE", length = 4)
  private String scaleConditionClassCode;

  @Id
  @Column(name = "SCALE_AUTH_CONDITION_ID")
  private Long scaleAuthConditionId;

  protected ScalerAuthorizationConditionEntity() {
    // JPA
  }

  public static ScalerAuthorizationConditionEntity forInsert(Long scalerAuthorizationId, String scaleConditionClassCode, Long scaleAuthConditionId, String userId) {
    ScalerAuthorizationConditionEntity entity = new ScalerAuthorizationConditionEntity();
    entity.scalerAuthorizationId = scalerAuthorizationId;
    entity.scaleConditionClassCode = scaleConditionClassCode;
    entity.scaleAuthConditionId = scaleAuthConditionId;
    entity.stampUser(userId);
    return entity;
  }

  /** The primary key: authorization, condition class and condition. */
  public static class Key implements Serializable {
    private Long scalerAuthorizationId;
    private String scaleConditionClassCode;
    private Long scaleAuthConditionId;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(scalerAuthorizationId, key.scalerAuthorizationId) && Objects.equals(scaleConditionClassCode, key.scaleConditionClassCode) && Objects.equals(scaleAuthConditionId, key.scaleAuthConditionId);
    }

    @Override
    public int hashCode() {
      return Objects.hash(scalerAuthorizationId, scaleConditionClassCode, scaleAuthConditionId);
    }
  }
}
