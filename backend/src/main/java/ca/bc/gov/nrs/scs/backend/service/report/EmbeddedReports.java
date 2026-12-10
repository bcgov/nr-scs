package ca.bc.gov.nrs.scs.backend.service.report;

import ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum;
import ca.bc.gov.nrs.scs.backend.model.report.ReportDefinition;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.util.Collections;
import java.util.EnumSet;
import java.util.Set;
import org.springframework.http.MediaType;

/**
 * The {@code reports.embedded} ({@code REPORTS_EMBEDDED}) setting: which {@link ReportDefinition}s
 * are rendered in-process ({@link EmbeddedLetterRenderer}, {@link EmbeddedReportRenderer}) rather
 * than by the report server ({@code JasperServerClient}).
 */
public final class EmbeddedReports {

  /** application/vnd.ms-excel, the type the report server returns for XLS. */
  public static final MediaType XLS = MediaType.parseMediaType("application/vnd.ms-excel");

  private EmbeddedReports() {}

  /** Every definition with an embedded template: the four letters and the nine reports. */
  public static Set<ReportDefinition> supported() {
    Set<ReportDefinition> all = EnumSet.noneOf(ReportDefinition.class);
    all.addAll(EmbeddedLetterRenderer.supported());
    all.addAll(EmbeddedReportRenderer.supported());
    return Collections.unmodifiableSet(all);
  }

  /**
   * The definitions a {@code reports.embedded} value names: a comma list of {@link ReportDefinition}
   * names, any case. Blank (or absent) is none, so everything goes to the report server.
   *
   * @throws IllegalStateException for a name that is not a definition or has no embedded template,
   *     so a mistyped setting stops startup rather than silently routing to the server
   */
  public static Set<ReportDefinition> parse(String setting) {
    Set<ReportDefinition> definitions = EnumSet.noneOf(ReportDefinition.class);
    if (SCSUtils.isBlank(setting)) {
      return definitions;
    }
    Set<ReportDefinition> supported = supported();
    for (String name : setting.split(",")) {
      String trimmed = name.trim();
      if (trimmed.isEmpty()) {
        continue;
      }
      ReportDefinition definition;
      try {
        definition = ReportDefinition.valueOf(trimmed.toUpperCase());
      } catch (IllegalArgumentException ex) {
        throw new IllegalStateException("reports.embedded: no report named " + trimmed, ex);
      }
      if (!supported.contains(definition)) {
        throw new IllegalStateException(
            "reports.embedded: " + trimmed + " has no embedded template; only " + supported + " do");
      }
      definitions.add(definition);
    }
    return definitions;
  }

  /** The media type the report server answered with for this format. */
  public static MediaType mediaType(OutputFormatEnum format) {
    return OutputFormatEnum.XLS.equals(format) ? XLS : MediaType.APPLICATION_PDF;
  }
}
