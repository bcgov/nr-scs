package ca.bc.gov.nrs.scs.backend.specification;

import static ca.bc.gov.nrs.scs.backend.specification.RiskAssessmentSearchPredicates.equalTo;
import static ca.bc.gov.nrs.scs.backend.specification.RiskAssessmentSearchPredicates.like;
import static ca.bc.gov.nrs.scs.backend.specification.RiskAssessmentSearchPredicates.riskQuestionnaireId;

import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteRiskAssessmentSearchEntity;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.springframework.data.jpa.domain.Specification;

/**
 * The scale site risk assessment search's WHERE clause, as a JPA Specification (nr-cbr's pattern).
 *
 * <p>Reproduces {@code scs_risk_scale_site_vw_pkg.search_recs}, which filtered the same view, selected
 * its columns as they are (no substr / trim) and capped nothing. For each criterion the search offers:
 * <ul>
 *   <li>a blank criterion does not filter;</li>
 *   <li>Assessment ID: an exact number, or a {@code %} pattern over its digits (see
 *       {@link RiskAssessmentSearchPredicates#riskQuestionnaireId});</li>
 *   <li>level ({@code risk_type_code}), complete, site #, site name, owner client # and owner location:
 *       {@code col LIKE p} on the value as given — the service upper-cases them, zero-pads the client
 *       number and turns a site name with {@code %} into a contains pattern — from the package's
 *       {@code (p IS NULL AND col IS NULL) OR col LIKE NVL(p, col)};</li>
 *   <li>Reg / Dist: the site's district org unit, exactly;</li>
 *   <li>a site type (W / P / S): the site has it (its {@code WS} / {@code PS} / {@code SF} flag is 'Y',
 *       the package's {@code ws LIKE 'Y'}); several must all hold.</li>
 * </ul>
 */
public final class ScaleSiteRiskAssessmentSearchSpecifications {

  private ScaleSiteRiskAssessmentSearchSpecifications() {}

  /** Search criteria, already normalised by the service. {@code methodTypes}: W, P and/or S. */
  public record Criteria(
      Long riskQuestionnaireId,
      String riskQuestionnaireIdPattern,
      String riskTypeCode,
      String completeInd,
      String scaleSiteIdNmbr,
      Long orgUnitNo,
      Set<String> methodTypes,
      String siteName,
      String ownerClientNumber,
      String ownerClientLocnCode) {}

  public static Specification<ScaleSiteRiskAssessmentSearchEntity> matching(Criteria criteria) {
    return (Root<ScaleSiteRiskAssessmentSearchEntity> root, CriteriaQuery<?> query, CriteriaBuilder cb) -> {
      List<Predicate> where = new ArrayList<>();

      riskQuestionnaireId(
          where, cb, root.get("riskQuestionnaireId"),
          criteria.riskQuestionnaireId(), criteria.riskQuestionnaireIdPattern());
      like(where, cb, root.get("riskTypeCode"), criteria.riskTypeCode());
      like(where, cb, root.get("completeInd"), criteria.completeInd());
      like(where, cb, root.get("scaleSiteIdNmbr"), criteria.scaleSiteIdNmbr());
      equalTo(where, cb, root.get("orgUnitNo"), criteria.orgUnitNo());
      if (criteria.methodTypes() != null) {
        for (String methodType : criteria.methodTypes()) {
          where.add(cb.equal(root.get(flagProperty(methodType)), "Y"));
        }
      }
      like(where, cb, root.get("ownerClientNumber"), criteria.ownerClientNumber());
      like(where, cb, root.get("ownerClientLocnCode"), criteria.ownerClientLocnCode());
      like(where, cb, root.get("siteName"), criteria.siteName());

      return cb.and(where.toArray(Predicate[]::new));
    };
  }

  private static String flagProperty(String methodType) {
    return switch (methodType) {
      case "W" -> "ws";
      case "P" -> "ps";
      case "S" -> "sf";
      default -> throw new IllegalArgumentException("Unknown site type: " + methodType);
    };
  }
}
