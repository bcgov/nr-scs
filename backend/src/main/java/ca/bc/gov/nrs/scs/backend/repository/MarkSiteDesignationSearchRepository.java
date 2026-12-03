package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.entity.MarkSiteDesignationSearchEntity;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.Repository;

/**
 * The mark site designation search, read-only (nr-cbr's pattern, as {@link ScaleSiteSearchRepository}):
 * a bare {@code Repository} with Specifications, so there is no save or delete to reach.
 */
public interface MarkSiteDesignationSearchRepository
    extends Repository<MarkSiteDesignationSearchEntity, Long>,
        JpaSpecificationExecutor<MarkSiteDesignationSearchEntity> {}
