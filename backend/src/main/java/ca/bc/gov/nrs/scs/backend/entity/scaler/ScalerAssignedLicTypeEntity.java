package ca.bc.gov.nrs.scs.backend.entity.scaler;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

/**
 * A {@code SCALER_ASSIGNED_LIC_TYPE} row (a licence type on a scaler's licence), for inserting one — the
 * JPA port of {@code scs_scaler_assignd_lic_typ_pkg.insert_rec}: the key and the user ids, as it
 * inserted them. The trigger {@code SCS_SLCT_BR_IU_TRG} sets the timestamps and revision count.
 */
@Entity
@Table(name = "SCALER_ASSIGNED_LIC_TYPE")
@IdClass(ScalerAssignedLicTypeEntity.Key.class)
public class ScalerAssignedLicTypeEntity {

  @Id
  @Column(name = "SCALER_LICENCE_NO", length = 4)
  private String scalerLicenceNo;

  @Id
  @Column(name = "SCALER_LICENCE_TYPE_CODE", length = 4)
  private String scalerLicenceTypeCode;

  @Column(name = "ENTRY_USERID", length = 30, updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID", length = 30)
  private String updateUserid;

  protected ScalerAssignedLicTypeEntity() {
    // JPA
  }

  public static ScalerAssignedLicTypeEntity forInsert(String scalerLicenceNo, String typeCode, String userId) {
    ScalerAssignedLicTypeEntity entity = new ScalerAssignedLicTypeEntity();
    entity.scalerLicenceNo = scalerLicenceNo;
    entity.scalerLicenceTypeCode = typeCode;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getScalerLicenceTypeCode() {
    return scalerLicenceTypeCode;
  }

  /** The primary key {@code SLCT_PK}: licence and type. */
  public static class Key implements Serializable {
    private String scalerLicenceNo;
    private String scalerLicenceTypeCode;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(scalerLicenceNo, key.scalerLicenceNo)
          && Objects.equals(scalerLicenceTypeCode, key.scalerLicenceTypeCode);
    }

    @Override
    public int hashCode() {
      return Objects.hash(scalerLicenceNo, scalerLicenceTypeCode);
    }
  }
}
