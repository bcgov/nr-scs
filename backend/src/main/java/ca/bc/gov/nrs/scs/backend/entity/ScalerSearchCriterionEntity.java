package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import java.io.Serializable;
import java.util.Objects;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.Subselect;
import org.hibernate.annotations.Synchronize;

/**
 * The scaler search's three "has any" criteria in one place: each scaler's licence types, appointment
 * types and exam/upgrade (training) types, one row per scaler, {@link #KIND_ATTRIBUTE kind} and code. The search
 * matches a criterion with {@code EXISTS} on this, as the legacy view's package did (its counts match
 * DISTINCT counts over these tables on DEV: any appointment or exam, current or not).
 */
@Entity
@Immutable
@IdClass(ScalerSearchCriterionEntity.Key.class)
@Subselect("""
    SELECT scaler_licence_no, 'L' AS kind, scaler_licence_type_code AS code FROM scaler_assigned_lic_type
    UNION
    SELECT scaler_licence_no, 'A' AS kind, scaler_appointment_type AS code FROM scaler_licence_attribute
    UNION
    SELECT scaler_licence_no, 'T' AS kind, scaler_training_type_id AS code FROM scaler_training
    """)
@Synchronize({"SCALER_ASSIGNED_LIC_TYPE", "SCALER_LICENCE_ATTRIBUTE", "SCALER_TRAINING"})
public class ScalerSearchCriterionEntity {

  /** The {@code kind} values. */
  public static final String LICENCE_TYPE = "L";
  public static final String APPOINTMENT_TYPE = "A";
  public static final String TRAINING_TYPE = "T";

  /** Attribute names, for the Specification. */
  public static final String KIND_ATTRIBUTE = "kind";
  public static final String SCALER_LICENCE_NO_ATTRIBUTE = "scalerLicenceNo";

  @Id
  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Id
  @Column(name = "KIND")
  private String kind;

  @Id
  @Column(name = "CODE")
  private String code;

  protected ScalerSearchCriterionEntity() {
    // JPA
  }

  public String getScalerLicenceNo() {
    return scalerLicenceNo;
  }

  public String getKind() {
    return kind;
  }

  public String getCode() {
    return code;
  }

  /** The composite key: the union's rows are distinct. */
  public static class Key implements Serializable {
    private String scalerLicenceNo;
    private String kind;
    private String code;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(scalerLicenceNo, key.scalerLicenceNo)
          && Objects.equals(kind, key.kind)
          && Objects.equals(code, key.code);
    }

    @Override
    public int hashCode() {
      return Objects.hash(scalerLicenceNo, kind, code);
    }
  }
}
