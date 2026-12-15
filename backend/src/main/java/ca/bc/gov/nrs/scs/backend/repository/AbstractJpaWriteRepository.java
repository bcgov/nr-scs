package ca.bc.gov.nrs.scs.backend.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import java.sql.SQLException;
import java.util.function.Supplier;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.ConstraintViolationException.ConstraintKind;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.UncategorizedSQLException;
import org.springframework.transaction.annotation.Transactional;

/**
 * What the JPA ports of the packages' {@code insert_rec} / {@code update_rec} / {@code delete_rec} share.
 *
 * <p><b>No managed copies.</b> An insert is {@code persist} + {@code flush} (so the row, and its
 * trigger, exist at once, in the order the package calls ran), then the entity is detached; updates and
 * deletes are JPQL bulk statements. Reads go through {@code Tuple} projections
 * ({@link AbstractJpaReadRepository}). So no entity in the persistence context can go stale against a
 * package or JDBC write elsewhere in the same transaction.
 *
 * <p><b>Errors, as the package calls raised them.</b> A package call over {@code JdbcTemplate} had its
 * {@code SQLException} translated by Spring's Oracle error codes: {@code ORA-00001} to
 * {@link DuplicateKeyException} (which the API answers with a 400), any other integrity error
 * ({@code ORA-02291}, {@code ORA-02292}, {@code ORA-01400}, {@code ORA-02290}) to
 * {@link DataIntegrityViolationException}. Hibernate raises its own {@link ConstraintViolationException}
 * for both, so it is converted here to the same two, explicitly: Spring's {@code @Repository}
 * translation does not reach every way these beans are built (a test slice importing one gets
 * Hibernate's exception).
 *
 * <p><b>Transactions.</b> {@code @Transactional} (inherited by every subclass): a write joins its caller's
 * transaction, so it commits or rolls back with the package and JDBC calls around it, as before. A caller
 * with none (e.g. the workbench's "remove") gets one for the write alone — what the package call's
 * auto-commit gave it — since JPA refuses to flush or run a bulk statement outside a transaction.
 */
@Transactional
abstract class AbstractJpaWriteRepository {

  @PersistenceContext
  private EntityManager entityManager;

  protected EntityManager entityManager() {
    return entityManager;
  }

  /**
   * {@code INSERT} the entity now ({@code persist} + {@code flush}), then detach it. The keys a trigger
   * assigned ({@code @TriggerAssigned}) have been read back into it by then. A refused insert throws
   * (translated as below) and, as a refused package call did, leaves its transaction to roll back.
   */
  protected <T> T insert(T entity) {
    return translating(() -> {
      entityManager.persist(entity);
      entityManager.flush();
      entityManager.detach(entity);
      return entity;
    });
  }

  /** Run a JPQL bulk {@code UPDATE} / {@code DELETE}; the rows it touched. */
  protected int execute(Query statement) {
    return translating(statement::executeUpdate);
  }

  /** Run a write, converting a constraint violation as {@code JdbcTemplate} converted the package's. */
  protected static <T> T translating(Supplier<T> write) {
    try {
      return write.get();
    } catch (ConstraintViolationException ex) {
      throw translate(ex);
    }
  }

  static DataIntegrityViolationException translate(ConstraintViolationException ex) {
    String message = "Constraint violated: " + ex.getConstraintName();
    return ex.getKind() == ConstraintKind.UNIQUE
        ? new DuplicateKeyException(message, ex)
        : new DataIntegrityViolationException(message, ex);
  }

  /**
   * The row a package write re-selected ({@code RETURN select_rec(…)}) and its caller required. When the
   * re-select found nothing, the JDBC caller threw a {@code SQLException} inside {@code JdbcTemplate},
   * which reached the API as an {@link UncategorizedSQLException} (a 500 {@code DATABASE_ERROR}); this
   * throws the same.
   */
  protected static <T> T requireRow(T row, String task, String message) {
    if (row == null) {
      throw new UncategorizedSQLException(task, null, new SQLException(message));
    }
    return row;
  }
}
