package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils.currentUserIdOrSystem;

import ca.bc.gov.nrs.scs.backend.domain.authorization.ScalerAuthorizationRecord;
import ca.bc.gov.nrs.scs.backend.entity.scaler.AuthorizedForestProductEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScaleJobFunctionEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerAuthorizationConditionEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerAuthorizationEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerAuthorizedSiteEntity;
import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationCreate;
import org.springframework.stereotype.Repository;

/**
 * The scaler authorization's writes through JPA — a faithful port of the {@code insert_rec} /
 * {@code update_rec} / {@code delete_rec} of {@code scs_scaler_authorization_pkg} ({@code SCALER_AUTHORIZATION})
 * and of its four association packages: {@code scs_scaler_authorztn_cndtn_pkg}
 * ({@code SCALER_AUTHORIZATION_CONDITION}), {@code scs_scale_job_function_pkg} ({@code SCALE_JOB_FUNCTION}),
 * {@code scs_authorized_forst_prdct_pkg} ({@code AUTHORIZED_FOREST_PRODUCT}) and
 * {@code scs_scaler_authorized_site_pkg} ({@code SCALER_AUTHORIZED_SITE}).
 *
 * <p><b>What the packages did.</b> Each {@code insert_rec} is a plain {@code INSERT} of its parameters
 * then a re-select by key; {@code update_rec} (the authorization's only) a plain
 * {@code UPDATE … SET <every column but entry_userid> WHERE scaler_authorization_id = :id}, then a
 * re-select; each {@code delete_rec} a plain {@code DELETE} by key. No revision-count check, no row-count
 * check, no application error. Each table's {@code BEFORE INSERT OR UPDATE} trigger sets the timestamps
 * and revision count, keeps the user ids given ({@code NVL}), and on {@code SCALER_AUTHORIZATION}
 * ({@code SCS_SCAU_BR_IU_TRG}) takes the id from {@code scaler_authorization_seq}. None of that is written
 * here; the id is read back ({@code @TriggerAssigned}). Entry and update user are the signed-in user, as
 * the package calls were given them.
 *
 * <p>The re-selects stay with the caller ({@code ScalerAuthorizationRepository}), which still reads
 * {@code select_rec} through the package.
 */
@Repository
public class ScalerAuthorizationWriteRepository extends AbstractJpaWriteRepository {

  private static final String ID = "id";
  private static final String CODE = "code";

  /** {@code scs_scaler_authorization_pkg.insert_rec}; returns the id its trigger assigned. */
  public Long insertAuthorization(ScalerAuthorizationCreate req) {
    return insert(ScalerAuthorizationEntity.forInsert(
        req.getScalerLicenceNo(),
        req.getOrgUnitNo(),
        req.getDistrictWideInd(),
        req.getLetterArcsFileNumber(),
        req.getAuthorizationEffectiveDate(),
        req.getAuthorizationExpiryDate(),
        req.getExpiryNotificationInd(),
        req.getCancellationDate(),
        req.getCancellationReasonTxt(),
        currentUserIdOrSystem()))
        .getScalerAuthorizationId();
  }

  /**
   * {@code scs_scaler_authorization_pkg.update_rec}: every column it took but the id (its key, rewritten
   * unchanged) and {@code entry_userid} (a parameter it never wrote). Returns the rows updated.
   */
  public int updateAuthorization(ScalerAuthorizationRecord saRecord) {
    return execute(entityManager().createQuery("""
            UPDATE ScalerAuthorizationEntity a
            SET a.scalerLicenceNo = :licence, a.orgUnitNo = :orgUnit, a.districtWideInd = :districtWide,
                a.letterArcsFileNumber = :arcs, a.authorizationEffectiveDate = :effective,
                a.authorizationExpiryDate = :expiry, a.expiryNotificationInd = :notification,
                a.cancellationDate = :cancelled, a.cancellationReasonTxt = :reason, a.updateUserid = :user
            WHERE a.scalerAuthorizationId = :id""")
        .setParameter("licence", saRecord.scalerLicenceNo())
        .setParameter("orgUnit", saRecord.orgUnitNo())
        .setParameter("districtWide", saRecord.districtWideInd())
        .setParameter("arcs", saRecord.letterArcsFileNumber())
        .setParameter("effective", saRecord.authorizationEffectiveDate())
        .setParameter("expiry", saRecord.authorizationExpiryDate())
        .setParameter("notification", saRecord.expiryNotificationInd())
        .setParameter("cancelled", saRecord.cancellationDate())
        .setParameter("reason", saRecord.cancellationReasonTxt())
        .setParameter("user", currentUserIdOrSystem())
        .setParameter(ID, saRecord.scalerAuthorizationId()));
  }

  /** {@code scs_scaler_authorization_pkg.delete_rec}: the authorization by id; none is not an error. */
  public void deleteAuthorization(Long scalerAuthorizationId) {
    execute(entityManager().createQuery(
            "DELETE FROM ScalerAuthorizationEntity a WHERE a.scalerAuthorizationId = :id")
        .setParameter(ID, scalerAuthorizationId));
  }

  // ---------------------------------------------------------------- associations: inserts

  /** {@code scs_scaler_authorztn_cndtn_pkg.insert_rec}. */
  public void insertCondition(Long scalerAuthorizationId, String classCode, Long conditionId) {
    insert(ScalerAuthorizationConditionEntity.forInsert(
        scalerAuthorizationId, classCode, conditionId, currentUserIdOrSystem()));
  }

  /** {@code scs_scale_job_function_pkg.insert_rec}. */
  public void insertJobFunction(Long scalerAuthorizationId, String scaleMethodTypeCode) {
    insert(ScaleJobFunctionEntity.forInsert(scalerAuthorizationId, scaleMethodTypeCode, currentUserIdOrSystem()));
  }

  /** {@code scs_authorized_forst_prdct_pkg.insert_rec}. */
  public void insertForestProduct(Long scalerAuthorizationId, String scaleProductCode) {
    insert(AuthorizedForestProductEntity.forInsert(scalerAuthorizationId, scaleProductCode, currentUserIdOrSystem()));
  }

  /** {@code scs_scaler_authorized_site_pkg.insert_rec}. */
  public void insertScaleSite(Long scalerAuthorizationId, String scaleSiteIdNmbr) {
    insert(ScalerAuthorizedSiteEntity.forInsert(scalerAuthorizationId, scaleSiteIdNmbr, currentUserIdOrSystem()));
  }

  // ---------------------------------------------------------------- associations: deletes (none is not an error)

  /** {@code scs_scaler_authorztn_cndtn_pkg.delete_rec}: by authorization, class code and condition id. */
  public void deleteCondition(Long scalerAuthorizationId, String classCode, Long conditionId) {
    execute(entityManager().createQuery("""
            DELETE FROM ScalerAuthorizationConditionEntity c
            WHERE c.scalerAuthorizationId = :id AND c.scaleConditionClassCode = :code
              AND c.scaleAuthConditionId = :condition""")
        .setParameter(ID, scalerAuthorizationId)
        .setParameter(CODE, classCode)
        .setParameter("condition", conditionId));
  }

  /** {@code scs_scale_job_function_pkg.delete_rec}. */
  public void deleteJobFunction(Long scalerAuthorizationId, String scaleMethodTypeCode) {
    execute(entityManager().createQuery("""
            DELETE FROM ScaleJobFunctionEntity j
            WHERE j.scalerAuthorizationId = :id AND j.scaleMethodTypeCode = :code""")
        .setParameter(ID, scalerAuthorizationId)
        .setParameter(CODE, scaleMethodTypeCode));
  }

  /** {@code scs_authorized_forst_prdct_pkg.delete_rec}. */
  public void deleteForestProduct(Long scalerAuthorizationId, String scaleProductCode) {
    execute(entityManager().createQuery("""
            DELETE FROM AuthorizedForestProductEntity p
            WHERE p.scalerAuthorizationId = :id AND p.scaleProductCode = :code""")
        .setParameter(ID, scalerAuthorizationId)
        .setParameter(CODE, scaleProductCode));
  }

  /** {@code scs_scaler_authorized_site_pkg.delete_rec}. */
  public void deleteScaleSite(Long scalerAuthorizationId, String scaleSiteIdNmbr) {
    execute(entityManager().createQuery("""
            DELETE FROM ScalerAuthorizedSiteEntity s
            WHERE s.scalerAuthorizationId = :id AND s.scaleSiteIdNmbr = :code""")
        .setParameter(ID, scalerAuthorizationId)
        .setParameter(CODE, scaleSiteIdNmbr));
  }
}
