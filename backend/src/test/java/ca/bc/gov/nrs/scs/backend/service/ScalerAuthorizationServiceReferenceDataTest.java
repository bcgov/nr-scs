package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationDetail;
import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationSaveRequest;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import ca.bc.gov.nrs.scs.backend.repository.ScalerAuthorizationRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRepository;
import ca.bc.gov.nrs.scs.backend.security.ClientScopeGuard;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * ScalerAuthorizationService with the real {@link ReferenceDataValidator} over a mocked
 * {@link LovService}: a retired Reg / Dist is refused on create and update, as is a job function or
 * special forest product the save adds that is no longer in effect; a saved one that has since expired
 * still round-trips.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ScalerAuthorizationService — current reference data on save")
class ScalerAuthorizationServiceReferenceDataTest {

  private static final long RETIRED_REGION = 1834L;
  private static final long CURRENT_DISTRICT = 1826L;

  @Mock private ScalerAuthorizationRepository repository;
  @Mock private ScalerRepository scalerRepository;
  @Mock private ClientScopeGuard clientScopeGuard;
  @Mock private LovService lovService;

  private ScalerAuthorizationService service;

  @BeforeEach
  void setUp() {
    service = new ScalerAuthorizationService(
        repository, scalerRepository, clientScopeGuard, new ReferenceDataValidator(lovService));
    lenient().when(lovService.getRegionDistrictLov(null, null)).thenReturn(List.of(
        new RegionDistrictLov().code(String.valueOf(CURRENT_DISTRICT)).description("DCC - Cariboo-Chilcotin")));
    // C (Cruise Based) stands in for an expired job function: only P / W / S are in effect.
    lenient().when(lovService.getStaticLov("SCALE_METHOD_TYPE_CODE")).thenReturn(List.of(
        new StaticLov().code("P"), new StaticLov().code("W"), new StaticLov().code("S")));
    lenient().when(lovService.getStaticLov("SCALE_PRODUCT_CODE")).thenReturn(List.of(new StaticLov().code("CH")));
  }

  private static ScalerAuthorizationSaveRequest request(long orgUnitNo, List<String> jobs, List<String> products) {
    ScalerAuthorizationSaveRequest request = new ScalerAuthorizationSaveRequest();
    request.setScalerLicenceNo("LIC001");
    request.setOrgUnitNo(orgUnitNo);
    request.setDistrictWideInd("Y");
    request.setAuthorizationEffectiveDate(LocalDate.of(2025, 1, 1));
    request.setAuthorizationExpiryDate(LocalDate.of(2025, 12, 31));
    request.setJobFunctions(new ArrayList<>(jobs));
    request.setAuthForestProducts(new ArrayList<>(products));
    request.setConditions(List.of());
    request.setScaleSites(List.of());
    return request;
  }

  private static ScalerAuthorizationDetail existing(long orgUnitNo, List<String> jobs) {
    ScalerAuthorizationDetail detail = new ScalerAuthorizationDetail();
    detail.setScalerAuthorizationId(7L);
    detail.setScalerLicenceNo("LIC001");
    detail.setOrgUnitNo(orgUnitNo);
    detail.setLetterExists(false);
    detail.setJobFunctions(new ArrayList<>(jobs));
    detail.setAuthForestProducts(new ArrayList<>());
    return detail;
  }

  private static List<FieldErrorDetail> fieldErrors(Throwable ex) {
    return ((FieldValidationException) ex).getFieldErrors();
  }

  @Test
  @DisplayName("create refuses a retired Reg / Dist and an expired job function / product together, writing nothing")
  void createRefusesRetiredValues() {
    ScalerAuthorizationSaveRequest request = request(RETIRED_REGION, List.of("P", "C"), List.of("XX"));

    assertThatThrownBy(() -> service.createScalerAuthorization(request))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(fieldErrors(ex)).containsExactly(
            new FieldErrorDetail("orgUnitNo", "Reg / Dist is no longer available. Choose a current district."),
            new FieldErrorDetail(
                "jobFunctions", "Job Function C is no longer available. Choose a current job function."),
            new FieldErrorDetail(
                "authForestProducts",
                "Special Forest Product XX is no longer available. Choose a current special forest product.")));

    verify(repository, never()).createScalerAuthorization(any());
  }

  @Test
  @DisplayName("create saves with a current district and codes")
  void createAcceptsCurrentValues() {
    ScalerAuthorizationDetail created = new ScalerAuthorizationDetail();
    created.setScalerAuthorizationId(7L);
    when(repository.createScalerAuthorization(any())).thenReturn(created);
    when(repository.getScalerAuthorization(7L)).thenReturn(created);

    assertThat(service.createScalerAuthorization(request(CURRENT_DISTRICT, List.of("P", "S"), List.of("CH"))))
        .isSameAs(created);
  }

  @Test
  @DisplayName("update refuses keeping a retired Reg / Dist")
  void updateRefusesRetiredOrgUnit() {
    when(repository.getScalerAuthorization(7L)).thenReturn(existing(RETIRED_REGION, List.of("P")));

    ScalerAuthorizationSaveRequest request = request(RETIRED_REGION, List.of("P"), List.of());

    assertThatThrownBy(() -> service.updateScalerAuthorization(7L, request))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(fieldErrors(ex)).extracting(FieldErrorDetail::field).containsExactly("orgUnitNo"));

    verify(repository, never()).updateScalerAuthorization(any());
  }

  @Test
  @DisplayName("update keeps a saved job function that has since expired, once the district is current")
  void updateKeepsSavedExpiredJobFunction() {
    when(repository.getScalerAuthorization(7L)).thenReturn(existing(RETIRED_REGION, List.of("C")));
    when(repository.updateScalerAuthorization(any())).thenReturn(existing(CURRENT_DISTRICT, List.of("C")));

    service.updateScalerAuthorization(7L, request(CURRENT_DISTRICT, List.of("C", "P"), List.of()));

    verify(repository).updateScalerAuthorization(any());
  }

  @Test
  @DisplayName("an empty job function list is refused (the form requires one)")
  void jobFunctionRequired() {
    ScalerAuthorizationSaveRequest request = request(CURRENT_DISTRICT, List.of(), List.of());

    assertThatThrownBy(() -> service.createScalerAuthorization(request))
        .hasMessage("At least one Job Function is required.");
  }
}
