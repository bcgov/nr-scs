package ca.bc.gov.nrs.scs.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.context.SecurityContextHolder;

import ca.bc.gov.nrs.scs.backend.exception.ResourceNotFoundException;
import ca.bc.gov.nrs.scs.backend.model.Client;
import ca.bc.gov.nrs.scs.backend.model.HaulMarkAuthorization;
import ca.bc.gov.nrs.scs.backend.model.Health;
import ca.bc.gov.nrs.scs.backend.repository.ClientRepository;
import ca.bc.gov.nrs.scs.backend.security.ScsAuthenticationToken;
import ca.bc.gov.nrs.scs.backend.security.UserAccessScope;
import ca.bc.gov.nrs.scs.backend.repository.HaulMarkAuthorizationRepository;
import ca.bc.gov.nrs.scs.backend.repository.MarkSiteDesignationRepository;

// The client search itself is tested against H2 in ClientSearchJpaTest (it is a JPA Specification
// now, so a mocked repository cannot show what it matches).

@ExtendWith(MockitoExtension.class)
class HaulMarkAuthorizationServiceCoverageTest {

  @Mock private HaulMarkAuthorizationRepository repository;

  private HaulMarkAuthorizationService service;

  @BeforeEach
  void setUp() {
    service = new HaulMarkAuthorizationService(repository);
  }

  @Test
  void searchHaulMarkAuthorizations_delegatesToRepository() {
    LocalDate effective = LocalDate.of(2026, 1, 1);
    LocalDate expiry = LocalDate.of(2026, 12, 31);
    List<HaulMarkAuthorization> expected = List.of(new HaulMarkAuthorization().timberMark("TM1"));
    when(repository.searchHaulMarkAuthorizations(10L, "TM1", effective, expiry, "Org", 1, 2))
        .thenReturn(expected);

    List<HaulMarkAuthorization> result =
        service.searchHaulMarkAuthorizations(10L, "TM1", effective, expiry, "Org", 1, 2);

    assertEquals(expected, result);
    verify(repository).searchHaulMarkAuthorizations(10L, "TM1", effective, expiry, "Org", 1, 2);
  }
}

class HealthServiceCoverageTest {

  @Test
  void checkHealth_returnsOkStatus() {
    HealthService service = new HealthService();

    Health health = service.checkHealth();

    assertEquals("ok", health.getStatus());
  }
}

@ExtendWith(MockitoExtension.class)
class MarkSiteDesignationServiceCoverageTest {

  @Mock private MarkSiteDesignationRepository repository;
  @Mock private ReferenceDataValidator referenceData;

  private MarkSiteDesignationService service;

  @BeforeEach
  void setUp() {
    service = new MarkSiteDesignationService(repository, referenceData);
  }

  @Test
  void removeMarkSiteDesignationFromWorkbench_throwsWhenNotFound() {
    when(repository.setExpiryNotificationInd(1L, "Y")).thenReturn(false);

    assertThrows(ResourceNotFoundException.class, () -> service.removeMarkSiteDesignationFromWorkbench(1L));
  }

  @Test
  void removeMarkSiteDesignationFromWorkbench_succeedsWhenFound() {
    when(repository.setExpiryNotificationInd(1L, "Y")).thenReturn(true);

    service.removeMarkSiteDesignationFromWorkbench(1L);

    verify(repository).setExpiryNotificationInd(1L, "Y");
  }
}
