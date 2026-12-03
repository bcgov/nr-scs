package ca.bc.gov.nrs.scs.backend.entity.code;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.Immutable;

/**
 * {@code THE.SCALER_APPOINTMENT_TYPE}, read-only here. A code table plus an acting indicator. The
 * Appointment Types maintenance screen writes it through its PL/SQL package, and evicts the caches
 * built from this entity (AppointmentTypeService).
 */
@Entity
@Immutable
@Table(name = "SCALER_APPOINTMENT_TYPE")
public class ScalerAppointmentTypeEntity extends CodeTableEntity {

  @Id
  @Column(name = "SCALER_APPOINTMENT_TYPE", nullable = false, length = 4)
  private String code;

  @Column(name = "ACTING_IND", nullable = false, length = 1)
  private String actingInd;

  protected ScalerAppointmentTypeEntity() {
    // JPA
  }

  /** For tests: the table is read-only in the application. */
  public ScalerAppointmentTypeEntity(
      String code, String description, String actingInd, LocalDateTime effectiveDate, LocalDateTime expiryDate) {
    super(description, effectiveDate, expiryDate);
    this.code = code;
    this.actingInd = actingInd;
  }

  @Override
  public String getCode() {
    return code;
  }

  public String getActingInd() {
    return actingInd;
  }
}
