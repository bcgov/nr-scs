package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchResult;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * One scale site risk assessment's header (the detail page's site, owner, rating and level), read by id
 * through {@code scs_risk_scale_site_vw_pkg.search_recs}. The search itself is
 * {@link ScaleSiteRiskAssessmentSearchRepository} (JPA).
 *
 * <p>Kept on JDBC on purpose: the update and create paths re-read the header after their PL/SQL save,
 * in the same transaction, to pick up the level the view derives from the new responses. A JPA entity
 * read earlier in that transaction would come back from the persistence context with its pre-save
 * values.
 */
@Repository
public class ScaleSiteRiskAssessmentRepository extends AbstractRepository {

  private static final String RISK_SCALE_SITE_VW_PKG = "scs_risk_scale_site_vw_pkg";

  public ScaleSiteRiskAssessmentRepository(JdbcTemplate jdbcTemplate) {
    super(jdbcTemplate);
  }

  /** The assessment's header, or null when no row of the view has that id. */
  public ScaleSiteRiskAssessmentSearchResult getScaleSiteRiskAssessment(Long riskQuestionnaireId) {
    List<ScaleSiteRiskAssessmentSearchResult> matches = queryCursorCall(
        buildSearchRecsCall(RISK_SCALE_SITE_VW_PKG, 24),
        cs -> ParameterBinder.afterReturn(cs)
            .longValue(riskQuestionnaireId)
            .nullNumeric()                                   // risk_rating
            .nullString()                                    // scale_site_id_nmbr
            .nullNumeric()                                   // version_no
            .nullNumeric()                                   // max_risk_rating
            .nullString()                                    // rating_description
            .nullString()                                    // risk_type_code
            .nullString()                                    // code_description
            .nullNumeric()                                   // range_low_value
            .nullNumeric()                                   // range_high_value
            .nullNumeric()                                   // num_resp
            .nullNumeric()                                   // quest_count
            .nullString()                                    // complete_ind
            .nullNumeric()                                   // org_unit_no
            .nullString()                                    // method_type_code_name
            .nullString()                                    // ws
            .nullString()                                    // ps
            .nullString()                                    // sf
            .nullString()                                    // owner_client_number
            .nullString()                                    // owner_client_locn_code
            .nullString()                                    // site_name
            .nullString()                                    // district
            .intValue(1)                                     // primary sort: assessment id
            .intValue(0),                                    // no secondary sort
        rs -> {
          List<ScaleSiteRiskAssessmentSearchResult> out = new ArrayList<>();
          while (rs.next()) {
            out.add(new ScaleSiteRiskAssessmentSearchResult()
                .riskQuestionnaireId(getLongNullable(rs, "risk_questionnaire_id"))
                .riskRating(rs.getBigDecimal("risk_rating"))
                .scaleSiteIdNmbr(rs.getString("scale_site_id_nmbr"))
                .versionNo(getLongNullable(rs, "version_no"))
                .maxRiskRating(rs.getBigDecimal("max_risk_rating"))
                .ratingDescription(rs.getString("rating_description"))
                .riskTypeCode(rs.getString("risk_type_code"))
                .codeDescription(rs.getString("code_description"))
                .rangeLowValue(getIntNullable(rs, "range_low_value"))
                .rangeHighValue(getIntNullable(rs, "range_high_value"))
                .numResp(rs.getBigDecimal("num_resp"))
                .questCount(rs.getBigDecimal("quest_count"))
                .completeInd(rs.getString("complete_ind"))
                .orgUnitNo(getLongNullable(rs, "org_unit_no"))
                .methodTypeCodeName(rs.getString("method_type_code_name"))
                .ownerClientNumber(rs.getString("owner_client_number"))
                .ownerClientLocnCode(rs.getString("owner_client_locn_code"))
                .siteName(rs.getString("site_name"))
                .district(rs.getString("district")));
          }
          return out;
        });
    return matches.isEmpty() ? null : matches.get(0);
  }
}
