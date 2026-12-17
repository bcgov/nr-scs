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
 * A {@code SCALE_JOB_FUNCTION} row, for inserting one — the JPA port of {@code scs_scale_job_function_pkg.insert_rec}: the key and the
 * user ids, as it inserted them. The trigger {@code SCS_SJBF_BR_IU_TRG} sets the timestamps and revision count, so
 * they are not mapped. Its {@code delete_rec} is a JPQL bulk {@code DELETE} on the key
 * ({@code ScalerAuthorizationWriteRepository}).
 */
@Entity
@Table(name = "SCALE_JOB_FUNCTION")
@IdClass(ScaleJobFunctionEntity.Key.class)
public class ScaleJobFunctionEntity extends UserStampedEntity {

  @Id
  @Column(name = "SCALER_AUTHORIZATION_ID")
  private Long scalerAuthorizationId;

  @Id
  @Column(name = "SCALE_METHOD_TYPE_CODE", length = 4)
  private String scaleMethodTypeCode;

  protected ScaleJobFunctionEntity() {
    // JPA
  }

  public static ScaleJobFunctionEntity forInsert(Long scalerAuthorizationId, String scaleMethodTypeCode, String userId) {
    ScaleJobFunctionEntity entity = new ScaleJobFunctionEntity();
    entity.scalerAuthorizationId = scalerAuthorizationId;
    entity.scaleMethodTypeCode = scaleMethodTypeCode;
    entity.stampUser(userId);
    return entity;
  }

  /** The primary key: authorization and scale method type. */
  public static class Key implements Serializable {
    private Long scalerAuthorizationId;
    private String scaleMethodTypeCode;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(scalerAuthorizationId, key.scalerAuthorizationId) && Objects.equals(scaleMethodTypeCode, key.scaleMethodTypeCode);
    }

    @Override
    public int hashCode() {
      return Objects.hash(scalerAuthorizationId, scaleMethodTypeCode);
    }
  }
}
