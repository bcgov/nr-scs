package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSearchResult;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * One scaler risk assessment's header (the detail page's licence, client, rating and level), read by id
 * through {@code scs_risk_scaler_vw_pkg.search_recs}. The search itself is
 * {@link ScalerRiskAssessmentSearchRepository} (JPA).
 *
 * <p>Kept on JDBC on purpose: the update and create paths re-read the header after their PL/SQL save,
 * in the same transaction, to pick up the level the view derives from the new responses. A JPA entity
 * read earlier in that transaction would come back from the persistence context with its pre-save
 * values.
 */
@Repository
public class ScalerRiskAssessmentRepository extends AbstractRepository {

  private static final String SCS_RISK_SCALER_VW_PKG = "scs_risk_scaler_vw_pkg";

  public ScalerRiskAssessmentRepository(JdbcTemplate jdbcTemplate) {
    super(jdbcTemplate);
  }

  /** The assessment's header, or null when no row of the view has that id. */
  public ScalerRiskAssessmentSearchResult getScalerRiskAssessment(Long riskQuestionnaireId) {
    List<ScalerRiskAssessmentSearchResult> matches = queryCursorCall(
        buildSearchRecsCall(SCS_RISK_SCALER_VW_PKG, 24),
        cs -> ParameterBinder.afterReturn(cs)
            .longValue(riskQuestionnaireId)
            .nullNumeric()                    // risk_rating
            .nullString()                     // scaler_licence_no
            .nullNumeric()                    // version_no
            .nullNumeric()                    // max_risk_rating
            .nullString()                     // rating_description
            .nullString()                     // risk_type_code
            .nullString()                     // code_description
            .nullNumeric()                    // range_low_value
            .nullNumeric()                    // range_high_value
            .nullNumeric()                    // num_resp
            .nullNumeric()                    // quest_count
            .nullString()                     // complete_ind
            .nullString()                     // org_unit_name
            .nullNumeric()                    // org_unit_no
            .nullString()                     // client_number
            .nullString()                     // client_name
            .nullString()                     // licence_type
            .nullString()                     // scaler_client_loc
            .nullString()                     // scalar_training_type
            .nullString()                     // scaler_licence_type_code
            .nullString()                     // scaler_appointment_type
            .intValue(1)                      // primary sort: assessment id
            .intValue(0),                     // no secondary sort
        rs -> {
          List<ScalerRiskAssessmentSearchResult> out = new ArrayList<>();
          while (rs.next()) {
            out.add(
                new ScalerRiskAssessmentSearchResult()
                    .riskQuestionnaireId(getLongNullable(rs, "risk_questionnaire_id"))
                    .riskRating(rs.getBigDecimal("risk_rating"))
                    .maxRiskRating(rs.getBigDecimal("max_risk_rating"))
                    .numResp(rs.getBigDecimal("num_resp"))
                    .questCount(rs.getBigDecimal("quest_count"))
                    .riskTypeCode(rs.getString("risk_type_code"))
                    .codeDescription(rs.getString("code_description"))
                    .rangeLowValue(getIntNullable(rs, "range_low_value"))
                    .rangeHighValue(getIntNullable(rs, "range_high_value"))
                    .versionNo(getLongNullable(rs, "version_no"))
                    .scalerLicenceNo(rs.getString("scaler_licence_no"))
                    .scalerClientLoc(rs.getString("scaler_client_loc"))
                    .orgUnitName(rs.getString("org_unit_name"))
                    .clientName(rs.getString("client_name")));
          }
          return out;
        });
    return matches.isEmpty() ? null : matches.get(0);
  }
}
