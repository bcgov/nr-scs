package ca.bc.gov.nrs.scs.backend.service;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.trimToNull;

import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteSearchEntity;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteAuthorizedScalerRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteSearchRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRepository;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.time.LocalDate;
import java.util.Objects;
import java.util.SortedSet;
import java.util.TreeSet;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

/**
 * The scalers a Scale Site Owner may know about: the licence numbers of the scalers holding a
 * currently in-force authorization at a site the owner's client owns. The business decided on
 * 2026-12-15 that this is all an owner sees of scalers (what the public Harvest Billing System page
 * shows), so this answers with licence numbers and nothing else.
 *
 * <p>The owner's sites come from {@code SCS_SCALE_SITE_SEARCH_VW}, one row per scale site — the sites the
 * owner's own Scale Site search lists. Each site's authorizations come from the same coverage view the
 * access guard reads ({@code scs_site_auth_scalers_vw_pkg}), which counts a district-wide authorization
 * at every site in its district and, unlike the scaler search's view, drops no scaler.
 *
 * <p>One coverage call per site the owner owns: owners hold a handful of sites, so this stays small.
 *
 * <p>Separately, {@link #ownLicenceNumbers} answers the owner's OWN client's scaler — an owner who is
 * personally a licensed scaler — which it sees and opens in full (decided 2026-12-15).
 */
@Component
public class OwnerAuthorizedScalers {

  private final ScaleSiteSearchRepository scaleSiteSearchRepository;
  private final ScaleSiteAuthorizedScalerRepository authorizedScalerRepository;
  private final ScalerRepository scalerRepository;

  public OwnerAuthorizedScalers(
      ScaleSiteSearchRepository scaleSiteSearchRepository,
      ScaleSiteAuthorizedScalerRepository authorizedScalerRepository,
      ScalerRepository scalerRepository) {
    this.scaleSiteSearchRepository = scaleSiteSearchRepository;
    this.authorizedScalerRepository = authorizedScalerRepository;
    this.scalerRepository = scalerRepository;
  }

  /**
   * The licence numbers of the owner's own client's scalers, in licence # order. Read from the source
   * the access guard trusts ({@code ScalerRepository.listLicenceNumbersForClient}), which drops none.
   */
  public SortedSet<String> ownLicenceNumbers(String ownerClientNumber) {
    if (trimToNull(ownerClientNumber) == null) {
      return new TreeSet<>();
    }
    SortedSet<String> licences = new TreeSet<>();
    scalerRepository.listLicenceNumbersForClient(ownerClientNumber.trim()).stream()
        .map(SCSUtils::trimToNull)
        .filter(Objects::nonNull)
        .forEach(licences::add);
    return licences;
  }

  /** The licence numbers, in licence # order, of the scalers authorized today at the client's sites. */
  public SortedSet<String> licenceNumbers(String ownerClientNumber) {
    SortedSet<String> licences = new TreeSet<>();
    if (trimToNull(ownerClientNumber) == null) {
      return licences;
    }
    LocalDate today = LocalDate.now(SCSUtils.BC_ZONE);
    for (ScaleSiteSearchEntity site : scaleSiteSearchRepository.findAll(ownedBy(ownerClientNumber))) {
      authorizedScalerRepository.listAuthorizationCoverageForSite(site.getScaleSiteIdNmbr()).stream()
          .filter(coverage -> coverage.isInForce(today))
          .map(coverage -> trimToNull(coverage.scalerLicenceNo()))
          .filter(Objects::nonNull)
          .forEach(licences::add);
    }
    return licences;
  }

  private static Specification<ScaleSiteSearchEntity> ownedBy(String ownerClientNumber) {
    return (root, query, cb) -> cb.equal(root.get("ownerClientNumber"), ownerClientNumber.trim());
  }
}
