package ca.bc.gov.nrs.scs.backend.entity;

import ca.bc.gov.nrs.scs.backend.entity.scaler.TriggerAssigned;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A {@code RISK_QUESTION_RESPONSE} row (one answered question of a risk assessment), for inserting one —
 * the JPA port of {@code scs_risk_question_respons_pkg.insert_rec}, which inserted exactly these columns.
 * {@code update_rec} / {@code delete_rec} are JPQL bulk statements ({@code RiskQuestionnaireWriteRepository}).
 *
 * <p>The trigger {@code SCS_RQRS_BR_IU_TRG} takes the id from {@code risk_question_response_seq}
 * ({@link TriggerAssigned} reads it back) and sets the timestamps and revision count, which are not mapped.
 */
@Entity
@Table(name = "RISK_QUESTION_RESPONSE")
public class RiskQuestionResponseEntity extends UserStampedEntity {

  @Id
  @TriggerAssigned
  @Column(name = "RISK_QUESTION_RESPONSE_ID")
  private Long riskQuestionResponseId;

  @Column(name = "RISK_QUESTIONNAIRE_ID")
  private Long riskQuestionnaireId;

  @Column(name = "RISK_QUESTION_ID")
  private Long riskQuestionId;

  @Column(name = "RISK_VALID_ANSWER_ID")
  private Long riskValidAnswerId;

  protected RiskQuestionResponseEntity() {
    // JPA
  }

  public static RiskQuestionResponseEntity forInsert(
      Long riskQuestionnaireId, Long riskQuestionId, Long riskValidAnswerId, String userId) {
    RiskQuestionResponseEntity entity = new RiskQuestionResponseEntity();
    entity.riskQuestionnaireId = riskQuestionnaireId;
    entity.riskQuestionId = riskQuestionId;
    entity.riskValidAnswerId = riskValidAnswerId;
    entity.stampUser(userId);
    return entity;
  }

  /** The id the trigger assigned, once the row is inserted. */
  public Long getRiskQuestionResponseId() {
    return riskQuestionResponseId;
  }
}
