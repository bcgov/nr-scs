package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.entity.ScalerSearchEntity;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.Repository;

/**
 * The scaler search, read-only (nr-cbr's pattern, as {@link ClientViewRepository}): a bare
 * {@code Repository} with Specifications, so there is no save or delete to reach.
 */
public interface ScalerSearchRepository
    extends Repository<ScalerSearchEntity, String>, JpaSpecificationExecutor<ScalerSearchEntity> {

  /** Whether a scaler is held by this client (SCLR_UK: one scaler per client), by the stored value. */
  boolean existsByClientNumber(String clientNumber);
}
