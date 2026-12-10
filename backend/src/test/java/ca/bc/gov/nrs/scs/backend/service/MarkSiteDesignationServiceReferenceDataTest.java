package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.marksitedesignation.HaulingMarkAuthorizationDetail;
import ca.bc.gov.nrs.scs.backend.domain.marksitedesignation.MarkSiteDesignationCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.marksitedesignation.MarkSiteDesignationSpeciesContentInput;
import ca.bc.gov.nrs.scs.backend.domain.marksitedesignation.MarkSiteDesignationUpdateCommand;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationSpeciesContent;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import ca.bc.gov.nrs.scs.backend.repository.MarkSiteDesignationRepository;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * MarkSiteDesignationService with the real {@link ReferenceDataValidator} over a mocked
 * {@link LovService}: a retired Reg / Dist is refused on create and update, as is an exemption or
 * species the save adds that is no longer in effect; a saved one that has since expired round-trips.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("MarkSiteDesignationService — current reference data on save")
class MarkSiteDesignationServiceReferenceDataTest {

  private static final long RETIRED_REGION = 1834L;
  private static final long CURRENT_DISTRICT = 1826L;
  private static final LocalDate EFFECTIVE = LocalDate.of(2026, 1, 1);
  private static final LocalDate EXPIRY = LocalDate.of(2026, 12, 31);

  @Mock private MarkSiteDesignationRepository repository;
  @Mock private LovService lovService;

  private MarkSiteDesignationService service;

  @BeforeEach
  void setUp() {
    service = new MarkSiteDesignationService(repository, new ReferenceDataValidator(lovService));
    lenient().when(lovService.getRegionDistrictLov(null, null)).thenReturn(List.of(
        new RegionDistrictLov().code(String.valueOf(CURRENT_DISTRICT)).description("DCC - Cariboo-Chilcotin")));
    lenient().when(lovService.getStaticLov("EXEMPT_MARK_METHOD_CODE")).thenReturn(List.of(new StaticLov().code("21")));
    lenient().when(lovService.getStaticLov("SCALE_SPECIES_CODE")).thenReturn(List.of(new StaticLov().code("FI")));
  }

  private static MarkSiteDesignationCreateCommand create(long orgUnitNo, List<String> exceptions, String species) {
    return new MarkSiteDesignationCreateCommand(
        "TM-123", null, null, EFFECTIVE, EXPIRY, orgUnitNo, "Y", null, null, null, null, null,
        List.of(), List.of(new MarkSiteDesignationSpeciesContentInput(species, 100)), List.of(), exceptions);
  }

  private static MarkSiteDesignationUpdateCommand update(long orgUnitNo, List<String> exceptions) {
    return new MarkSiteDesignationUpdateCommand(
        null, null, EFFECTIVE, EXPIRY, orgUnitNo, "Y", null, null, null, null, null,
        List.of(), List.of(), List.of(), exceptions);
  }

  private static HaulingMarkAuthorizationDetail existing() {
    return new HaulingMarkAuthorizationDetail(
        5L, "TM-123", RETIRED_REGION, EFFECTIVE, EXPIRY, "Y", null, null, null, null, null, null, null,
        null, null, null, null, null, null, null, null);
  }

  private static List<FieldErrorDetail> fieldErrors(Throwable ex) {
    return ((FieldValidationException) ex).getFieldErrors();
  }

  @Test
  @DisplayName("create refuses a retired Reg / Dist, exemption and species together, writing nothing")
  void createRefusesRetiredValues() {
    MarkSiteDesignationCreateCommand command = create(RETIRED_REGION, List.of("99"), "ZZ");

    assertThatThrownBy(() -> service.createMarkSiteDesignation(command))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(fieldErrors(ex)).containsExactly(
            new FieldErrorDetail("orgUnitNo", "Reg / Dist is no longer available. Choose a current district."),
            new FieldErrorDetail("exceptions", "Exemption 99 is no longer available. Choose a current exemption."),
            new FieldErrorDetail("speciesContent", "Species ZZ is no longer available. Choose a current species.")));

    verify(repository, never()).createMarkSiteDesignation(any());
  }

  @Test
  @DisplayName("create saves with a current district and codes")
  void createAcceptsCurrentValues() {
    MarkSiteDesignationCreateCommand command = create(CURRENT_DISTRICT, List.of("21"), "FI");
    when(repository.timberMarkHolderExists("TM-123")).thenReturn(true);
    when(repository.createMarkSiteDesignation(command)).thenReturn(5L);

    assertThat(service.createMarkSiteDesignation(command)).isEqualTo(5L);
  }

  @Test
  @DisplayName("update refuses keeping a retired Reg / Dist")
  void updateRefusesRetiredOrgUnit() {
    when(repository.getMarkSiteAuthorizationDetail(5L)).thenReturn(existing());
    when(repository.getMarkSiteDesignationLetterExists(5L)).thenReturn(false);

    MarkSiteDesignationUpdateCommand command = update(RETIRED_REGION, List.of());

    assertThatThrownBy(() -> service.updateMarkSiteDesignation(5L, command))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(fieldErrors(ex)).extracting(FieldErrorDetail::field).containsExactly("orgUnitNo"));

    verify(repository, never()).updateMarkSiteDesignationRecord(anyLong(), any());
  }

  @Test
  @DisplayName("update keeps a saved exemption that has since expired, once the district is current")
  void updateKeepsSavedExpiredException() {
    when(repository.getMarkSiteAuthorizationDetail(5L)).thenReturn(existing());
    when(repository.getMarkSiteDesignationLetterExists(5L)).thenReturn(false);
    when(repository.getMarkSiteDesignationExceptions(5L)).thenReturn(List.of("99"));
    when(repository.getMarkSiteDesignationSpeciesContent(5L))
        .thenReturn(List.of(new MarkSiteDesignationSpeciesContent().scaleSpeciesCode("ZZ")));

    service.updateMarkSiteDesignation(5L, update(CURRENT_DISTRICT, List.of("99", "21")));

    verify(repository).updateMarkSiteDesignationRecord(anyLong(), any());
  }

  @Test
  @DisplayName("once a letter exists only the expiry is saved, so a retired district is not re-checked")
  void letterPathSkipsReferenceData() {
    when(repository.getMarkSiteAuthorizationDetail(5L)).thenReturn(existing());
    when(repository.getMarkSiteDesignationLetterExists(5L)).thenReturn(true);

    service.updateMarkSiteDesignation(5L, update(RETIRED_REGION, List.of()));

    verify(repository).updateMarkSiteDesignationExpiryOnly(5L, EXPIRY);
  }
}
