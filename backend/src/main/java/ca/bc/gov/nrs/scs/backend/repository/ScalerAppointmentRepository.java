package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentCommand;
import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The Appointments tab's data access ({@code SCALER_LICENCE_ATTRIBUTE}), through JPA: the reads
 * ({@link ScalerAppointmentReadRepository}) and the writes ({@link ScalerWriteRepository}), each a port of
 * {@code scs_scaler_licence_attribt_pkg}. The write methods return the row as the package's
 * {@code RETURN select_rec(…)} did.
 */
@Repository
public class ScalerAppointmentRepository {

  private static final String NO_ROW = "Stored procedure did not return an appointment row.";

  private final ScalerAppointmentReadRepository reads;
  private final ScalerWriteRepository writes;

  public ScalerAppointmentRepository(ScalerAppointmentReadRepository reads, ScalerWriteRepository writes) {
    this.reads = reads;
    this.writes = writes;
  }

  /** {@code search_recs} by licence, now through JPA ({@link ScalerAppointmentReadRepository}). */
  public List<ScalerAppointmentRecord> findByScalerLicenceNo(String scalerLicenceNo) {
    return reads.findByScalerLicenceNo(scalerLicenceNo);
  }

  /** {@code select_rec}, now through JPA ({@link ScalerAppointmentReadRepository}). */
  public ScalerAppointmentRecord findById(Long scalerLicenceAttributeId) {
    return reads.findById(scalerLicenceAttributeId);
  }

  /**
   * {@code insert_rec}: the appointment with no cancellation (the package was passed nulls for both), its
   * id from the trigger's sequence; then {@code select_rec} of that id.
   */
  public ScalerAppointmentRecord insert(String scalerLicenceNo, ScalerAppointmentCommand command) {
    Long id = writes.insertAppointment(scalerLicenceNo, command);
    return AbstractJpaWriteRepository.requireRow(reads.findById(id), "insert_rec", NO_ROW);
  }

  /** {@code update_rec}, then {@code select_rec} of the id. */
  public ScalerAppointmentRecord update(
      String scalerLicenceNo,
      Long scalerLicenceAttributeId,
      ScalerAppointmentCommand command
  ) {
    writes.updateAppointment(scalerLicenceNo, scalerLicenceAttributeId, command);
    return AbstractJpaWriteRepository.requireRow(
        reads.findById(scalerLicenceAttributeId), "update_rec", NO_ROW);
  }

  /** {@code delete_rec}. */
  public void delete(Long scalerLicenceAttributeId) {
    writes.deleteAppointment(scalerLicenceAttributeId);
  }
}
