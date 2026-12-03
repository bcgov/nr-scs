package ca.bc.gov.nrs.scs.backend.specification;

import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteSearchEntity;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.springframework.data.jpa.domain.Specification;

/**
 * The scale site search's WHERE clause, as a JPA Specification (nr-cbr's pattern).
 *
 * <p>Reproduces {@code scs_scale_site_search_vw_pkg.search_recs}, which filtered the same view with
 * {@code (p IS NULL AND col IS NULL) OR col LIKE NVL(p, col)} for each criterion:
 * <ul>
 *   <li>a blank criterion does not filter;</li>
 *   <li>site #, site name, owner client # and owner location: {@code LIKE} on the value as given — the
 *       service upper-cases the site # and name and zero-pads the client number — so {@code %} /
 *       {@code _} wildcards work and a plain value is an exact match;</li>
 *   <li>Reg / Dist: the site's district org unit, exactly;</li>
 *   <li>a method type (W / P / S / C): the site has it (its {@code WS} / {@code PS} / {@code SF} /
 *       {@code CB} flag is 'Y'); several must all hold, as the package's flags did.</li>
 * </ul>
 */
public final class ScaleSiteSearchSpecifications {

  private ScaleSiteSearchSpecifications() {}

  /** Search criteria, already normalised by the service. {@code methodTypes}: W, P, S and/or C. */
  public record Criteria(
      String scaleSiteIdNmbr,
      Long orgUnitNo,
      String siteName,
      String ownerClientNumber,
      String ownerClientLocnCode,
      Set<String> methodTypes) {}

  public static Specification<ScaleSiteSearchEntity> matching(Criteria criteria) {
    return (Root<ScaleSiteSearchEntity> root, CriteriaQuery<?> query, CriteriaBuilder cb) -> {
      List<Predicate> where = new ArrayList<>();

      like(where, cb, root.get("scaleSiteIdNmbr"), criteria.scaleSiteIdNmbr());
      like(where, cb, root.get("siteName"), criteria.siteName());
      like(where, cb, root.get("ownerClientNumber"), criteria.ownerClientNumber());
      like(where, cb, root.get("ownerClientLocnCode"), criteria.ownerClientLocnCode());
      if (criteria.orgUnitNo() != null) {
        where.add(cb.equal(root.get("orgUnitNo"), criteria.orgUnitNo()));
      }
      if (criteria.methodTypes() != null) {
        for (String methodType : criteria.methodTypes()) {
          where.add(cb.equal(root.get(flagProperty(methodType)), "Y"));
        }
      }

      return cb.and(where.toArray(Predicate[]::new));
    };
  }

  /**
   * The Scale Site # picker's type-ahead: a site # starting with the term, or a site name starting with
   * it (containing it, when {@code nameContains}), case-insensitively. The term is literal — {@code %}
   * and {@code _} are escaped — and, for a client-restricted caller, only their own client's sites match
   * (the override the search applies).
   */
  public static Specification<ScaleSiteSearchEntity> suggesting(
      String term, boolean byNumber, boolean nameContains, String restrictedClientNumber) {
    return (Root<ScaleSiteSearchEntity> root, CriteriaQuery<?> query, CriteriaBuilder cb) -> {
      String literal = escapeLike(term.trim().toUpperCase(java.util.Locale.ROOT));
      List<Predicate> where = new ArrayList<>();
      if (byNumber) {
        where.add(cb.like(cb.upper(root.get("scaleSiteIdNmbr")), literal + "%", LIKE_ESCAPE));
      } else {
        String pattern = nameContains ? "%" + literal + "%" : literal + "%";
        where.add(cb.like(cb.upper(root.get("siteName")), pattern, LIKE_ESCAPE));
      }
      if (restrictedClientNumber != null && !restrictedClientNumber.isBlank()) {
        where.add(cb.equal(root.get("ownerClientNumber"), restrictedClientNumber));
      }
      return cb.and(where.toArray(Predicate[]::new));
    };
  }

  private static final char LIKE_ESCAPE = '\\';

  /** The term as literal LIKE text: its own wildcards and escape character escaped. */
  static String escapeLike(String value) {
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
  }

  private static String flagProperty(String methodType) {
    return switch (methodType) {
      case "W" -> "ws";
      case "P" -> "ps";
      case "S" -> "sf";
      case "C" -> "cb";
      default -> throw new IllegalArgumentException("Unknown scale method type: " + methodType);
    };
  }

  private static void like(
      List<Predicate> where, CriteriaBuilder cb, Expression<String> column, String value) {
    if (value != null && !value.isBlank()) {
      where.add(cb.like(column, value));
    }
  }
}
