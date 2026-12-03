package ca.bc.gov.nrs.scs.backend.specification;

import ca.bc.gov.nrs.scs.backend.entity.MarkSiteDesignationSearchEntity;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

/**
 * The mark site designation search's WHERE clause, as a JPA Specification (nr-cbr's pattern).
 *
 * <p>Reproduces {@code scs_haul_mark_auth_srch_vw_pkg.search_recs} as the page called it: only
 * {@code p_timber_mark} set, every other criterion null. For a criterion the package wrote
 * {@code (p IS NULL AND col IS NULL) OR col LIKE/= NVL(p, col)}: a null criterion does not filter (the
 * view's columns are all NOT NULL), and the timber mark is {@code timber_mark LIKE p_timber_mark}, on the
 * value as the service gives it (trimmed and upper-cased), so a plain value is an exact match. The
 * package selected the view's five columns untransformed and capped nothing, so neither does this.
 */
public final class MarkSiteDesignationSearchSpecifications {

  private MarkSiteDesignationSearchSpecifications() {}

  /** Search criteria, already normalised by the service. */
  public record Criteria(String timberMark) {}

  public static Specification<MarkSiteDesignationSearchEntity> matching(Criteria criteria) {
    return (Root<MarkSiteDesignationSearchEntity> root, CriteriaQuery<?> query, CriteriaBuilder cb) -> {
      List<Predicate> where = new ArrayList<>();
      String timberMark = criteria.timberMark();
      if (timberMark != null && !timberMark.isBlank()) {
        where.add(cb.like(root.get("timberMark"), timberMark));
      }
      return cb.and(where.toArray(Predicate[]::new));
    };
  }
}
