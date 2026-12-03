package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.entity.ClientViewEntity;
import ca.bc.gov.nrs.scs.backend.entity.ClientViewId;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.Repository;

/**
 * Read-only access to {@code SCS_CLIENT_VW} for the client search: paged, sorted and counted in the
 * database ({@link JpaSpecificationExecutor}). Deliberately a bare {@link Repository} rather than
 * {@code JpaRepository}, so there is no save or delete to call by mistake.
 */
public interface ClientViewRepository
    extends Repository<ClientViewEntity, ClientViewId>, JpaSpecificationExecutor<ClientViewEntity> {
}
