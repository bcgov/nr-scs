package ca.bc.gov.nrs.scs.backend.repository;

import ca.bc.gov.nrs.scs.backend.model.ScalerRiskRatingSummary;
import java.util.List;
import org.springframework.stereotype.Repository;

/**
 * Reads the risk-assessment summary rows for a scaler's read-only "Risk Rating" tab. Unlike the
 * scaler risk <em>query</em> search ({@code scs_risk_scaler_vw_pkg}), this reads the richer
 * {@code SCS_RISK_SUMMARY_VW}, which additionally exposes {@code entry_timestamp} (the
 * "Date Created" the legacy {@code scalerAssessmentsView.jsp} tab displayed) alongside the rating,
 * level, range, outcome ({@code rating_description}) and template version.
 *
 * <p>The read was {@code scs_risk_summary_vw_pkg.search_recs}; it is now its JPA port,
 * {@link ScalerRiskRatingReadRepository}, and this class delegates to it.
 */
@Repository
public class ScalerRiskRatingRepository {

  private final ScalerRiskRatingReadRepository reads;

  public ScalerRiskRatingRepository(ScalerRiskRatingReadRepository reads) {
    this.reads = reads;
  }

  /** All risk-assessment summaries for a scaler, ordered by assessment id. */
  public List<ScalerRiskRatingSummary> getScalerRiskRatings(String scalerLicenceNo) {
    return reads.getScalerRiskRatings(scalerLicenceNo);
  }
}
