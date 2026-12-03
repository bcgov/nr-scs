package ca.bc.gov.nrs.scs.backend.entity.code;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/**
 * The code tables the app reads as static LOVs, by the {@code tableKey} the frontend asks for
 * ({@code GET /api/static-lov?tableKey=…}). These are the keys of the legacy
 * {@code scs_static_lov_pkg.static_lov_recs} union that SCS uses; the union's other keys (cruise,
 * waste, basal area, timber status) belong to features SCS does not implement.
 */
public enum CodeTable {
  CHECK_SCALE_TYPE_CODE("CHECK_SCALE_TYPE_CODE", CheckScaleTypeCodeEntity.class),
  EXEMPT_MARK_METHOD_CODE("EXEMPT_MARK_METHOD_CODE", ExemptMarkMethodCodeEntity.class),
  INSPECTION_ANSWER_CODE("INSPECTION_ANSWER_CODE", InspectionAnswerCodeEntity.class),
  RISK_TYPE_CODE("RISK_TYPE_CODE", RiskTypeCodeEntity.class),
  SCALE_CONDITION_CLASS_CODE("SCALE_CONDITION_CLASS_CODE", ScaleConditionClassCodeEntity.class),
  SCALE_GRADE_CODE("SCALE_GRADE_CODE", ScaleGradeCodeEntity.class),
  SCALE_GRADING_SYSTEM_CODE("SCALE_GRADING_SYSTEM_CODE", ScaleGradingSystemCodeEntity.class),
  SCALE_METHOD_TYPE_CODE("SCALE_METHOD_TYPE_CODE", ScaleMethodTypeCodeEntity.class),
  SCALE_PRODUCT_CODE("SCALE_PRODUCT_CODE", ScaleProductCodeEntity.class),
  SCALE_SITE_INSPCTN_TYPE_CODE("SCALE_SITE_INSPCTN_TYPE_CODE", ScaleSiteInspctnTypeCodeEntity.class),
  SCALE_SITE_PRIORITY_CODE("SCALE_SITE_PRIORITY_CODE", ScaleSitePriorityCodeEntity.class),
  SCALE_SPECIES_CODE("SCALE_SPECIES_CODE", ScaleSpeciesCodeEntity.class),
  SCALER_LICENCE_TYPE_CODE("SCALER_LICENCE_TYPE_CODE", ScalerLicenceTypeCodeEntity.class),
  SCALER_TRAINING_CLASS_CODE("SCALER_TRAINING_CLASS_CODE", ScalerTrainingClassCodeEntity.class),
  SCALER_PERFORMANCE_ACTN_CODE("SCALER_PERFORMANCE_ACTN_CODE", ScalerPerformanceActnCodeEntity.class),
  SCALER_PERFORMANCE_OUTCM_CODE("SCALER_PERFORMANCE_OUTCM_CODE", ScalerPerformanceOutcmCodeEntity.class);

  private final String tableKey;
  private final Class<? extends CodeTableEntity> entity;

  CodeTable(String tableKey, Class<? extends CodeTableEntity> entity) {
    this.tableKey = tableKey;
    this.entity = entity;
  }

  public String tableKey() {
    return tableKey;
  }

  public Class<? extends CodeTableEntity> entity() {
    return entity;
  }

  /** The table for a frontend table key, case-insensitively. */
  public static Optional<CodeTable> forKey(String tableKey) {
    if (tableKey == null || tableKey.isBlank()) {
      return Optional.empty();
    }
    String key = tableKey.trim().toUpperCase(Locale.ROOT);
    return Arrays.stream(values()).filter(t -> t.tableKey.equals(key)).findFirst();
  }
}
