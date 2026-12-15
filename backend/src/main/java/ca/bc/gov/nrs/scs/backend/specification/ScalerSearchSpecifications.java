package ca.bc.gov.nrs.scs.backend.specification;

import ca.bc.gov.nrs.scs.backend.entity.ScalerSearchCriterionEntity;
import ca.bc.gov.nrs.scs.backend.entity.ScalerSearchEntity;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;

/**
 * The scaler search's WHERE clause, as a JPA Specification (nr-cbr's pattern).
 *
 * <p>Reproduces {@code scs_queries_scalars_vw_pkg.search_recs}, established against it on DEV
 * (2026-12-02):
 * <ul>
 *   <li>a blank criterion does not filter;</li>
 *   <li>licence # and client #: {@code LIKE} on the value as given — the service upper-cases the
 *       licence and zero-pads the client number — so {@code %} / {@code _} wildcards work and a plain
 *       value is an exact match;</li>
 *   <li>last name and first name: "contains", ignoring case ("went" finds WENTZEL and WENTZLOFF), the
 *       same as the Clients query. A deliberate change from the package, which matched them exactly
 *       unless the user typed {@code %};</li>
 *   <li>Reg / Dist: the scaler's org unit, exactly (a region number matches none);</li>
 *   <li>licence type, appointment type, exam/upgrade: the scaler has one of that code.</li>
 * </ul>
 */
public final class ScalerSearchSpecifications {

  private ScalerSearchSpecifications() {}

  /** Search criteria, already normalised by the service. */
  public record Criteria(
      String scalerLicenceNo,
      String clientNumber,
      Long orgUnitNo,
      String clientName,
      String legalFirstName,
      String trainingType,
      String licenceTypeCode,
      String appointmentType) {}

  public static Specification<ScalerSearchEntity> matching(Criteria criteria) {
    return (Root<ScalerSearchEntity> root, CriteriaQuery<?> query, CriteriaBuilder cb) -> {
      List<Predicate> where = new ArrayList<>();

      like(where, cb, root.get(ScalerSearchEntity.SCALER_LICENCE_NO_ATTRIBUTE), criteria.scalerLicenceNo());
      like(where, cb, root.get("clientNumber"), criteria.clientNumber());
      containsIgnoreCase(where, cb, root.get("clientName"), criteria.clientName());
      containsIgnoreCase(where, cb, root.get("legalFirstName"), criteria.legalFirstName());
      if (criteria.orgUnitNo() != null) {
        where.add(cb.equal(root.get("orgUnitNo"), criteria.orgUnitNo()));
      }
      hasAny(where, root, query, cb, ScalerSearchCriterionEntity.LICENCE_TYPE, criteria.licenceTypeCode());
      hasAny(where, root, query, cb, ScalerSearchCriterionEntity.APPOINTMENT_TYPE, criteria.appointmentType());
      hasAny(where, root, query, cb, ScalerSearchCriterionEntity.TRAINING_TYPE, criteria.trainingType());

      return cb.and(where.toArray(Predicate[]::new));
    };
  }

  /**
   * The scaler picker's type-ahead WHERE clause: a licence # starting with the term, or a last name or
   * first name starting with it, case-insensitively. The term is literal — {@code %} and {@code _} are
   * escaped, unlike the search's criteria — and, for a client-restricted caller, only their own
   * client's scaler matches (the override {@code ScalerSearchService.search} applies).
   */
  public static Specification<ScalerSearchEntity> suggesting(String term, String restrictedClientNumber) {
    return (Root<ScalerSearchEntity> root, CriteriaQuery<?> query, CriteriaBuilder cb) -> {
      String startsWith = escapeLike(term.trim().toUpperCase(Locale.ROOT)) + "%";
      List<Predicate> where = new ArrayList<>();
      where.add(cb.or(
          cb.like(
              cb.upper(root.get(ScalerSearchEntity.SCALER_LICENCE_NO_ATTRIBUTE)), startsWith, LIKE_ESCAPE),
          cb.like(cb.upper(root.get("clientName")), startsWith, LIKE_ESCAPE),
          cb.like(cb.upper(root.get("legalFirstName")), startsWith, LIKE_ESCAPE)));
      if (restrictedClientNumber != null && !restrictedClientNumber.isBlank()) {
        where.add(cb.equal(root.get("clientNumber"), restrictedClientNumber));
      }
      return cb.and(where.toArray(Predicate[]::new));
    };
  }

  private static final char LIKE_ESCAPE = '\\';

  /** The term as literal LIKE text: its own wildcards and escape character escaped. */
  static String escapeLike(String value) {
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
  }

  private static void like(
      List<Predicate> where, CriteriaBuilder cb, Expression<String> column, String value) {
    if (value != null && !value.isBlank()) {
      where.add(cb.like(column, value));
    }
  }

  /** As the Clients query's name criteria (ClientSearchSpecifications): "contains", ignoring case. */
  private static void containsIgnoreCase(
      List<Predicate> where, CriteriaBuilder cb, Expression<String> column, String value) {
    if (value != null && !value.isBlank()) {
      where.add(cb.like(cb.upper(column), "%" + value.toUpperCase(Locale.ROOT) + "%"));
    }
  }

  /** EXISTS a criterion row of this kind and code for the scaler. */
  private static void hasAny(
      List<Predicate> where,
      Root<ScalerSearchEntity> root,
      CriteriaQuery<?> query,
      CriteriaBuilder cb,
      String kind,
      String code) {
    if (code == null || code.isBlank()) {
      return;
    }
    Subquery<Integer> exists = query.subquery(Integer.class);
    Root<ScalerSearchCriterionEntity> criterion = exists.from(ScalerSearchCriterionEntity.class);
    exists.select(cb.literal(1)).where(
        cb.equal(
            criterion.get(ScalerSearchCriterionEntity.SCALER_LICENCE_NO_ATTRIBUTE),
            root.get(ScalerSearchEntity.SCALER_LICENCE_NO_ATTRIBUTE)),
        cb.equal(criterion.get(ScalerSearchCriterionEntity.KIND_ATTRIBUTE), kind),
        cb.equal(criterion.get("code"), code.trim()));
    where.add(cb.exists(exists));
  }
}
