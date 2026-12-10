package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.times;

import ca.bc.gov.nrs.scs.backend.entity.code.CodeTable;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
@DisplayName("ReferenceDataValidator")
class ReferenceDataValidatorTest {

  @Mock
  private LovService lovService;

  @InjectMocks
  private ReferenceDataValidator validator;

  private static RegionDistrictLov district(String code, String description) {
    return new RegionDistrictLov().code(code).description(description);
  }

  @Nested
  @DisplayName("districts")
  class Districts {

    @Test
    @DisplayName("passes a current district, read from the cached Reg / Dist list")
    void currentDistrictPasses() {
      when(lovService.getRegionDistrictLov(null, null))
          .thenReturn(List.of(district("1826", "DCC - Cariboo-Chilcotin"), district("15", "DCK - Chilliwack")));

      assertThat(validator.checkCurrentDistrict(1826L, "orgUnitNo", "Reg / Dist")).isEmpty();
      validator.requireCurrentDistrict(15L, "orgUnitNo", "Reg / Dist");
      verify(lovService, times(2)).getRegionDistrictLov(null, null);
    }

    @Test
    @DisplayName("refuses a retired org unit as no longer available, keyed to the field")
    void retiredDistrictFails() {
      when(lovService.getRegionDistrictLov(null, null)).thenReturn(List.of(district("1826", "DCC")));

      assertThatThrownBy(() -> validator.requireCurrentDistrict(1834L, "orgUnitNo", "Reg / Dist"))
          .isInstanceOf(FieldValidationException.class)
          .satisfies(ex -> assertThat(((FieldValidationException) ex).getFieldErrors())
              .containsExactly(new FieldErrorDetail(
                  "orgUnitNo", "Reg / Dist is no longer available. Choose a current district.")));
    }

    @Test
    @DisplayName("refuses null as required without reading the list")
    void nullIsRequired() {
      assertThat(validator.checkCurrentDistrict(null, "orgUnitNo", "Reg / Dist"))
          .contains(new FieldErrorDetail("orgUnitNo", "Reg / Dist is required."));
      verifyNoInteractions(lovService);
    }

    @Test
    @DisplayName("an unavailable (null) list refuses rather than throwing")
    void nullListFails() {
      when(lovService.getRegionDistrictLov(null, null)).thenReturn(null);
      assertThat(validator.checkCurrentDistrict(1826L, "orgUnitNo", "Reg / Dist")).isPresent();
    }
  }

  @Nested
  @DisplayName("code tables")
  class Codes {

    private StaticLov row(String code) {
      return new StaticLov().tableKey("SCALE_SITE_PRIORITY_CODE").code(code).description(code);
    }

    @Test
    @DisplayName("passes a code in effect, case-insensitively")
    void currentCodePasses() {
      when(lovService.getStaticLov("SCALE_SITE_PRIORITY_CODE")).thenReturn(List.of(row("H"), row("L")));

      assertThat(validator.checkCurrentCode(CodeTable.SCALE_SITE_PRIORITY_CODE, " h ", "priority", "Priority"))
          .isEmpty();
    }

    @Test
    @DisplayName("refuses an expired code with the label lower-cased as the noun")
    void expiredCodeFails() {
      when(lovService.getStaticLov("SCALE_SITE_PRIORITY_CODE")).thenReturn(List.of(row("H")));

      assertThatThrownBy(() -> validator.requireCurrentCode(
              CodeTable.SCALE_SITE_PRIORITY_CODE, "X", "priority", "Priority"))
          .isInstanceOf(FieldValidationException.class)
          .satisfies(ex -> assertThat(((FieldValidationException) ex).getFieldErrors())
              .containsExactly(new FieldErrorDetail(
                  "priority", "Priority is no longer available. Choose a current priority.")));
    }

    @Test
    @DisplayName("refuses blank as required")
    void blankIsRequired() {
      assertThat(validator.checkCurrentCode(CodeTable.SCALE_SITE_PRIORITY_CODE, "  ", "priority", "Priority"))
          .contains(new FieldErrorDetail("priority", "Priority is required."));
      verifyNoInteractions(lovService);
    }
  }

  @Test
  @DisplayName("throwIfAny throws once with every error, and is a no-op when empty")
  void throwIfAny() {
    ReferenceDataValidator.throwIfAny(List.of());
    ReferenceDataValidator.throwIfAny(null);

    List<FieldErrorDetail> errors = List.of(new FieldErrorDetail("a", "A."), new FieldErrorDetail("b", "B."));
    assertThatThrownBy(() -> ReferenceDataValidator.throwIfAny(errors))
        .isInstanceOf(FieldValidationException.class)
        .satisfies(ex -> assertThat(((FieldValidationException) ex).getFieldErrors()).isEqualTo(errors));
  }
}
