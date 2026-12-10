package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteSearchEntity;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.Repository;

/**
 * The scale site search, read-only (nr-cbr's pattern, as {@link ScalerSearchRepository}): a bare
 * {@code Repository} with Specifications, so there is no save or delete to reach.
 */
public interface ScaleSiteSearchRepository
    extends Repository<ScaleSiteSearchEntity, String>, JpaSpecificationExecutor<ScaleSiteSearchEntity> {}
