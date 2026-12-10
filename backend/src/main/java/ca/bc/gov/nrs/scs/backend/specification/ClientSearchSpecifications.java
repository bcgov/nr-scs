package ca.bc.gov.nrs.scs.backend.specification;

import ca.bc.gov.nrs.scs.backend.entity.ClientViewEntity;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

/**
 * The client search's WHERE clause, as a JPA Specification (nr-cbr's pattern).
 *
 * <p>Reproduces the matching of the legacy {@code scs_client_vw_pkg.search_recs}, which this replaces
 * for the search screen:
 * <ul>
 *   <li>a blank criterion does not filter;</li>
 *   <li>company, last and first name: case-insensitive "contains";</li>
 *   <li>city: "contains" (the service upper-cases the value; the view stores cities upper-case);</li>
 *   <li>everything else ({@code client}, phones, email, client number, location): {@code LIKE} on the
 *       value as given, so a caller's {@code %} / {@code _} wildcards work and a plain value is an exact
 *       match.</li>
 * </ul>
 * Wildcards are not escaped, as the package did not escape them. What is deliberately NOT carried
 * over is the package's {@code ROWNUM <= MAXR} cap: paging replaces it, so every match is reachable.
 */
public final class ClientSearchSpecifications {

  private ClientSearchSpecifications() {}

  /** Search criteria, already normalised by the service (upper-cased, client number padded). */
  public record Criteria(
      String client,
      String companyName,
      String lastName,
      String firstName,
      String city,
      String businessPhone,
      String cellPhone,
      String emailAddress,
      String clientNumber,
      String clientLocnCode) {}

  public static Specification<ClientViewEntity> matching(Criteria criteria) {
    return (Root<ClientViewEntity> root, jakarta.persistence.criteria.CriteriaQuery<?> query,
        CriteriaBuilder cb) -> {
      List<Predicate> where = new ArrayList<>();

      like(where, cb, root.get("client"), criteria.client());
      containsIgnoreCase(where, cb, root.get("companyName"), criteria.companyName());
      containsIgnoreCase(where, cb, root.get("lastName"), criteria.lastName());
      containsIgnoreCase(where, cb, root.get("firstName"), criteria.firstName());
      contains(where, cb, root.get("city"), criteria.city());
      like(where, cb, root.get("businessPhone"), criteria.businessPhone());
      like(where, cb, root.get("cellPhone"), criteria.cellPhone());
      like(where, cb, root.get("emailAddress"), criteria.emailAddress());
      like(where, cb, root.get(ClientViewEntity.CLIENT_NUMBER_ATTRIBUTE), criteria.clientNumber());
      like(where, cb, root.get(ClientViewEntity.CLIENT_LOCN_CODE_ATTRIBUTE), criteria.clientLocnCode());

      return cb.and(where.toArray(Predicate[]::new));
    };
  }

  /**
   * The type-ahead's WHERE clause (nr-cbr's ClientLookupService): one term, matched as
   * <ul>
   *   <li>all digits — a client number containing them;</li>
   *   <li>otherwise — company name, last name, first name or city containing it, case-insensitively.</li>
   * </ul>
   * Optionally limited to one location code (a scaler is always client location 00) and, for a
   * client-restricted caller, to their own client number.
   */
  public static Specification<ClientViewEntity> suggesting(
      String term, String clientLocnCode, String restrictedClientNumber) {
    return (Root<ClientViewEntity> root, jakarta.persistence.criteria.CriteriaQuery<?> query,
        CriteriaBuilder cb) -> {
      List<Predicate> where = new ArrayList<>();
      String trimmed = term.trim();
      if (trimmed.chars().allMatch(Character::isDigit)) {
        where.add(cb.like(root.get(ClientViewEntity.CLIENT_NUMBER_ATTRIBUTE), "%" + trimmed + "%"));
      } else {
        String contains = "%" + trimmed.toUpperCase() + "%";
        where.add(cb.or(
            cb.like(cb.upper(root.get("companyName")), contains),
            cb.like(cb.upper(root.get("lastName")), contains),
            cb.like(cb.upper(root.get("firstName")), contains),
            cb.like(cb.upper(root.get("city")), contains)));
      }
      if (!blank(clientLocnCode)) {
        where.add(cb.equal(root.get(ClientViewEntity.CLIENT_LOCN_CODE_ATTRIBUTE), clientLocnCode.trim()));
      }
      if (!blank(restrictedClientNumber)) {
        where.add(cb.equal(root.get(ClientViewEntity.CLIENT_NUMBER_ATTRIBUTE), restrictedClientNumber));
      }
      return cb.and(where.toArray(Predicate[]::new));
    };
  }

  private static boolean blank(String value) {
    return value == null || value.isBlank();
  }

  private static void like(
      List<Predicate> where, CriteriaBuilder cb, Expression<String> column, String value) {
    if (!blank(value)) {
      where.add(cb.like(column, value));
    }
  }

  private static void contains(
      List<Predicate> where, CriteriaBuilder cb, Expression<String> column, String value) {
    if (!blank(value)) {
      where.add(cb.like(column, "%" + value + "%"));
    }
  }

  private static void containsIgnoreCase(
      List<Predicate> where, CriteriaBuilder cb, Expression<String> column, String value) {
    if (!blank(value)) {
      where.add(cb.like(cb.upper(column), "%" + value.toUpperCase() + "%"));
    }
  }
}
