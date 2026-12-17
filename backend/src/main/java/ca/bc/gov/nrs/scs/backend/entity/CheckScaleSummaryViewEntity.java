package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_CHECK_SCALE_SUMMARY_VW} (a check scale, once per licence role it names), read-only —
 * the port of {@code scs_check_scale_summary_vw_pkg.search_recs} for the scaler record's Check Scales tab
 * ({@code CheckScaleSummaryReadRepository}). Granted to SCS's proxy role, so mapped as the view it is,
 * with the columns the package selected.
 */
@Entity
@Immutable
@Table(name = "SCS_CHECK_SCALE_SUMMARY_VW")
public class CheckScaleSummaryViewEntity extends CheckScaleViewColumns {

  protected CheckScaleSummaryViewEntity() {
    // for JPA
  }
}
