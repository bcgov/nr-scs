package ca.bc.gov.nrs.scs.backend.service;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.getNullable;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.trimToNull;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.upperOrNull;

import ca.bc.gov.nrs.scs.backend.entity.code.CodeTable;
import ca.bc.gov.nrs.scs.backend.entity.code.CodeTableEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScalerAppointmentTypeEntity;
import ca.bc.gov.nrs.scs.backend.entity.code.ScalerTrainingTypeEntity;
import ca.bc.gov.nrs.scs.backend.model.AppointmentTypeLov;
import ca.bc.gov.nrs.scs.backend.model.GradingCodeAppointmentTypeLov;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictRollupLov;
import ca.bc.gov.nrs.scs.backend.model.ScaleMethodTypeLov;
import ca.bc.gov.nrs.scs.backend.model.ScalerTrainingTypeLov;
import ca.bc.gov.nrs.scs.backend.model.SpeciesProductGradeXref;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import ca.bc.gov.nrs.scs.backend.repository.CodeTableRepository;
import ca.bc.gov.nrs.scs.backend.repository.LovRepository;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

/**
 * Lists of values, cached ({@code @Cacheable}, Caffeine, 24 h — see CacheConfig; maintenance screens
 * evict their own caches when they save).
 *
 * <p><b>Code tables</b> (static LOVs, appointment types, scale method types, exam / upgrade types) are
 * read through Hibernate ({@link CodeTableRepository}), as nr-cbr reads its code tables. They replace
 * {@code scs_static_lov_pkg.static_lov_recs} and the {@code scs_sclr_appt_lov_vw_pkg},
 * {@code SCS_SCALE_METHOD_TYP_CD_VW_PKG}, {@code scs_scty_lov_vw_pkg} and
 * {@code SCS_SCALER_APPOINTMENT_TYP_PKG} reads, and keep their filters and order: rows in effect
 * now, by description.
 *
 * <p>The other lists are not code tables and still come from their PL/SQL view packages
 * ({@link LovRepository}): region/district (org units), the grading-code and species/product/grade
 * cross-references, and authorization templates (data, not codes).
 */
@Service
public class LovService {

  private static final Logger log = LoggerFactory.getLogger(LovService.class);

  private final LovRepository repository;
  private final CodeTableRepository codeTables;
  private final Clock clock;

  @Autowired
  public LovService(LovRepository repository, CodeTableRepository codeTables) {
    this(repository, codeTables, Clock.systemDefaultZone());
  }

  /** For tests: a fixed "now" for the in-effect filter. */
  LovService(LovRepository repository, CodeTableRepository codeTables, Clock clock) {
    this.repository = repository;
    this.codeTables = codeTables;
    this.clock = clock;
  }

  private LocalDateTime now() {
    return LocalDateTime.now(clock);
  }

  @Cacheable("lov-region-district")
  public List<RegionDistrictLov> getRegionDistrictLov(
      String code,
      String description
  ) {
    return repository.getRegionDistrictLov(code, description);
  }

  @Cacheable("lov-region-district-rollup")
  public List<RegionDistrictRollupLov> getRegionDistrictRollupLov(
      Long orgUnitNo,
      String description,
      Long rollupRegionNo
  ) {
    return repository.getRegionDistrictRollupLov(orgUnitNo, description, rollupRegionNo);
  }

  /** Appointment types in effect, by description. {@code code} / {@code description} filter with SQL LIKE. */
  @Cacheable("lov-appointment-type")
  public List<AppointmentTypeLov> getAppointmentTypeLov(String code, String description) {
    return codeTables.findCurrent(ScalerAppointmentTypeEntity.class, now()).stream()
        .filter(row -> like(row.getCode(), code) && like(row.getDescription(), description))
        .map(row -> new AppointmentTypeLov().code(row.getCode()).description(row.getDescription()))
        .toList();
  }

  /** Scale method types in effect, by description, with their dates. Filters as above. */
  @Cacheable("lov-scale-method-type")
  public List<ScaleMethodTypeLov> getScaleMethodTypeLov(String code, String description) {
    return codeTables.findCurrent(CodeTable.SCALE_METHOD_TYPE_CODE.entity(), now()).stream()
        .filter(row -> like(row.getCode(), code) && like(row.getDescription(), description))
        .map(row -> new ScaleMethodTypeLov()
            .code(row.getCode())
            .description(row.getDescription())
            .effectiveDate(row.getEffectiveDate() == null ? null : row.getEffectiveDate().toLocalDate())
            .expiryDate(row.getExpiryDate() == null ? null : row.getExpiryDate().toLocalDate()))
        .toList();
  }

  @Cacheable("lov-grading-code-appointment-type")
  public List<GradingCodeAppointmentTypeLov> getGradingCodeAppointmentTypeLov() {
    return repository.getGradingCodeAppointmentTypeLov();
  }

  /** Returns the grading-code LOV indexed by {@code "gradingCode~appointmentType"} for O(1) enrichment lookups. */
  @Cacheable("lov-grading-code-appointment-type-map")
  public Map<String, GradingCodeAppointmentTypeLov> getGradingCodeAppointmentTypeLovMap() {
    return repository.getGradingCodeAppointmentTypeLov().stream()
        .filter(l -> l.getScaleGradingSystemCode() != null && l.getScalerAppointmentType() != null)
        .collect(Collectors.toMap(
            l -> gradingLovKey(getNullable(l.getScaleGradingSystemCode()), getNullable(l.getScalerAppointmentType())),
            l -> l,
            (a, b) -> a));
  }

  public static String gradingLovKey(String gradingCode, String apptType) {
    return gradingCode + "~" + apptType;
  }

  /** Exam / Upgrade (scaler training) types in effect, by description. */
  @Cacheable(value = "lov-scaler-training-type")
  public List<ScalerTrainingTypeLov> getScalerTrainingTypeLov() {
    return codeTables.findCurrent(ScalerTrainingTypeEntity.class, now()).stream()
        .map(row -> new ScalerTrainingTypeLov()
            .code(row.getCode())
            .description(row.getDescription())
            .scalerTrainingClassCode(row.getScalerTrainingClassCode())
            .licenceAccreditInd(row.getLicenceAccreditInd()))
        .toList();
  }

  @Cacheable("lov-species-product-grade-xref")
  public List<SpeciesProductGradeXref> getSpeciesProductGradeXref() {
    return repository.getSpeciesProductGradeXref();
  }

  /**
   * A code table's rows in effect, by description, for a table key ({@link CodeTable}). With no key,
   * every table, by key then description (the startup cache warmer's call). An unknown key — one of
   * the legacy union's cruise / waste tables SCS does not use, or a typo — is an empty list, as the
   * package returned.
   */
  @Cacheable("lov-static")
  public List<StaticLov> getStaticLov(String tableKey) {
    if (trimToNull(tableKey) == null) {
      List<StaticLov> all = new ArrayList<>();
      for (CodeTable table : CodeTable.values()) {
        all.addAll(staticRows(table));
      }
      return all;
    }
    return CodeTable.forKey(tableKey)
        .map(this::staticRows)
        .orElseGet(() -> {
          log.warn("Unknown static LOV table key: {}", tableKey);
          return List.of();
        });
  }

  private List<StaticLov> staticRows(CodeTable table) {
    List<? extends CodeTableEntity> rows = codeTables.findCurrent(table.entity(), now());
    return rows.stream()
        .map(row -> new StaticLov()
            .tableKey(table.tableKey())
            .code(row.getCode())
            .description(row.getDescription()))
        .toList();
  }

  @Cacheable("lov-template")
  public List<StaticLov> getTemplateLov(String filterField) {
    return repository.getTemplateLov(filterField);
  }

  /**
   * Builds a code &rarr; description map for a static LOV. Codes are upper-cased (LOV codes are
   * looked up case-insensitively); a blank/absent description maps to {@code null} so callers can
   * fall back to the raw code rather than render an empty label. Shared by the tabs that decode
   * LOV-backed columns server-side (e.g. inspection question answers, scaler performance remarks).
   */
  @Cacheable("lov-static-description-map")
  public Map<String, String> getStaticLovDescriptionMap(String tableKey) {
    Map<String, String> descriptions = new LinkedHashMap<>();
    for (StaticLov row : getStaticLov(tableKey)) {
      if (row == null || row.getCode() == null || !row.getCode().isPresent()) {
        continue;
      }
      String code = upperOrNull(row.getCode().get());
      if (code != null) {
        descriptions.put(code, trimToNull(getNullable(row.getDescription())));
      }
    }
    return descriptions;
  }

  /** Appointment type → acting indicator (Y/N), every type in effect or not. */
  @Cacheable(value = "lov-appointment-type-acting")
  public Map<String, String> getAppointmentTypeActingMap() {
    Map<String, String> acting = new HashMap<>();
    for (ScalerAppointmentTypeEntity type : codeTables.findAllAppointmentTypes()) {
      if (type.getCode() != null) {
        acting.put(type.getCode(), type.getActingInd());
      }
    }
    return acting;
  }

  /**
   * SQL {@code LIKE} on a cached list, as the packages filtered ({@code col like nvl(p, col)}): a blank
   * pattern matches everything, {@code %} and {@code _} are wildcards, otherwise an exact match.
   */
  static boolean like(String value, String pattern) {
    if (pattern == null || pattern.isEmpty()) {
      return true;
    }
    if (value == null) {
      return false;
    }
    StringBuilder regex = new StringBuilder();
    for (char ch : pattern.toCharArray()) {
      switch (ch) {
        case '%' -> regex.append(".*");
        case '_' -> regex.append('.');
        default -> regex.append(Pattern.quote(String.valueOf(ch)));
      }
    }
    return Pattern.compile(regex.toString(), Pattern.DOTALL).matcher(value).matches();
  }
}
