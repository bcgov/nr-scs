package ca.bc.gov.nrs.scs.backend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.entity.code.CodeTable;
import ca.bc.gov.nrs.scs.backend.entity.code.CodeTableEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScaleGradingSystemCodeEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScaleMethodTypeCodeEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScalerAppointmentTypeEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScalerPerformanceActnCodeEntity;
import ca.bc.gov.nrs.scs.backend.model.AppointmentTypeLov;
import ca.bc.gov.nrs.scs.backend.model.ScaleMethodTypeLov;
import ca.bc.gov.nrs.scs.backend.model.SpeciesProductGradeXref;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import ca.bc.gov.nrs.scs.backend.repository.CodeTableRepository;
import ca.bc.gov.nrs.scs.backend.repository.LovRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * LovService mapping and filtering. The code-table queries themselves (in-effect filter, ordering)
 * run against H2 in {@code CodeTableJpaTest}; here the repository is mocked.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("LovService tests")
class LovServiceTest {

  private static final LocalDateTime START = LocalDateTime.of(2020, 1, 1, 0, 0);
  private static final LocalDateTime FAR_FUTURE = LocalDateTime.of(9999, 12, 31, 0, 0);
  private static final Clock CLOCK =
      Clock.fixed(LocalDateTime.of(2026, 12, 2, 12, 0).atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault());

  @Mock private LovRepository repository;
  @Mock private CodeTableRepository codeTables;

  private LovService service;

  @BeforeEach
  void setUp() {
    service = new LovService(repository, codeTables, CLOCK);
  }

  @SuppressWarnings({"unchecked", "rawtypes"})
  private void stubTable(Class<? extends CodeTableEntity> table, List<? extends CodeTableEntity> rows) {
    lenient().when(codeTables.findCurrent(eq((Class) table), any())).thenReturn((List) rows);
  }

  @Test
  void getScaleMethodTypeLov_mapsTheCodeTable_withDates_andFiltersWithLike() {
    stubTable(ScaleMethodTypeCodeEntity.class, List.of(
        new ScaleMethodTypeCodeEntity("P", "Piece Scale", START, FAR_FUTURE),
        new ScaleMethodTypeCodeEntity("W", "Weight Scale", START, FAR_FUTURE)));

    List<ScaleMethodTypeLov> all = service.getScaleMethodTypeLov(null, null);
    assertEquals(2, all.size());
    assertEquals("P", all.getFirst().getCode().get());
    assertEquals(LocalDate.of(2020, 1, 1), all.getFirst().getEffectiveDate().get());

    // The packages filtered with LIKE: wildcards, otherwise exact.
    assertEquals(List.of("W"), service.getScaleMethodTypeLov(null, "%Weight%").stream()
        .map(l -> l.getCode().get()).toList());
    assertEquals(List.of("W"), service.getScaleMethodTypeLov("W", null).stream()
        .map(l -> l.getCode().get()).toList());
    assertTrue(service.getScaleMethodTypeLov(null, "Weight").isEmpty());
  }

  @Test
  void getAppointmentTypeLov_mapsCodeAndDescription() {
    stubTable(ScalerAppointmentTypeEntity.class, List.of(
        new ScalerAppointmentTypeEntity("CHK", "Check Scaler", "N", START, FAR_FUTURE)));

    List<AppointmentTypeLov> result = service.getAppointmentTypeLov(null, null);

    assertEquals(1, result.size());
    assertEquals("CHK", result.getFirst().getCode().get());
    assertEquals("Check Scaler", result.getFirst().getDescription().get());
  }

  @Test
  void getAppointmentTypeActingMap_coversEveryType_inEffectOrNot() {
    when(codeTables.findAllAppointmentTypes()).thenReturn(List.of(
        new ScalerAppointmentTypeEntity("ACT", "Acting", "Y", START, START.plusYears(1)),
        new ScalerAppointmentTypeEntity("CHK", "Check Scaler", "N", START, FAR_FUTURE)));

    assertEquals(Map.of("ACT", "Y", "CHK", "N"), service.getAppointmentTypeActingMap());
  }

  @Test
  void getSpeciesProductGradeXref_delegatesToRepository() {
    List<SpeciesProductGradeXref> rows = List.of(
        new SpeciesProductGradeXref().scaleSpeciesCode("FI").scaleProductCode("LT").scaleGradeCode("1"),
        new SpeciesProductGradeXref().scaleSpeciesCode("FI").scaleProductCode("XM").scaleGradeCode("xmFI"));
    when(repository.getSpeciesProductGradeXref()).thenReturn(rows);

    List<SpeciesProductGradeXref> result = service.getSpeciesProductGradeXref();

    assertEquals(rows, result);
    verify(repository).getSpeciesProductGradeXref();
  }

  @Test
  void getStaticLov_readsTheTableForTheKey_caseAndSpaceInsensitively() {
    stubTable(ScaleGradingSystemCodeEntity.class, List.of(
        new ScaleGradingSystemCodeEntity("B", "Both", START, FAR_FUTURE),
        new ScaleGradingSystemCodeEntity("C", "Coastal", START, FAR_FUTURE)));

    List<StaticLov> result = service.getStaticLov(" scale_grading_system_code ");

    assertEquals(2, result.size());
    assertEquals("SCALE_GRADING_SYSTEM_CODE", result.getFirst().getTableKey().get());
    assertEquals("B", result.getFirst().getCode().get());
    assertEquals("Coastal", result.get(1).getDescription().get());
    verify(codeTables).findCurrent(eq(ScaleGradingSystemCodeEntity.class), eq(LocalDateTime.now(CLOCK)));
  }

  @Test
  void getStaticLov_withNoKey_returnsEveryTable_inKeyOrder() {
    for (CodeTable table : CodeTable.values()) {
      stubTable(table.entity(), List.of());
    }
    stubTable(ScaleGradingSystemCodeEntity.class, List.of(new ScaleGradingSystemCodeEntity("C", "Coastal", START, FAR_FUTURE)));
    stubTable(ScaleMethodTypeCodeEntity.class, List.of(new ScaleMethodTypeCodeEntity("C", "Cruise Based", START, FAR_FUTURE)));

    List<StaticLov> result = service.getStaticLov(null);

    assertEquals(List.of("SCALE_GRADING_SYSTEM_CODE", "SCALE_METHOD_TYPE_CODE"),
        result.stream().map(r -> r.getTableKey().get()).toList());
  }

  @Test
  void getStaticLov_unknownKey_isEmpty_asThePackageReturned() {
    assertTrue(service.getStaticLov("CRUISE_TYPE_CODE").isEmpty());
  }

  @Test
  void getStaticLovDescriptionMap_upperCasesKeysAndMapsBlankToNull() {
    stubTable(ScalerPerformanceActnCodeEntity.class, List.of(
        new ScalerPerformanceActnCodeEntity("w", "Warning", START, FAR_FUTURE),
        new ScalerPerformanceActnCodeEntity("S", "   ", START, FAR_FUTURE)));

    Map<String, String> result = service.getStaticLovDescriptionMap("SCALER_PERFORMANCE_ACTN_CODE");

    // Keys are upper-cased for case-insensitive lookup.
    assertEquals("Warning", result.get("W"));
    // A blank description is present but maps to null so callers fall back to the raw code.
    assertTrue(result.containsKey("S"));
    assertNull(result.get("S"));
    assertFalse(result.containsKey("w"));
  }

  @Test
  void like_matchesAsSqlLike() {
    assertTrue(LovService.like("Weight Scale", null));
    assertTrue(LovService.like("Weight Scale", "Weight%"));
    assertTrue(LovService.like("W", "_"));
    assertTrue(LovService.like("a.b", "a.b"));
    assertFalse(LovService.like("axb", "a.b"));
    assertFalse(LovService.like(null, "W"));
  }
}
