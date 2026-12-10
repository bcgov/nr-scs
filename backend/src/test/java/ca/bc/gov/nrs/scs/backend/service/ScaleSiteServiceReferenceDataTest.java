package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.scalesite.ScaleSite;
import ca.bc.gov.nrs.scs.backend.domain.scalesite.ScaleSitePriorityCode;
import ca.bc.gov.nrs.scs.backend.domain.scalesite.ScaleSiteSummaryCore;
import ca.bc.gov.nrs.scs.backend.domain.scalesite.SiteScalingMethod;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import ca.bc.gov.nrs.scs.backend.repository.ClientRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteRepository;
import ca.bc.gov.nrs.scs.backend.security.ClientScopeGuard;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * ScaleSiteService with the real {@link ReferenceDataValidator} over a mocked {@link LovService}: a site
 * on a retired org unit or scale method type cannot be created or saved until current ones are chosen.
 * Each site type error is keyed by its slot's priority, so the form shows it under that select.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ScaleSiteService — current reference data on save")
class ScaleSiteServiceReferenceDataTest {

  private static final long RETIRED_REGION = 1834L;
  private static final long CURRENT_DISTRICT = 1826L;

  @Mock private ScaleSiteRepository scaleSiteRepository;
  @Mock private LovService lovService;
  @Mock private ClientRepository clientRepository;
  @Mock private ClientScopeGuard clientScopeGuard;

  private ScaleSiteService service;

  @BeforeEach
  void setUp() {
    service = new ScaleSiteService(
        scaleSiteRepository, lovService, clientRepository, clientScopeGuard,
        new ReferenceDataValidator(lovService));
    lenient().when(lovService.getRegionDistrictLov(null, null)).thenReturn(List.of(
        new RegionDistrictLov().code(String.valueOf(CURRENT_DISTRICT)).description("DCC - Cariboo-Chilcotin")));
    // "X" stands in for an expired scale method type.
    lenient().when(lovService.getStaticLov("SCALE_METHOD_TYPE_CODE"))
        .thenReturn(List.of(new StaticLov().code("W"), new StaticLov().code("P")));
  }

  private static ScaleSite site(String id, long orgUnitNo, String primary, String secondary) {
    List<SiteScalingMethod> methods = secondary == null
        ? List.of(new SiteScalingMethod(primary, ScaleSitePriorityCode.PRIMARY))
        : List.of(
            new SiteScalingMethod(primary, ScaleSitePriorityCode.PRIMARY),
            new SiteScalingMethod(secondary, ScaleSitePriorityCode.SECONDARY));
    return new ScaleSite(
        id, "MAIN YARD", "12345678", "00", orgUnitNo, "Nanaimo, BC", null, null, null, methods,
        null, null, null, null, null);
  }

  private static ScaleSiteSummaryCore core(long orgUnitNo) {
    return new ScaleSiteSummaryCore(
        "SITE001", orgUnitNo, "12345678", "00", "MAIN YARD", "Nanaimo, BC", null,
        null, null, null, null, null, null, null, null, null, null, null);
  }

  private static List<FieldErrorDetail> fieldErrors(Throwable ex) {
    return ((FieldValidationException) ex).getFieldErrors();
  }

  @Test
  @DisplayName("create refuses a retired org unit and site type together, before the client lookup or insert")
  void createRefusesRetiredValues() {
    ScaleSite site = site(null, RETIRED_REGION, "W", "X");

    assertThatThrownBy(() -> service.createScaleSite(site))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(fieldErrors(ex)).containsExactly(
            new FieldErrorDetail("orgUnitNo", "Reg / Dist is no longer available. Choose a current district."),
            new FieldErrorDetail(
                "scalingMethods[S]", "Secondary site type is no longer available. Choose a current site type.")));

    verifyNoInteractions(clientRepository);
    verify(scaleSiteRepository, never()).createScaleSite(any());
  }

  @Test
  @DisplayName("create saves with a current district and site types")
  void createAcceptsCurrentValues() {
    when(clientRepository.checkClientExists("12345678", "00")).thenReturn(true);
    when(scaleSiteRepository.createScaleSite(any())).thenReturn("SITE001");
    when(scaleSiteRepository.getScaleSiteSummaryCore("SITE001")).thenReturn(core(CURRENT_DISTRICT));
    lenient().when(lovService.getRegionDistrictLov(anyString(), any())).thenReturn(List.of());

    service.createScaleSite(site(null, CURRENT_DISTRICT, "W", "P"));

    verify(scaleSiteRepository).createScaleSite(any());
  }

  @Test
  @DisplayName("update refuses keeping a retired primary site type")
  void updateRefusesRetiredPrimary() {
    when(scaleSiteRepository.getScaleSiteSummaryCore("SITE001")).thenReturn(core(CURRENT_DISTRICT));

    ScaleSite site = site("SITE001", CURRENT_DISTRICT, "X", null);

    assertThatThrownBy(() -> service.updateScaleSite(site))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(fieldErrors(ex)).containsExactly(new FieldErrorDetail(
            "scalingMethods[P]", "Primary site type is no longer available. Choose a current site type.")));

    verify(scaleSiteRepository, never()).updateScaleSite(any());
  }
}
