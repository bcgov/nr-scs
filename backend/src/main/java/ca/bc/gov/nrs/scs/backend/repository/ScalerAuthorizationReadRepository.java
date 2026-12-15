package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationDetail;
import jakarta.persistence.Tuple;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.stereotype.Repository;

/**
 * The Authorizations tab's list read through JPA, a faithful port of
 * {@code scs_scaler_authorization_pkg.search_recs} (table {@code SCALER_AUTHORIZATION}, granted to
 * {@code FSA_SCS_READ_WRITE_ROLE}). {@link ScalerAuthorizationRepository#listScalerAuthorizationsByLicence}
 * takes its base rows from here and still enriches them through the packages (authorized sites, letter).
 */
@Repository
public class ScalerAuthorizationReadRepository extends AbstractJpaReadRepository {

  /**
   * {@code search_recs} with only the licence given: every authorization whose licence is {@code LIKE} it,
   * in the package's {@code ORDER BY STATUS ASC, authorization_expiry_date DESC}, where {@code STATUS} is
   * its inline view's {@code CASE} against {@code SYSDATE} — reproduced as written, {@code SYSDATE}
   * included, so the database's clock decides as before. As strings, ACTIVE &lt; CANCELLED &lt; ERROR &lt;
   * EXPIRED. The status is only the order here; the tab's status is still worked out in Java.
   */
  public List<ScalerAuthorizationDetail> findByScalerLicenceNo(String scalerLicenceNo) {
    return query("""
        SELECT a.scalerAuthorizationId AS id, a.scalerLicenceNo AS licence, a.orgUnitNo AS orgUnitNo,
               a.districtWideInd AS districtWideInd, a.letterArcsFileNumber AS letterArcsFileNumber,
               a.authorizationEffectiveDate AS effectiveDate, a.authorizationExpiryDate AS expiryDate,
               a.expiryNotificationInd AS expiryNotificationInd, a.cancellationDate AS cancellationDate,
               a.cancellationReasonTxt AS cancellationReason, a.entryTimestamp AS entryTimestamp,
               a.entryUserid AS entryUserid, a.updateTimestamp AS updateTimestamp,
               a.updateUserid AS updateUserid, a.revisionCount AS revisionCount
        FROM ScalerAuthorizationEntity a""",
        new Where().like("a.scalerLicenceNo", "licence", scalerLicenceNo),
        " ORDER BY CASE"
            + " WHEN sysdate >= a.cancellationDate THEN 'CANCELLED'"
            + " WHEN sysdate >= a.authorizationExpiryDate THEN 'EXPIRED'"
            + " WHEN sysdate BETWEEN a.authorizationEffectiveDate AND a.authorizationExpiryDate THEN 'ACTIVE'"
            + " ELSE 'ERROR'"
            + " END ASC, a.authorizationExpiryDate DESC NULLS FIRST")
        .getResultList().stream().map(ScalerAuthorizationReadRepository::map).toList();
  }

  /** As {@code ScalerAuthorizationRepository.mapScalerAuthorizationRow} mapped a row. */
  private static ScalerAuthorizationDetail map(Tuple a) {
    ScalerAuthorizationDetail detail = new ScalerAuthorizationDetail();
    detail.setScalerAuthorizationId(a.get("id", Long.class));
    detail.setScalerLicenceNo(a.get("licence", String.class));
    detail.setOrgUnitNo(a.get("orgUnitNo", Long.class));
    detail.setDistrictWideInd(a.get("districtWideInd", String.class));
    detail.setLetterArcsFileNumber(a.get("letterArcsFileNumber", String.class));
    detail.setAuthorizationEffectiveDate(a.get("effectiveDate", LocalDate.class));
    detail.setAuthorizationExpiryDate(a.get("expiryDate", LocalDate.class));
    detail.setExpiryNotificationInd(a.get("expiryNotificationInd", String.class));
    detail.setCancellationDate(a.get("cancellationDate", LocalDate.class));
    detail.setCancellationReasonTxt(a.get("cancellationReason", String.class));
    detail.setEntryTimestamp(JsonNullable.of(utc(a.get("entryTimestamp", LocalDateTime.class))));
    detail.setEntryUserid(JsonNullable.of(a.get("entryUserid", String.class)));
    detail.setUpdateTimestamp(JsonNullable.of(utc(a.get("updateTimestamp", LocalDateTime.class))));
    detail.setUpdateUserid(JsonNullable.of(a.get("updateUserid", String.class)));
    detail.setRevisionCount(JsonNullable.of(a.get("revisionCount", Long.class)));
    return detail;
  }
}
