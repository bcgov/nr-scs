package ca.bc.gov.nrs.scs.backend.entity;

import ca.bc.gov.nrs.scs.backend.entity.scaler.TriggerAssigned;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDate;

/**
 * A {@code RISK_QUESTIONNAIRE} row (a scaler's or scale site's risk assessment), for inserting one — the
 * JPA port of {@code scs_risk_questionnaire_pkg.insert_rec}, which inserted exactly these columns.
 * {@code update_rec} is a JPQL bulk {@code UPDATE} ({@code RiskQuestionnaireWriteRepository}), so the fields
 * carry their names. Never read as a managed entity.
 *
 * <p>The trigger {@code SCS_RIQR_BR_IU_TRG} takes the id from {@code risk_questionnaire_seq}
 * ({@link TriggerAssigned} reads it back, as the package's {@code RETURNING} did), sets the timestamps and
 * revision count (not mapped), and on insert or update sets {@code start_questionnaire_date} to
 * {@code SYSDATE} when it is null. The package was passed null for it on insert, so this inserts null and
 * leaves the date to the trigger, as the package did.
 */
@Entity
@Table(name = "RISK_QUESTIONNAIRE")
public class RiskQuestionnaireEntity {

  @Id
  @TriggerAssigned
  @Column(name = "RISK_QUESTIONNAIRE_ID")
  private Long riskQuestionnaireId;

  @Column(name = "START_QUESTIONNAIRE_DATE")
  private LocalDate startQuestionnaireDate;

  @Column(name = "COMPLETED_QUESTIONNAIRE_DATE")
  private LocalDate completedQuestionnaireDate;

  @Column(name = "COMMENTS_TEXT")
  private String commentsText;

  @Column(name = "SCALER_LICENCE_NO")
  private String scalerLicenceNo;

  @Column(name = "WASTE_ASSESSMENT_AREA_ID")
  private Long wasteAssessmentAreaId;

  @Column(name = "SCALE_SITE_ID_NMBR")
  private String scaleSiteIdNmbr;

  @Column(name = "TIMBER_CRUISE_PLAN_ID")
  private Long timberCruisePlanId;

  @Column(name = "RISK_TEMPLATE_TYPE")
  private String riskTemplateType;

  @Column(name = "RISK_QUESTIONNAIRE_TEMPLATE_ID")
  private Long riskQuestionnaireTemplateId;

  @Column(name = "TIMBER_CRUISE_PARTICIPANT_ID")
  private Long timberCruiseParticipantId;

  @Column(name = "CHECK_RECOMMEND_IND")
  private String checkRecommendInd;

  @Column(name = "CRUISE_PLAN_STAGE_CODE")
  private String cruisePlanStageCode;

  @Column(name = "ENTRY_USERID", updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID")
  private String updateUserid;

  protected RiskQuestionnaireEntity() {
    // JPA
  }

  /**
   * The row the create path's {@code insert_rec} call inserted: the owner (scaler or scale site), the
   * template, the comments and the user ids; every other column null, as it was passed.
   */
  public static RiskQuestionnaireEntity forInsert(
      String scalerLicenceNo,
      String scaleSiteIdNmbr,
      String riskTemplateType,
      Long templateId,
      String comments,
      String userId) {
    RiskQuestionnaireEntity entity = new RiskQuestionnaireEntity();
    entity.commentsText = comments;
    entity.scalerLicenceNo = scalerLicenceNo;
    entity.scaleSiteIdNmbr = scaleSiteIdNmbr;
    entity.riskTemplateType = riskTemplateType;
    entity.riskQuestionnaireTemplateId = templateId;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  /** The id the trigger assigned, once the row is inserted. */
  public Long getRiskQuestionnaireId() {
    return riskQuestionnaireId;
  }
}
