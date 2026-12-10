package ca.bc.gov.nrs.scs.backend.service.report;

import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum;
import ca.bc.gov.nrs.scs.backend.model.report.ReportDefinition;
import ca.bc.gov.nrs.scs.backend.repository.ReportDataRepository;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import net.sf.jasperreports.engine.JasperReport;
import org.springframework.stereotype.Component;

/**
 * Renders the four letters in-process, from the templates the legacy report server ran
 * ({@code classpath:reports/SCS_REP0xx*.jrxml}) and rows from {@code SCS_CRYSTAL_REPORTS_PKG}.
 *
 * <p>Takes the same parameters the report server is sent ({@code P_LETTER_ID},
 * {@code P_SCALE_SIGNATORY_BLOCK_ID}, {@code P_CC_Field}, {@code P_SHOW_SIGNATURE_BLOCK}, ...),
 * calls each procedure the templates used to call from their own SQL, and hands each subreport to
 * its parent as {@code SRn_REPORT} + {@code SRn_ROWS}.
 */
@Component
public class EmbeddedLetterRenderer {

  static final String LETTER_ID = "P_LETTER_ID";
  static final String SIGNATORY_BLOCK_ID = "P_SCALE_SIGNATORY_BLOCK_ID";

  private static final String ISSUED_BY = "PRC_LETTER_ISSUED_BY_DETAILS";

  /** A subreport: its parameter prefix in the parent, its template, and where its rows come from. */
  record Subreport(String prefix, String template, String procedure, String argument) {}

  /** A letter: its main template, the procedure for its rows, and its subreports. */
  record Letter(String template, String procedure, List<Subreport> subreports) {}

  private static final Map<ReportDefinition, Letter> LETTERS = new EnumMap<>(ReportDefinition.class);

  static {
    LETTERS.put(ReportDefinition.SCALER_AUTHORIZATION_LETTER, new Letter("SCS_REP003", "PRC_REP003", List.of(
        new Subreport("SR1", "SCS_REP003_SR1", "PRC_REP003_SUB3", LETTER_ID), // authorized to (clauses)
        new Subreport("SR2", "SCS_REP003_SR2", "PRC_REP003_SUB", LETTER_ID), // at sites
        new Subreport("SR3", "SCS_REP003_SR3", "PRC_REP003_SUB2", LETTER_ID), // conditions
        new Subreport("SR4", "SCS_REP003_SR4", ISSUED_BY, SIGNATORY_BLOCK_ID))));
    LETTERS.put(ReportDefinition.CHECK_SCALE_ADVISORY_LETTER, new Letter("SCS_REP004", "PRC_REP004", List.of(
        new Subreport("SR1", "SCS_REP004_SR1", ISSUED_BY, SIGNATORY_BLOCK_ID))));
    LETTERS.put(ReportDefinition.SCALE_SITE_AUTHORIZATION_LETTER, new Letter("SCS_REP006", "PRC_REP006", List.of(
        new Subreport("SR1", "SCS_REP006_SR1", "PRC_REP006_SUB", LETTER_ID), // conditions
        new Subreport("SR2", "SCS_REP006_SR2", ISSUED_BY, SIGNATORY_BLOCK_ID))));
    LETTERS.put(ReportDefinition.MARK_SITE_DESIGNATION_LETTER, new Letter("SCS_REP011", "PRC_REP011", List.of(
        new Subreport("SR1", "SCS_REP011_SR1", "PRC_REP011", LETTER_ID), // sites
        new Subreport("SR2", "SCS_REP011_SR2", "PRC_REP011_SUB", LETTER_ID), // conditions
        new Subreport("SR3", "SCS_REP011_SR3", ISSUED_BY, SIGNATORY_BLOCK_ID), // issued at
        new Subreport("SR4", "SCS_REP011_SR4", ISSUED_BY, SIGNATORY_BLOCK_ID))));
  }

  private final ReportRenderer renderer;
  private final ReportDataRepository repository;

  public EmbeddedLetterRenderer(ReportRenderer renderer, ReportDataRepository repository) {
    this.renderer = renderer;
    this.repository = repository;
  }

  /** The definitions this renderer has templates for. */
  public static Set<ReportDefinition> supported() {
    return LETTERS.keySet();
  }

  /**
   * The letter's PDF.
   *
   * @param definition one of {@link #supported()}
   * @param parameters the report server's parameters, as {@code LetterService} builds them
   * @throws ReportGenerationException when the letter has no data or cannot be rendered
   */
  public byte[] render(ReportDefinition definition, Map<String, String> parameters) {
    return render(definition, parameters, OutputFormatEnum.PDF);
  }

  /** The letter as a PDF or an XLS workbook (the API accepts either; the screens ask for PDF). */
  public byte[] render(ReportDefinition definition, Map<String, String> parameters, OutputFormatEnum format) {
    Letter letter = LETTERS.get(definition);
    if (letter == null) {
      throw new ReportGenerationException("No embedded template for " + definition, null);
    }
    List<Map<String, Object>> rows = repository.rows(letter.procedure(), parameters.get(LETTER_ID));
    if (rows.isEmpty()) {
      throw new ReportGenerationException(
          letter.procedure() + " returned no rows for letter " + parameters.get(LETTER_ID), null);
    }

    Map<String, Object> fill = new HashMap<>(parameters);
    Map<String, List<Map<String, Object>>> fetched = new HashMap<>();
    for (Subreport sub : letter.subreports()) {
      String argument = parameters.get(sub.argument());
      List<Map<String, Object>> subRows = fetched.computeIfAbsent(
          sub.procedure() + "|" + argument, key -> repository.rows(sub.procedure(), argument));
      JasperReport report = renderer.compiled(sub.template());
      fill.put(sub.prefix() + "_REPORT", report);
      fill.put(sub.prefix() + "_ROWS", ReportRenderer.fit(report, subRows));
    }
    return renderer.render(letter.template(), fill, asRows(rows), format);
  }

  private static Collection<Map<String, ?>> asRows(List<Map<String, Object>> rows) {
    return new ArrayList<>(rows);
  }
}
