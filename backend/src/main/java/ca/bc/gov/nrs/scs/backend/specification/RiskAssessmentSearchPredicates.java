package ca.bc.gov.nrs.scs.backend.specification;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import java.util.List;

/**
 * The WHERE-clause pieces the two risk assessment searches share
 * ({@link ScalerRiskAssessmentSearchSpecifications}, {@link ScaleSiteRiskAssessmentSearchSpecifications}).
 */
final class RiskAssessmentSearchPredicates {

  private static final char LIKE_ESCAPE = '\\';

  private RiskAssessmentSearchPredicates() {}

  /**
   * The Assessment ID criterion. A number is an exact match (the package's
   * {@code risk_questionnaire_id = nvl(p, risk_questionnaire_id)}). A pattern with {@code %} — which the
   * package could not take, so the service used to filter its rows in Java — matches the ID's digits,
   * {@code %} standing for any run of them and every other character literal ({@code _} included).
   */
  static void riskQuestionnaireId(
      List<Predicate> where, CriteriaBuilder cb, Path<Long> column, Long exactId, String idPattern) {
    if (exactId != null) {
      where.add(cb.equal(column, exactId));
    } else if (idPattern != null && !idPattern.isBlank()) {
      String literalExceptPercent = idPattern.trim().replace("\\", "\\\\").replace("_", "\\_");
      where.add(cb.like(column.as(String.class), literalExceptPercent, LIKE_ESCAPE));
    }
  }

  /**
   * The package's {@code (p IS NULL AND col IS NULL) OR col LIKE NVL(p, col)}: a blank criterion does
   * not filter; otherwise {@code col LIKE p}, so {@code %} / {@code _} are wildcards and a plain value is
   * an exact match (a null column never matches).
   */
  static void like(List<Predicate> where, CriteriaBuilder cb, Expression<String> column, String value) {
    if (value != null && !value.isBlank()) {
      where.add(cb.like(column, value));
    }
  }

  /** The package's {@code (p IS NULL AND col IS NULL) OR col = NVL(p, col)}: a null criterion does not filter. */
  static <T> void equalTo(List<Predicate> where, CriteriaBuilder cb, Expression<T> column, T value) {
    if (value != null) {
      where.add(cb.equal(column, value));
    }
  }
}
