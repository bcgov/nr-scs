package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.scalesite.SiteAuthorizationCoverage;
import ca.bc.gov.nrs.scs.backend.entity.ScaleSiteSearchEntity;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteAuthorizedScalerRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteSearchRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRepository;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;

/** The licence numbers a Scale Site Owner may see: those authorized today at the owner's sites. */
@ExtendWith(MockitoExtension.class)
class OwnerAuthorizedScalersTest {

  private static final LocalDate TODAY = LocalDate.now(SCSUtils.BC_ZONE);

  @Mock private ScaleSiteSearchRepository scaleSiteSearchRepository;
  @Mock private ScaleSiteAuthorizedScalerRepository authorizedScalerRepository;
  @Mock private ScalerRepository scalerRepository;

  private OwnerAuthorizedScalers ownerAuthorizedScalers;

  @BeforeEach
  void setUp() {
    ownerAuthorizedScalers =
        new OwnerAuthorizedScalers(scaleSiteSearchRepository, authorizedScalerRepository, scalerRepository);
  }

  @SuppressWarnings("unchecked")
  private void stubOwnedSites(String... siteIds) {
    List<ScaleSiteSearchEntity> sites = java.util.Arrays.stream(siteIds).map(id -> {
      ScaleSiteSearchEntity site = mock(ScaleSiteSearchEntity.class);
      when(site.getScaleSiteIdNmbr()).thenReturn(id);
      return site;
    }).toList();
    when(scaleSiteSearchRepository.findAll(any(Specification.class))).thenReturn(sites);
  }

  private static SiteAuthorizationCoverage coverage(
      String licence, String site, LocalDate effective, LocalDate expiry, LocalDate cancelled) {
    return new SiteAuthorizationCoverage(1L, licence, site, "N", effective, expiry, cancelled);
  }

  @Test
  void licenceNumbers_areThoseInForceAtAnyOwnedSite_distinctAndInOrder() {
    stubOwnedSites("520", "521");
    when(authorizedScalerRepository.listAuthorizationCoverageForSite("520")).thenReturn(List.of(
        coverage("554D", "520", TODAY.minusYears(1), TODAY.plusYears(1), null),
        coverage("0001", "520", TODAY.minusYears(1), null, null)));
    when(authorizedScalerRepository.listAuthorizationCoverageForSite("521")).thenReturn(List.of(
        coverage("554D", "521", TODAY.minusYears(1), TODAY.plusYears(1), null),
        coverage(" 77A ", "521", TODAY.minusYears(1), TODAY.plusYears(1), null)));

    assertThat(ownerAuthorizedScalers.licenceNumbers("00001074")).containsExactly("0001", "554D", "77A");
  }

  @Test
  void licenceNumbers_leaveOutAuthorizationsNotInForceToday() {
    stubOwnedSites("520");
    when(authorizedScalerRepository.listAuthorizationCoverageForSite("520")).thenReturn(List.of(
        coverage("EXP1", "520", TODAY.minusYears(2), TODAY, null),
        coverage("CAN1", "520", TODAY.minusYears(2), TODAY.plusYears(1), TODAY),
        coverage("FUT1", "520", TODAY.plusDays(1), TODAY.plusYears(1), null),
        coverage("OK01", "520", TODAY, TODAY.plusDays(1), TODAY.plusDays(1))));

    assertThat(ownerAuthorizedScalers.licenceNumbers("00001074")).containsExactly("OK01");
  }

  @Test
  void licenceNumbers_areEmptyForAnOwnerWithNoSites() {
    stubOwnedSites();

    assertThat(ownerAuthorizedScalers.licenceNumbers("00001074")).isEmpty();
    verify(authorizedScalerRepository, never()).listAuthorizationCoverageForSite(anyString());
  }

  @Test
  void ownLicenceNumbers_areTheOwnersOwnClientsScalers_inOrder() {
    when(scalerRepository.listLicenceNumbersForClient("00001074"))
        .thenReturn(new java.util.LinkedHashSet<>(List.of("IB60", " 0012 ")));

    assertThat(ownerAuthorizedScalers.ownLicenceNumbers("00001074")).containsExactly("0012", "IB60");
    assertThat(ownerAuthorizedScalers.ownLicenceNumbers(" ")).isEmpty();
  }

  @Test
  void licenceNumbers_areEmptyWithoutAClient() {
    assertThat(ownerAuthorizedScalers.licenceNumbers(" ")).isEmpty();
    verify(scaleSiteSearchRepository, never()).findAll(any(Specification.class));
  }
}
