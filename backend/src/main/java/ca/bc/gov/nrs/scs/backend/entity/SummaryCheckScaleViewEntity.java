package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/**
 * A row of {@code SCS_SUMMARY_CHECK_SCALE_VW}, read-only — the port of
 * {@code scs_summary_check_scal_vw_pkg.search_recs} for the scaler record's Summary Check Scales tab
 * ({@code CheckScaleSummaryReadRepository}). Granted to SCS's proxy role, so mapped as the view it is,
 * with the columns that read uses.
 */
@Entity
@Immutable
@Table(name = "SCS_SUMMARY_CHECK_SCALE_VW")
public class SummaryCheckScaleViewEntity extends CheckScaleViewColumns {

  @Column(name = "CKSC_TYPE")
  private String ckscType;

  protected SummaryCheckScaleViewEntity() {
    // for JPA
  }
}
