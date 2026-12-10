package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.entity.code.CodeTableEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScalerAppointmentTypeEntity;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only access to the SCS code tables through Hibernate (nr-cbr's pattern), replacing the PL/SQL
 * LOV packages. One query serves every table: they all share {@link CodeTableEntity}'s columns.
 *
 * <p>Uncached on purpose — {@link ca.bc.gov.nrs.scs.backend.service.LovService} caches the results.
 */
@Repository
@Transactional(readOnly = true)
public class CodeTableRepository {

  private final EntityManager entityManager;

  /** The shared, transaction-aware EntityManager that Spring Data JPA registers. */
  public CodeTableRepository(EntityManager entityManager) {
    this.entityManager = entityManager;
  }

  /**
   * The rows in effect now — {@code EFFECTIVE_DATE <= now} and expiry absent or not yet passed, the
   * legacy packages' filter — ordered by description, as the LOV packages ordered them.
   */
  public <T extends CodeTableEntity> List<T> findCurrent(Class<T> table, LocalDateTime now) {
    return entityManager
        .createQuery(
            "select c from " + table.getSimpleName() + " c"
                + " where c.effectiveDate <= :now"
                + " and (c.expiryDate is null or c.expiryDate >= :now)"
                + " order by c.description",
            table)
        .setParameter("now", now)
        .getResultList();
  }

  /**
   * Every appointment type, in effect or not: the acting-indicator lookup must still resolve a
   * scaler's appointment to an expired type (the legacy package read the table unfiltered).
   */
  public List<ScalerAppointmentTypeEntity> findAllAppointmentTypes() {
    return entityManager
        .createQuery("select a from ScalerAppointmentTypeEntity a", ScalerAppointmentTypeEntity.class)
        .getResultList();
  }
}
