package ca.bc.gov.nrs.scs.backend.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Tuple;
import jakarta.persistence.TypedQuery;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * What the JPA ports of the packages' read calls share: the entity manager, the packages' criteria
 * ({@link Where}), the cursor's first row, and the timestamp conversions the JDBC mappers used.
 *
 * <p>Subclasses select columns into {@link Tuple} projections, never managed entities: other writes still
 * go through the packages over JDBC in the same transaction, and the JPA ones are bulk statements
 * ({@link AbstractJpaWriteRepository}); either way a managed entity read before such a write would be
 * handed back unchanged after it.
 */
abstract class AbstractJpaReadRepository {

  @PersistenceContext
  private EntityManager entityManager;

  /** The bind parameter every read's licence criterion uses. */
  protected static final String LICENCE = "licence";

  /**
   * {@code select} + {@code where} + {@code orderBy}, with {@code where}'s parameters bound.
   *
   * <p>The JPQL is assembled only from fragments written in these repositories: the {@code select} and
   * {@code orderBy} are constants, and {@link Where} adds column names given in code. A caller's value
   * never enters the text; it is always a bound {@code :parameter}. Hence the java:S2077 suppression.
   */
  protected TypedQuery<Tuple> query(String select, Where where, String orderBy) {
    String jpql = select + where.jpql() + orderBy;
    TypedQuery<Tuple> query = entityManager.createQuery(jpql, Tuple.class); // NOSONAR java:S2077 — fixed fragments, values bound
    where.params.forEach(query::setParameter);
    return query;
  }

  /** The cursor's first row, as the JDBC callers took it ({@code rs.next()} once). */
  protected static Optional<Tuple> first(TypedQuery<Tuple> query) {
    // getResultList, never getResultStream: a stream reads the cursor lazily, and outside a transaction
    // Hibernate releases the connection once the statement has run, so Oracle has closed the ResultSet
    // before the first row is read (ORA-17010). The list reads it while it is open.
    return query.setMaxResults(1).getResultList().stream().findFirst();
  }

  /**
   * A timestamp as {@code AbstractRepository.getOffsetDateTimeNullable} read it: the stored wall clock
   * taken in the JVM's zone, then expressed in UTC.
   */
  protected static OffsetDateTime utc(LocalDateTime value) {
    return value == null ? null : value.atZone(ZoneId.systemDefault()).toInstant().atOffset(ZoneOffset.UTC);
  }

  /**
   * A timestamp as {@code AbstractRepository.getWallClockOffsetDateTimeNullable} read it: the stored
   * wall clock, labelled UTC, unshifted.
   */
  protected static OffsetDateTime wallClock(LocalDateTime value) {
    return value == null ? null : value.atOffset(ZoneOffset.UTC);
  }

  /**
   * The packages' {@code search_recs} criteria, for the parameters a call passes non-null.
   *
   * <p>Every {@code search_recs} filters {@code ((p IS NULL AND col IS NULL) OR col LIKE NVL(p, col))}
   * for strings and {@code ... OR col = NVL(p, col)} for numbers and dates. A null {@code p} matches
   * every row (a null column by the first branch, any other by {@code col LIKE col} / {@code col = col}),
   * so it adds no predicate here; a given one is a {@code LIKE} (wildcards work as they did) or an
   * {@code =}. Never bind a null: that is the {@code IS NULL} case the package does not mean.
   */
  static final class Where {

    private final List<String> clauses = new ArrayList<>();
    private final Map<String, Object> params = new LinkedHashMap<>();

    /** {@code col LIKE NVL(p, col)}: {@code col LIKE :param} when {@code value} is given. */
    Where like(String column, String param, String value) {
      if (value != null) {
        clauses.add(column + " LIKE :" + param);
        params.put(param, value);
      }
      return this;
    }

    /** {@code col = NVL(p, col)}, or {@code select_rec}'s {@code col = p}: {@code col = :param} when given. */
    Where eq(String column, String param, Object value) {
      if (value != null) {
        clauses.add(column + " = :" + param);
        params.put(param, value);
      }
      return this;
    }

    /**
     * The check scale views' licence criterion:
     * {@code (p1 IS NOT NULL AND c1 LIKE p1) OR ... OR (p1 IS NULL AND ... AND pn IS NULL)}: the
     * columns whose value is given, {@code OR}ed; no predicate when none is.
     *
     * @param columnsAndValues column, parameter name, value; column, parameter name, value; ...
     */
    Where anyLike(String... columnsAndValues) {
      List<String> alternatives = new ArrayList<>();
      for (int i = 0; i < columnsAndValues.length; i += 3) {
        String value = columnsAndValues[i + 2];
        if (value != null) {
          alternatives.add(columnsAndValues[i] + " LIKE :" + columnsAndValues[i + 1]);
          params.put(columnsAndValues[i + 1], value);
        }
      }
      if (!alternatives.isEmpty()) {
        clauses.add("(" + String.join(" OR ", alternatives) + ")");
      }
      return this;
    }

    private String jpql() {
      return clauses.isEmpty() ? "" : " WHERE " + String.join(" AND ", clauses);
    }
  }
}
