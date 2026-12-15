package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import jakarta.persistence.Tuple;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * The Appointments tab's reads through JPA, a faithful port of {@code scs_scaler_licence_attribt_pkg}'s
 * {@code search_recs} and {@code select_rec} (table {@code SCALER_LICENCE_ATTRIBUTE}, granted to
 * {@code FSA_SCS_READ_WRITE_ROLE}). {@link ScalerAppointmentRepository}'s reads delegate here; its writes
 * go through JPA too ({@link ScalerWriteRepository}).
 */
@Repository
public class ScalerAppointmentReadRepository extends AbstractJpaReadRepository {

  /** The columns both procedures selected. */
  static final String SELECT = """
      SELECT a.scalerLicenceAttributeId AS id, a.scalerLicenceNo AS licence,
             a.scalerAppointmentType AS appointmentType, a.scaleGradingSystemCode AS gradingSystem,
             a.orgUnitNo AS orgUnitNo, a.provinceWideInd AS provinceWideInd, a.issuedDate AS issuedDate,
             a.expiryDate AS expiryDate, a.cancellationDate AS cancellationDate,
             a.cancellationReasonTxt AS cancellationReason, a.entryTimestamp AS entryTimestamp,
             a.entryUserid AS entryUserid, a.updateTimestamp AS updateTimestamp,
             a.updateUserid AS updateUserid, a.revisionCount AS revisionCount
      FROM ScalerLicenceAttributeEntity a""";

  /** {@code search_recs}' {@code ORDER BY expiry_date desc}: Oracle's DESC puts no expiry first. */
  static final String ORDER_BY = " ORDER BY a.expiryDate DESC NULLS FIRST";

  /**
   * {@code search_recs} with only the licence given: every appointment whose licence is {@code LIKE} it,
   * latest expiry first (none first).
   */
  public List<ScalerAppointmentRecord> findByScalerLicenceNo(String scalerLicenceNo) {
    return query(SELECT, new Where().like("a.scalerLicenceNo", "licence", scalerLicenceNo), ORDER_BY)
        .getResultList().stream().map(ScalerAppointmentReadRepository::map).toList();
  }

  /** {@code select_rec}: the appointment whose id {@code =} the one given, or null. */
  public ScalerAppointmentRecord findById(Long scalerLicenceAttributeId) {
    if (scalerLicenceAttributeId == null) {
      return null; // "= NULL" matches no row
    }
    return first(query(SELECT, new Where().eq("a.scalerLicenceAttributeId", "id", scalerLicenceAttributeId), ""))
        .map(ScalerAppointmentReadRepository::map)
        .orElse(null);
  }

  /** As {@code ScalerAppointmentRepository}'s JDBC mapper mapped a row. */
  static ScalerAppointmentRecord map(Tuple a) {
    return new ScalerAppointmentRecord(
        a.get("id", Long.class),
        a.get("licence", String.class),
        a.get("appointmentType", String.class),
        a.get("gradingSystem", String.class),
        a.get("orgUnitNo", Long.class),
        YesNo.fromCode(a.get("provinceWideInd", String.class)),
        a.get("issuedDate", LocalDate.class),
        a.get("expiryDate", LocalDate.class),
        a.get("cancellationDate", LocalDate.class),
        a.get("cancellationReason", String.class),
        utc(a.get("entryTimestamp", LocalDateTime.class)),
        a.get("entryUserid", String.class),
        utc(a.get("updateTimestamp", LocalDateTime.class)),
        a.get("updateUserid", String.class),
        a.get("revisionCount", Long.class));
  }
}
