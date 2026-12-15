package ca.bc.gov.nrs.scs.backend.service;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.requireFound;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.requireText;

import ca.bc.gov.nrs.scs.backend.model.AuthorizedScalerSummary;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteAuthorizedScalerRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteRepository;
import ca.bc.gov.nrs.scs.backend.service.mapper.ScaleSiteAuthorizedScalerApiMapper;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class ScaleSiteAuthorizedScalerService {

  private final ScaleSiteAuthorizedScalerRepository repository;
  private final ScaleSiteRepository scaleSiteRepository;

  public ScaleSiteAuthorizedScalerService(
      ScaleSiteAuthorizedScalerRepository repository,
      ScaleSiteRepository scaleSiteRepository) {
    this.repository = repository;
    this.scaleSiteRepository = scaleSiteRepository;
  }

  /**
   * Lists every scaler authorized at a scale site, backing the Authorized Scalers tab on the scale
   * site view page. Mirrors the legacy {@code ScaleSiteScalersAction} list.
   */
  public List<AuthorizedScalerSummary> getScaleSiteAuthorizedScalers(String scaleSiteIdNmbr) {
    requireText(scaleSiteIdNmbr, "Scale site number is required.");
    requireFound(
        scaleSiteRepository.getScaleSite(scaleSiteIdNmbr),
        "No scale site found with number " + scaleSiteIdNmbr);
    List<ca.bc.gov.nrs.scs.backend.domain.scalesite.AuthorizedScalerSummary> rows = repository.listByScaleSite(scaleSiteIdNmbr);
    if (SecurityContextUtils.seesScalerLicencesOnly()) {
      // A Scale Site Owner sees the scalers at its site by licence # only: no name (business decision,
      // 2026-12-15 — see SecurityContextUtils.seesScalerLicencesOnly).
      rows = rows.stream().map(ScaleSiteAuthorizedScalerService::withoutName).toList();
    }
    return ScaleSiteAuthorizedScalerApiMapper.toModelList(rows);
  }

  private static ca.bc.gov.nrs.scs.backend.domain.scalesite.AuthorizedScalerSummary withoutName(ca.bc.gov.nrs.scs.backend.domain.scalesite.AuthorizedScalerSummary row) {
    return new ca.bc.gov.nrs.scs.backend.domain.scalesite.AuthorizedScalerSummary(
        row.scalerAuthorizationId(),
        row.scalerLicenceNo(),
        null,
        row.status(),
        row.scalerAppointmentTypes(),
        row.authorizationEffectiveDate(),
        row.authorizationExpiryDate(),
        row.districtWideInd());
  }
}
