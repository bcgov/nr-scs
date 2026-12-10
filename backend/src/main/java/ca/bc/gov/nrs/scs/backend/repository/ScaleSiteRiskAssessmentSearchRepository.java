package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteRiskAssessmentSearchEntity;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.Repository;

/**
 * The scale site risk assessment search, read-only (nr-cbr's pattern, as
 * {@link ScaleSiteSearchRepository}): a bare {@code Repository} with Specifications, so there is no save
 * or delete to reach.
 */
public interface ScaleSiteRiskAssessmentSearchRepository
    extends Repository<ScaleSiteRiskAssessmentSearchEntity, Long>,
        JpaSpecificationExecutor<ScaleSiteRiskAssessmentSearchEntity> {}
