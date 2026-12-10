package ca.bc.gov.nrs.scs.backend.service.report;

import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum;
import ca.bc.gov.nrs.scs.backend.model.report.ReportDefinition;
import ca.bc.gov.nrs.scs.backend.repository.ReportDataRepository;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import net.sf.jasperreports.engine.JasperReport;
import org.springframework.stereotype.Component;

/**
 * Renders the nine reports (registers, exception and performance reports, site compliance)
 * in-process, from the templates the legacy report server ran ({@code classpath:reports/}) and rows
 * from {@code SCS_CRYSTAL_REPORTS_PKG}, as PDF or XLS.
 *
 * <p>Each procedure is called in named notation with exactly the arguments its template's
 * {@code queryString} passed, valued from the parameters {@code ReportService} builds for the report
 * server, so the criteria, sorts and the procedures' own defaults work as before.
 *
 * <p>A subreport goes to its parent as {@code SRn_REPORT} and {@code SRn_ROWS}, the latter one of:
 * <ul>
 *   <li>its rows ({@link Fixed}, {@link OrgUnitName}), or
 *   <li>a function from the key the parent row passes to that row's rows, which the template calls
 *       per row: a procedure called per key ({@link PerKey}, cached), or the main rows with that key
 *       ({@link MainRowsWith}) — the registers' subreports re-ran the main procedure on the server and
 *       filtered it to the row; the rows already fetched are handed over instead.
 * </ul>
 */
@Component
public class EmbeddedReportRenderer {

  /** Where a subreport's rows come from. */
  sealed interface Source permits Fixed, PerKey, MainRowsWith, OrgUnitName {}

  /** A procedure called once, with these arguments from the parameters. */
  record Fixed(String procedure, List<String> arguments) implements Source {}

  /**
   * A procedure called per parent row: {@code keyArgument} is the row's key, the rest parameters.
   * The keys are the main rows' {@code keyField} values, fetched before the fill a few at a time.
   */
  record PerKey(String procedure, String keyArgument, List<String> arguments, String keyField)
      implements Source {}

  /** The main procedure's rows whose {@code field} equals the parent row's key. */
  record MainRowsWith(String field) implements Source {}

  /** {@code ORG_UNIT_NAME} of the org unit named by a parameter. */
  record OrgUnitName(String parameter) implements Source {}

  record Subreport(String prefix, String template, Source source) {}

  record Report(String template, String procedure, List<String> arguments, List<Subreport> subreports) {}

  /** Procedure arguments shared by several reports. */
  private static final String P_ORG_UNIT_CODE = "P_ORG_UNIT_CODE";
  private static final String P_FROM_DATE = "P_FROM_DATE";
  private static final String P_TO_DATE = "P_TO_DATE";
  private static final String P_PRIMARY_SORT = "P_PRIMARY_SORT";
  private static final String P_SECONDARY_SORT = "P_SECONDARY_SORT";

  private static final List<String> DISTRICT_DATES = List.of(P_ORG_UNIT_CODE, P_FROM_DATE, P_TO_DATE);

  private static final Map<ReportDefinition, Report> REPORTS = new EnumMap<>(ReportDefinition.class);

  static {
    REPORTS.put(ReportDefinition.SCALER_REGISTER, new Report("SCS_REP005", "PRC_REP005_MAIN",
        List.of(P_ORG_UNIT_CODE, "P_LICENSE_STATUS", "P_APPOINTMENT_TYPES", "P_SITE_AUTH_STATUS",
            "P_SCALER_AUTH_FROM_DATE", "P_SCALER_AUTH_TO_DATE", P_PRIMARY_SORT, P_SECONDARY_SORT),
        List.of(
            // site authorizations of the row's scaler
            new Subreport("SR1", "SCS_REP005_SR1", new PerKey("PRC_REP005_SUB", "P_SCALER_LICENCE_NO",
                List.of("P_SITE_AUTH_STATUS", "P_SCALER_AUTH_FROM_DATE", "P_SCALER_AUTH_TO_DATE"),
                "SCALER_LICENCE_NO")),
            // the scaler's further appointment types
            new Subreport("SR2", "SCS_REP005_SR2", new MainRowsWith("SCALER_LICENCE_NO")),
            new Subreport("SR3", "SCS_REP005_SR3", new OrgUnitName(P_ORG_UNIT_CODE)))));
    REPORTS.put(ReportDefinition.SCALE_SITE_REGISTER, new Report("SCS_REP007", "PRC_REP007_MAIN",
        List.of(P_ORG_UNIT_CODE, "P_SCALE_TYPE", "P_SCALE_SITE_NMBR", "P_SCALE_SITE_STATUS",
            "P_SCALE_SITE_FROM_DATE", "P_SCALE_SITE_TO_DATE", "P_AUTH_SCALER_ONLY", P_PRIMARY_SORT,
            P_SECONDARY_SORT),
        List.of(
            // the site's authorizations
            new Subreport("SR1", "SCS_REP007_SR1", new MainRowsWith("SCALE_SITE_ID_NMBR")),
            new Subreport("SR2", "SCS_REP007_SR2", new OrgUnitName(P_ORG_UNIT_CODE)))));
    REPORTS.put(ReportDefinition.MARK_SITE_DESIGNATION, new Report("SCS_REP010", "PRC_REP010",
        List.of(P_ORG_UNIT_CODE, "P_MARK_SITE", "P_MARK_EXEMPTION", "P_EFFECTIVE_DATE_FROM",
            "P_EFFECTIVE_DATE_TO", "P_EXPIRY_DATE_FROM", "P_EXPIRY_DATE_TO",
            "P_SM1", "P_SM2", "P_SM3", "P_SM4", "P_SM5", "P_SM6"),
        List.of()));
    REPORTS.put(ReportDefinition.DESIGNATED_MARKS_EXCEPTION, new Report("SCS_REP002", "PRC_REP002",
        List.of(P_FROM_DATE, P_TO_DATE, P_ORG_UNIT_CODE, "P_TM_ORG_UNIT_CODE",
            "P_SS1", "P_SS2", "P_SS3", "P_SS4", "P_SS5", "P_SS6",
            "P_TM1", "P_TM2", "P_TM3", "P_TM4", "P_TM5", "P_TM6"),
        List.of()));
    REPORTS.put(ReportDefinition.SCALING_ADMINISTRATION,
        new Report("SCS_REP015", "PRC_REP015", DISTRICT_DATES, List.of()));
    REPORTS.put(ReportDefinition.SCALING_EXCEPTION, new Report("SCS_REP016", "PRC_REP016",
        List.of(P_ORG_UNIT_CODE, P_FROM_DATE, P_TO_DATE, P_PRIMARY_SORT, P_SECONDARY_SORT),
        List.of()));
    REPORTS.put(ReportDefinition.DISTRICT_CHECK_SCALE_PERFORMANCE,
        new Report("SCS_REP025", "PRC_REP025", DISTRICT_DATES, List.of()));
    REPORTS.put(ReportDefinition.DISTRICT_SITE_INSPECTION_PERFORMANCE,
        new Report("SCS_REP026", "PRC_REP026", DISTRICT_DATES, List.of(
            // the site's inspections in the period
            new Subreport("SR1", "SCS_REP026_SR1",
                new PerKey("PRC_REP026_SUB", "P_SITE_NO", List.of(P_FROM_DATE, P_TO_DATE),
                    "SCALE_SITE_NO")))));
    REPORTS.put(ReportDefinition.SCALE_SITE_COMPLIANCE, new Report("SCS_REP014", "PRC_REP014",
        List.of("P_INSPECTION_ID"),
        List.of(new Subreport("SR1", "SCS_REP014_SR1",
            new Fixed("PRC_REP014_SUB", List.of("P_INSPECTION_ID"))))));
  }

  private final ReportRenderer renderer;
  private final ReportDataRepository repository;

  public EmbeddedReportRenderer(ReportRenderer renderer, ReportDataRepository repository) {
    this.renderer = renderer;
    this.repository = repository;
  }

  /** The definitions this renderer has templates for. */
  public static Set<ReportDefinition> supported() {
    return REPORTS.keySet();
  }

  /**
   * The report, as a PDF or an XLS workbook. No rows is not an error: the template prints its
   * headers with an empty body, as the server did.
   *
   * @param parameters the report server's parameters, as the report request builds them
   * @throws ReportGenerationException when the report cannot be rendered
   */
  public byte[] render(ReportDefinition definition, Map<String, String> parameters, OutputFormatEnum format) {
    Report report = REPORTS.get(definition);
    if (report == null) {
      throw new ReportGenerationException("No embedded template for " + definition, null);
    }
    List<Map<String, Object>> rows =
        repository.rows(report.procedure(), arguments(report.arguments(), parameters));

    Map<String, Object> fill = new HashMap<>(parameters);
    for (Subreport sub : report.subreports()) {
      JasperReport compiled = renderer.compiled(sub.template());
      fill.put(sub.prefix() + "_REPORT", compiled);
      fill.put(sub.prefix() + "_ROWS", subreportRows(sub.source(), compiled, parameters, rows));
    }
    return renderer.render(report.template(), fill, rows, format);
  }

  private Object subreportRows(Source source, JasperReport compiled, Map<String, String> parameters,
      List<Map<String, Object>> mainRows) {
    return switch (source) {
      case Fixed(String procedure, List<String> procedureArguments) -> ReportRenderer.fit(compiled,
          repository.rows(procedure, arguments(procedureArguments, parameters)));
      case OrgUnitName(String parameter) -> ReportRenderer.fit(compiled,
          repository.orgUnitName(parameters.get(parameter)));
      case PerKey perKey -> perKey(perKey, compiled, parameters, mainRows);
      case MainRowsWith(String field) -> mainRowsWith(field, compiled, mainRows);
    };
  }

  /**
   * A per-row subreport's rows by key. Called once per key, as the server's template called it once
   * per row; a register for every district has thousands of keys, so they are fetched before the fill,
   * {@link #PREFETCH_CONNECTIONS} calls at a time, rather than one after another as Jasper reaches them.
   */
  private Function<Object, Collection<Map<String, ?>>> perKey(PerKey source, JasperReport compiled,
      Map<String, String> parameters, List<Map<String, Object>> mainRows) {
    Map<String, Collection<Map<String, ?>>> cache = new ConcurrentHashMap<>();
    Function<String, Collection<Map<String, ?>>> fetch = key -> {
      Map<String, String> arguments = new LinkedHashMap<>();
      arguments.put(source.keyArgument(), key);
      arguments.putAll(arguments(source.arguments(), parameters));
      return ReportRenderer.fit(compiled, repository.rows(source.procedure(), arguments));
    };
    prefetch(mainRows, source.keyField(), fetch, cache);
    return key -> key == null ? List.of() : cache.computeIfAbsent(text(key), fetch);
  }

  /** Simultaneous calls one report's prefetch makes; three reports at once stay well inside the pool. */
  static final int PREFETCH_CONNECTIONS = 4;

  private static void prefetch(List<Map<String, Object>> mainRows, String keyField,
      Function<String, Collection<Map<String, ?>>> fetch, Map<String, Collection<Map<String, ?>>> cache) {
    Set<String> keys = new java.util.LinkedHashSet<>();
    for (Map<String, Object> row : mainRows) {
      Object key = row.get(keyField);
      if (key != null) {
        keys.add(text(key));
      }
    }
    if (keys.size() < 2) {
      return; // fetched as the fill asks
    }
    try (java.util.concurrent.ExecutorService pool =
        java.util.concurrent.Executors.newFixedThreadPool(PREFETCH_CONNECTIONS)) {
      List<java.util.concurrent.Future<?>> pending = new ArrayList<>();
      for (String key : keys) {
        pending.add(pool.submit(() -> cache.put(key, fetch.apply(key))));
      }
      for (java.util.concurrent.Future<?> done : pending) {
        done.get();
      }
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      throw new ReportGenerationException("Interrupted while fetching subreport rows", ex);
    } catch (java.util.concurrent.ExecutionException ex) {
      throw new ReportGenerationException("Could not fetch subreport rows", ex.getCause());
    }
  }

  private static Function<Object, Collection<Map<String, ?>>> mainRowsWith(
      String field, JasperReport compiled, List<Map<String, Object>> mainRows) {
    Map<String, List<Map<String, Object>>> byKey = new HashMap<>();
    for (Map<String, Object> row : mainRows) {
      Object value = row.get(field);
      if (value != null) {
        byKey.computeIfAbsent(text(value), k -> new ArrayList<>()).add(row);
      }
    }
    Map<String, Collection<Map<String, ?>>> fitted = new ConcurrentHashMap<>();
    return key -> key == null ? List.of() : fitted.computeIfAbsent(text(key),
        k -> ReportRenderer.fit(compiled, byKey.getOrDefault(k, List.of())));
  }

  /** The named arguments of a call, valued from the report server's parameters. */
  static Map<String, String> arguments(List<String> names, Map<String, String> parameters) {
    Map<String, String> arguments = new LinkedHashMap<>();
    for (String name : names) {
      arguments.put(name, parameters.getOrDefault(name, ""));
    }
    return arguments;
  }

  private static String text(Object value) {
    return value instanceof BigDecimal number ? number.toPlainString() : value.toString();
  }
}
