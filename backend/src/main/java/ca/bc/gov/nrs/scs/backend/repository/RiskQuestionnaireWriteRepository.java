package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils.currentUserIdOrSystem;

import ca.bc.gov.nrs.scs.backend.dto.QuestionnaireRow;
import ca.bc.gov.nrs.scs.backend.entity.RiskQuestionResponseEntity;
import ca.bc.gov.nrs.scs.backend.entity.RiskQuestionnaireEntity;
import org.springframework.stereotype.Repository;

/**
 * A risk assessment's writes through JPA — a faithful port of {@code scs_risk_questionnaire_pkg}
 * ({@code insert_rec}, {@code update_rec}) and {@code scs_risk_question_respons_pkg} ({@code insert_rec},
 * {@code update_rec}, {@code delete_rec}), shared by the scaler and scale site risk assessments.
 *
 * <p><b>What the packages did.</b> Each {@code insert_rec} / {@code update_rec} is a plain
 * {@code INSERT} / {@code UPDATE … SET <every column it took but entry_userid> WHERE <id>} of its parameters,
 * then {@code RETURN select_rec(id)}; {@code delete_rec} a plain {@code DELETE} by id. No revision-count
 * check, no row-count check, no application error. The triggers ({@code SCS_RIQR_BR_IU_TRG},
 * {@code SCS_RQRS_BR_IU_TRG}) assign the ids from their sequences, set the timestamps and revision count,
 * keep the user ids given, and (questionnaire) fill a null {@code start_questionnaire_date} with
 * {@code SYSDATE}. None of that is written here. Entry and update user are the signed-in user, as the
 * package calls were given them.
 */
@Repository
public class RiskQuestionnaireWriteRepository extends AbstractJpaWriteRepository {

  private static final String ID = "id";

  /** {@code scs_risk_questionnaire_pkg.insert_rec}; returns the id its trigger assigned. */
  public Long insertQuestionnaire(
      String scalerLicenceNo, String scaleSiteIdNmbr, String riskTemplateType, Long templateId, String comments) {
    return insert(RiskQuestionnaireEntity.forInsert(
        scalerLicenceNo, scaleSiteIdNmbr, riskTemplateType, templateId, comments, currentUserIdOrSystem()))
        .getRiskQuestionnaireId();
  }

  /**
   * {@code scs_risk_questionnaire_pkg.update_rec} with {@code existing}'s columns (as {@code select_rec}
   * read them) and the new comments: every column it took but the id (its key, rewritten unchanged) and
   * {@code entry_userid} (never written). Returns the rows updated.
   */
  public int updateQuestionnaire(QuestionnaireRow existing, String comments) {
    return execute(entityManager().createQuery("""
            UPDATE RiskQuestionnaireEntity q
            SET q.startQuestionnaireDate = :started, q.completedQuestionnaireDate = :completed,
                q.commentsText = :comments, q.scalerLicenceNo = :licence,
                q.wasteAssessmentAreaId = :wasteArea, q.scaleSiteIdNmbr = :site,
                q.timberCruisePlanId = :cruisePlan, q.riskTemplateType = :templateType,
                q.riskQuestionnaireTemplateId = :template,
                q.timberCruiseParticipantId = :participant, q.checkRecommendInd = :checkRecommend,
                q.cruisePlanStageCode = :stage, q.updateUserid = :user
            WHERE q.riskQuestionnaireId = :id""")
        .setParameter("started", existing.startQuestionnaireDate())
        .setParameter("completed", existing.completedQuestionnaireDate())
        .setParameter("comments", comments)
        .setParameter("licence", existing.scalerLicenceNo())
        .setParameter("wasteArea", existing.wasteAssessmentAreaId())
        .setParameter("site", existing.scaleSiteIdNmbr())
        .setParameter("cruisePlan", existing.timberCruisePlanId())
        .setParameter("templateType", existing.riskTemplateType())
        .setParameter("template", existing.templateId())
        .setParameter("participant", existing.timberCruiseParticipantId())
        .setParameter("checkRecommend", existing.checkRecommendInd())
        .setParameter("stage", existing.cruisePlanStageCode())
        .setParameter("user", currentUserIdOrSystem())
        .setParameter(ID, existing.riskQuestionnaireId()));
  }

  /** {@code scs_risk_question_respons_pkg.insert_rec}; returns the id its trigger assigned. */
  public Long insertResponse(Long riskQuestionnaireId, Long questionId, Long answerId) {
    return insert(RiskQuestionResponseEntity.forInsert(
        riskQuestionnaireId, questionId, answerId, currentUserIdOrSystem()))
        .getRiskQuestionResponseId();
  }

  /**
   * {@code scs_risk_question_respons_pkg.update_rec}: the questionnaire, question and answer and
   * {@code update_userid}, on the id. Returns the rows updated.
   */
  public int updateResponse(Long responseId, Long riskQuestionnaireId, Long questionId, Long answerId) {
    return execute(entityManager().createQuery("""
            UPDATE RiskQuestionResponseEntity r
            SET r.riskQuestionnaireId = :questionnaire, r.riskQuestionId = :question,
                r.riskValidAnswerId = :answer, r.updateUserid = :user
            WHERE r.riskQuestionResponseId = :id""")
        .setParameter("questionnaire", riskQuestionnaireId)
        .setParameter("question", questionId)
        .setParameter("answer", answerId)
        .setParameter("user", currentUserIdOrSystem())
        .setParameter(ID, responseId));
  }

  /** {@code scs_risk_question_respons_pkg.delete_rec}: the response by id; none is not an error. */
  public void deleteResponse(Long responseId) {
    execute(entityManager().createQuery(
            "DELETE FROM RiskQuestionResponseEntity r WHERE r.riskQuestionResponseId = :id")
        .setParameter(ID, responseId));
  }
}
