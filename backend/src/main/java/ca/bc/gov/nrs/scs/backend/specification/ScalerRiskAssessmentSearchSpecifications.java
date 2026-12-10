package ca.bc.gov.nrs.scs.backend.specification;

import static ca.bc.gov.nrs.scs.backend.specification.RiskAssessmentSearchPredicates.equalTo;
import static ca.bc.gov.nrs.scs.backend.specification.RiskAssessmentSearchPredicates.like;
import static ca.bc.gov.nrs.scs.backend.specification.RiskAssessmentSearchPredicates.riskQuestionnaireId;

import ca.bc.gov.nrs.scs.backend.entity.ScalerRiskAssessmentSearchEntity;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.springframework.data.jpa.domain.Specification;

/**
 * The scaler risk assessment search's WHERE clause, as a JPA Specification (nr-cbr's pattern).
 *
 * <p>Reproduces {@code scs_risk_scaler_vw_pkg.search_recs}, which filtered the same view, selected its
 * columns as they are (no substr / trim) and capped nothing. For each criterion the search offers:
 * <ul>
 *   <li>a blank criterion does not filter;</li>
 *   <li>Assessment ID: an exact number, or a {@code %} pattern over its digits (see
 *       {@link RiskAssessmentSearchPredicates#riskQuestionnaireId});</li>
 *   <li>level ({@code risk_type_code}), complete, licence # and client #: {@code col LIKE p} on the value
 *       as given — the service upper-cases them — from the package's
 *       {@code (p IS NULL AND col IS NULL) OR col LIKE NVL(p, col)};</li>
 *   <li>Reg / Dist: the scaler's org unit, exactly;</li>
 *   <li>licence type: the package's
 *       {@code p = CASE p WHEN 'SCS' THEN scaler_licence_type_code WHEN 'WA' THEN scaler_licence_type_code
 *       ELSE NULL END} — an exact match on the view's types run together, so {@code SCS} finds a scaler
 *       holding only SCS (not {@code SCSWA}), and any other value finds nothing.</li>
 * </ul>
 * The package's training-type and appointment-type filters had no criterion on the screen and are not
 * carried over.
 */
public final class ScalerRiskAssessmentSearchSpecifications {

  private static final Set<String> LICENCE_TYPES = Set.of("SCS", "WA");

  private ScalerRiskAssessmentSearchSpecifications() {}

  /** Search criteria, already normalised by the service. */
  public record Criteria(
      Long riskQuestionnaireId,
      String riskQuestionnaireIdPattern,
      String riskTypeCode,
      String completeInd,
      String scalerLicenceNo,
      Long orgUnitNo,
      String clientNumber,
      String scalerLicenceTypeCode) {}

  public static Specification<ScalerRiskAssessmentSearchEntity> matching(Criteria criteria) {
    return (Root<ScalerRiskAssessmentSearchEntity> root, CriteriaQuery<?> query, CriteriaBuilder cb) -> {
      List<Predicate> where = new ArrayList<>();

      riskQuestionnaireId(
          where, cb, root.get("riskQuestionnaireId"),
          criteria.riskQuestionnaireId(), criteria.riskQuestionnaireIdPattern());
      like(where, cb, root.get("riskTypeCode"), criteria.riskTypeCode());
      like(where, cb, root.get("completeInd"), criteria.completeInd());
      like(where, cb, root.get("scalerLicenceNo"), criteria.scalerLicenceNo());
      equalTo(where, cb, root.get("orgUnitNo"), criteria.orgUnitNo());
      like(where, cb, root.get("clientNumber"), criteria.clientNumber());

      String licenceType = criteria.scalerLicenceTypeCode();
      if (licenceType != null && !licenceType.isBlank()) {
        where.add(LICENCE_TYPES.contains(licenceType)
            ? cb.equal(root.get("scalerLicenceTypeCode"), licenceType)
            : cb.disjunction());
      }

      return cb.and(where.toArray(Predicate[]::new));
    };
  }
}
