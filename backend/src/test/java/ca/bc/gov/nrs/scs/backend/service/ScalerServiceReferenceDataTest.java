package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.Scaler;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceType;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.repository.ClientRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerWriteRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.ClientScopeGuard;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * ScalerService with the real {@link ReferenceDataValidator} over a mocked {@link LovService}: a scaler
 * held against a retired org unit (DEV's scaler 0001 is on 1834, "OBSOLETE - Southern Interior Forest
 * Region", expired 2014) cannot be saved until a current district is chosen.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ScalerService — current reference data on save")
class ScalerServiceReferenceDataTest {

  private static final LocalDate ISSUED = LocalDate.of(2025, 1, 15);
  private static final long RETIRED_REGION = 1834L;
  private static final long CURRENT_DISTRICT = 1826L;

  @Mock private ScalerRepository scalerRepository;
  @Mock private ClientRepository clientRepository;
  @Mock private ScalerExamService scalerExamService;
  @Mock private ScalerAppointmentService scalerAppointmentService;
  @Mock private ClientScopeGuard clientScopeGuard;
  @Mock private ScalerSearchRepository scalerSearchRepository;
  @Mock private LovService lovService;
  @Mock private ScalerWriteRepository scalerWriteRepository;

  private ScalerService service;

  @BeforeEach
  void setUp() {
    service = new ScalerService(
        scalerRepository, clientRepository, scalerExamService, scalerAppointmentService,
        clientScopeGuard, scalerSearchRepository, new ReferenceDataValidator(lovService),
        scalerWriteRepository, mock(ScalerDeleteBlockers.class));
    when(lovService.getRegionDistrictLov(null, null)).thenReturn(List.of(
        new RegionDistrictLov().code(String.valueOf(CURRENT_DISTRICT)).description("DCC - Cariboo-Chilcotin")));
  }

  private static ScalerAppointmentCommand appointment(Long orgUnitNo, YesNo provinceWide) {
    return new ScalerAppointmentCommand("FORS", "BC", orgUnitNo, provinceWide, ISSUED, null, null, null);
  }

  private static ScalerUpdateCommand update(long orgUnitNo) {
    return new ScalerUpdateCommand(
        "0001", "12345678", orgUnitNo, ISSUED, null, YesNo.Y, false, null,
        List.of(ScalerLicenceType.SCS), null, null);
  }

  private static Scaler persisted(long orgUnitNo) {
    // A prior appointment exists, so the appointment/exam sections are optional on update.
    return new Scaler(
        "0001", "12345678", orgUnitNo, ISSUED, null, YesNo.Y, null,
        List.of(ScalerLicenceType.SCS),
        new ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord(
            5001L, "0001", "FORS", "BC", null, YesNo.Y, ISSUED, null, null, null,
            null, null, null, null, null),
        null, null, null, null, null, null);
  }

  @Test
  @DisplayName("update refuses keeping org unit 1834 with an orgUnitNo field error, and writes nothing")
  void updateRefusesRetiredOrgUnit() {
    when(scalerRepository.getScaler("0001")).thenReturn(persisted(RETIRED_REGION));

    ScalerUpdateCommand command = update(RETIRED_REGION);

    assertThatThrownBy(() -> service.updateScaler(command))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(((FieldValidationException) ex).getFieldErrors())
            .containsExactly(new FieldErrorDetail(
                "orgUnitNo", "Reg / Dist is no longer available. Choose a current district.")));

    verify(scalerRepository, never()).updateScaler(any(), any());
    verifyNoInteractions(scalerAppointmentService, scalerExamService);
  }

  @Test
  @DisplayName("update saves once a current district is chosen")
  void updateAcceptsCurrentDistrict() {
    when(scalerRepository.getScaler("0001"))
        .thenReturn(persisted(RETIRED_REGION))
        .thenReturn(persisted(CURRENT_DISTRICT));

    Scaler saved = service.updateScaler(update(CURRENT_DISTRICT));

    assertThat(saved.orgUnitNo()).isEqualTo(CURRENT_DISTRICT);
    verify(scalerRepository).updateScaler(any(), any());
  }

  @Test
  @DisplayName("create refuses a retired org unit before any client lookup or insert")
  void createRefusesRetiredOrgUnit() {
    ScalerCreateCommand cmd = new ScalerCreateCommand(
        "12345678", RETIRED_REGION, ISSUED, null, YesNo.Y, null,
        List.of(ScalerLicenceType.SCS), appointment(RETIRED_REGION, YesNo.N), null);

    assertThatThrownBy(() -> service.createScaler(cmd))
        .isInstanceOf(FieldValidationException.class)
        // The appointment's district is the scaler's own, so it is reported once, on orgUnitNo.
        .satisfies(ex -> assertThat(((FieldValidationException) ex).getFieldErrors())
            .extracting(FieldErrorDetail::field)
            .containsExactly("orgUnitNo"));

    verifyNoInteractions(clientRepository);
    verify(scalerWriteRepository, never()).insertScaler(any());
  }

  @Test
  @DisplayName("an appointment district of its own is checked too")
  void appointmentDistrictChecked() {
    ScalerCreateCommand cmd = new ScalerCreateCommand(
        "12345678", CURRENT_DISTRICT, ISSUED, null, YesNo.Y, null,
        List.of(ScalerLicenceType.SCS), appointment(RETIRED_REGION, YesNo.N), null);

    assertThatThrownBy(() -> service.createScaler(cmd))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(((FieldValidationException) ex).getFieldErrors())
            .containsExactly(new FieldErrorDetail(
                "appointment.orgUnitNo",
                "Appointment District is no longer available. Choose a current district.")));
  }
}
