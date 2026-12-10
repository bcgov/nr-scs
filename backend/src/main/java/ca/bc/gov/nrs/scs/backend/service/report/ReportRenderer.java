package ca.bc.gov.nrs.scs.backend.service.report;

import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum;
import jakarta.annotation.PostConstruct;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import net.sf.jasperreports.engine.JRException;
import net.sf.jasperreports.engine.JRField;
import net.sf.jasperreports.engine.JRParameter;
import net.sf.jasperreports.engine.JasperCompileManager;
import net.sf.jasperreports.engine.JasperExportManager;
import net.sf.jasperreports.engine.JasperFillManager;
import net.sf.jasperreports.engine.JasperPrint;
import net.sf.jasperreports.engine.JasperReport;
import net.sf.jasperreports.engine.data.JRMapCollectionDataSource;
import net.sf.jasperreports.engine.export.JRXlsExporter;
import net.sf.jasperreports.engine.util.JRSwapFile;
import net.sf.jasperreports.engine.fill.JRSwapFileVirtualizer;
import net.sf.jasperreports.export.SimpleExporterInput;
import net.sf.jasperreports.export.SimpleOutputStreamExporterOutput;
import net.sf.jasperreports.export.SimpleXlsReportConfiguration;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

/**
 * Fills a report template with rows and produces a PDF, in-process (nr-cbr's embedded pattern).
 *
 * <p>The templates are {@code classpath:reports/<NAME>.jrxml}, compiled once and kept: all of them
 * on a background thread as the application starts, so the first user to ask for a letter does not
 * wait a few seconds for the compiler. One asked for before its turn is compiled there and then.
 *
 * <p>The templates carry no SQL: the rows come from {@code SCS_CRYSTAL_REPORTS_PKG} through the
 * repository, as maps keyed by the template's field names. A subreport is handed to its parent as
 * two parameters, {@code SRn_REPORT} (the compiled template, from {@link #compiled}) and
 * {@code SRn_ROWS} (its rows).
 *
 * <p>The templates name Arial; {@code jasperreports_extension.properties} draws it as Liberation
 * Sans, which the container has because it is on the classpath.
 */
@Component
public class ReportRenderer {

  private static final Logger log = LogManager.getLogger(ReportRenderer.class);

  private static final String TEMPLATES = "classpath:reports/*.jrxml";

  /** Rows above which a fill pages out to a swap file instead of holding every page in the heap. */
  static final int VIRTUALIZE_ABOVE_ROWS = 2_000;

  /** Rows an XLS sheet is given before the export starts another (the format's limit is 65,536). */
  static final int XLS_ROWS_PER_SHEET = 65_000;

  /** Pages above which a report is refused as XLS (see {@link #exportXls}). */
  static final int XLS_MAX_PAGES = 400;

  private static final long XLS_WAIT_SECONDS = 120;

  /** One XLS export at a time: each holds its whole workbook in the heap. */
  private final Semaphore xlsExports = new Semaphore(1, true);

  /** Filled pages a virtualized fill keeps in the heap. */
  private static final int VIRTUALIZER_PAGES_IN_MEMORY = 50;

  private final Map<String, JasperReport> compiled = new ConcurrentHashMap<>();

  /**
   * Compiles every template in the background. Off the startup thread, so the application is not
   * held from serving while it runs; a template that fails is logged and left to fail again, with
   * its cause, when it is asked for — one broken letter must not take the others down.
   */
  @PostConstruct
  void compileAll() {
    Thread.ofVirtual().name("report-compile").start(this::compileTemplates);
  }

  /** Compiles every template on the classpath; the names of those that compiled. */
  List<String> compileTemplates() {
    List<String> done = new ArrayList<>();
    Resource[] templates;
    try {
      templates = new PathMatchingResourcePatternResolver().getResources(TEMPLATES);
    } catch (IOException ex) {
      log.error("Could not list the report templates to compile", ex);
      return done;
    }
    for (Resource template : templates) {
      String filename = template.getFilename();
      if (filename == null) {
        continue;
      }
      String name = filename.replaceFirst("\\.jrxml$", "");
      try {
        compiled(name);
        done.add(name);
        log.debug("Compiled report template {}", name);
      } catch (RuntimeException ex) {
        log.error("Report template {} did not compile; it will fail when asked for", name, ex);
      }
    }
    return done;
  }

  /**
   * The PDF of a template filled with these rows.
   *
   * @param template   the template's name, without folder or extension
   * @param parameters the template's {@code $P{...}} values, subreports included
   * @param rows       one map per detail row, keyed by the template's {@code $F{...}} names
   * @throws ReportGenerationException when the template cannot be compiled, filled or exported
   */
  public byte[] pdf(
      String template, Map<String, Object> parameters, Collection<Map<String, ?>> rows) {
    return render(template, parameters, rows, OutputFormatEnum.PDF);
  }

  /**
   * A template filled with these rows, as a PDF or an XLS workbook.
   *
   * <p>A large fill swaps its finished pages to a temporary file ({@link JRSwapFileVirtualizer})
   * rather than holding the whole report in the heap: a register for every district runs to hundreds
   * of pages.
   *
   * @throws ReportGenerationException when the template cannot be compiled, filled or exported
   */
  public byte[] render(String template, Map<String, Object> parameters,
      Collection<? extends Map<String, ?>> rows, OutputFormatEnum format) {
    try (Virtualization virtualization =
            new Virtualization(rows.size() > VIRTUALIZE_ABOVE_ROWS ? virtualizer() : null);
        ByteArrayOutputStream out = new ByteArrayOutputStream()) {
      JRSwapFileVirtualizer virtualizer = virtualization.virtualizer();
      JasperReport report = compiled(template);
      Map<String, Object> fill = new HashMap<>(parameters);
      if (virtualizer != null) {
        fill.put(JRParameter.REPORT_VIRTUALIZER, virtualizer);
      }
      JasperPrint print = JasperFillManager.fillReport(
          report, fill, new JRMapCollectionDataSource(fit(report, rows)));
      if (virtualizer != null) {
        virtualizer.setReadOnly(true);
      }
      if (OutputFormatEnum.XLS.equals(format)) {
        exportXls(print, out);
      } else {
        export(print, format, out);
      }
      return out.toByteArray();
    } catch (JRException | IOException | RuntimeException ex) {
      if (ex instanceof ReportGenerationException || ex instanceof BadRequestException) {
        throw (RuntimeException) ex;
      }
      throw new ReportGenerationException("Could not produce the " + template + " report", ex);
    }
  }

  /** A fill's swap-file virtualizer, if it has one, cleaned up (its file deleted) when the fill ends. */
  private record Virtualization(JRSwapFileVirtualizer virtualizer) implements AutoCloseable {
    @Override
    public void close() {
      if (virtualizer != null) {
        virtualizer.cleanup();
      }
    }
  }

  /**
   * A filled report written out as a PDF, or as an XLS workbook in the shape the report server's
   * Excel output had: one sheet (more only past {@link #XLS_ROWS_PER_SHEET} rows), numbers and dates
   * as typed cells, without the blank rows a page's layout leaves between its lines.
   */
  static void export(JasperPrint print, OutputFormatEnum format, OutputStream out) throws JRException {
    if (OutputFormatEnum.XLS.equals(format)) {
      JRXlsExporter exporter = new JRXlsExporter();
      exporter.setExporterInput(new SimpleExporterInput(print));
      exporter.setExporterOutput(new SimpleOutputStreamExporterOutput(out));
      SimpleXlsReportConfiguration configuration = new SimpleXlsReportConfiguration();
      configuration.setOnePagePerSheet(false);
      configuration.setDetectCellType(true);
      configuration.setRemoveEmptySpaceBetweenRows(true);
      configuration.setRemoveEmptySpaceBetweenColumns(true);
      configuration.setWhitePageBackground(false);
      configuration.setCollapseRowSpan(false);
      // An .xls sheet holds 65,536 rows; a register for every district runs past that, so it carries
      // on in further sheets rather than failing.
      configuration.setMaxRowsPerSheet(XLS_ROWS_PER_SHEET);
      configuration.setSheetNames(new String[] {sheetName(print.getName())});
      exporter.setConfiguration(configuration);
      exporter.exportReport();
    } else {
      JasperExportManager.exportReportToPdfStream(print, out);
    }
  }

  /**
   * An XLS export, guarded. POI's .xls workbook holds every cell in the heap until it is written
   * (about 0.65 MB a page: a 340-page register needs some 250 MB), and a heap exhausted ends the JVM
   * ({@code -XX:+ExitOnOutOfMemoryError}). So one XLS export runs at a time, and a report longer than
   * {@link #XLS_MAX_PAGES} pages is refused: the Scaler Register for every district is 1,580 pages.
   */
  private void exportXls(JasperPrint print, OutputStream out) throws JRException {
    int pages = print.getPages().size();
    if (pages > XLS_MAX_PAGES) {
      throw new BadRequestException("This report is too large to produce as an XLS file (" + pages
          + " pages; the limit is " + XLS_MAX_PAGES + "). Choose PDF, or narrow the criteria.");
    }
    boolean acquired;
    try {
      acquired = xlsExports.tryAcquire(XLS_WAIT_SECONDS, TimeUnit.SECONDS);
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      throw new ReportGenerationException("Interrupted while waiting to export XLS", ex);
    }
    if (!acquired) {
      throw new ReportGenerationException("Another XLS export is still running", null);
    }
    try {
      export(print, OutputFormatEnum.XLS, out);
    } finally {
      xlsExports.release();
    }
  }

  /** Excel allows 31 characters and none of {@code []:*?/\} in a sheet name. */
  private static String sheetName(String name) {
    String safe = name == null ? "Report" : name.replaceAll("[\\[\\]:*?/\\\\]", " ");
    return safe.length() > 31 ? safe.substring(0, 31) : safe;
  }

  private static JRSwapFileVirtualizer virtualizer() {
    String tmp = System.getProperty("java.io.tmpdir");
    return new JRSwapFileVirtualizer(VIRTUALIZER_PAGES_IN_MEMORY, new JRSwapFile(tmp, 4096, 1024), true);
  }

  /**
   * Rows fitted to a template's fields, as the report server's JDBC data source read them:
   * <ul>
   *   <li>a column matches its field whatever the case ({@code ORG_UNIT_NAME} fills
   *       {@code $F{org_unit_name}}), as JDBC column lookup does;
   *   <li>each value is converted to the class its field declares ({@code getString} for a
   *       {@code String} field, ...), so a template may name a {@code NUMBER} column as a String.
   * </ul>
   */
  public static List<Map<String, ?>> fit(
      JasperReport report, Collection<? extends Map<String, ?>> rows) {
    Map<String, JRField> fields = new HashMap<>();
    if (report.getFields() != null) {
      for (JRField field : report.getFields()) {
        fields.put(field.getName().toUpperCase(), field);
      }
    }
    List<Map<String, ?>> fitted = new ArrayList<>(rows.size());
    for (Map<String, ?> row : rows) {
      Map<String, Object> copy = HashMap.newHashMap(row.size());
      for (Map.Entry<String, ?> column : row.entrySet()) {
        JRField field = fields.get(column.getKey().toUpperCase());
        if (field == null) {
          copy.put(column.getKey(), column.getValue());
        } else {
          copy.put(field.getName(), convert(column.getValue(), field.getValueClass()));
        }
      }
      fitted.add(copy);
    }
    return fitted;
  }

  static Object convert(Object value, Class<?> type) {
    if (value == null || type == null || type.isInstance(value)) {
      return value;
    }
    if (type == String.class) {
      return value instanceof BigDecimal number ? number.toPlainString() : value.toString();
    }
    if (value instanceof Number number) {
      return convertNumber(number, type);
    }
    if (value instanceof String text && !text.isBlank() && type == BigDecimal.class) {
      return new BigDecimal(text.trim());
    }
    if (value instanceof java.util.Date date && java.util.Date.class.isAssignableFrom(type)) {
      return type == java.sql.Date.class
          ? new java.sql.Date(date.getTime())
          : new Timestamp(date.getTime());
    }
    return value;
  }

  /** A number as the field's numeric class; unchanged when the field is of another class. */
  private static Object convertNumber(Number number, Class<?> type) {
    if (type == BigDecimal.class) {
      return new BigDecimal(number.toString());
    }
    if (type == Integer.class) {
      return number.intValue();
    }
    if (type == Long.class) {
      return number.longValue();
    }
    if (type == Double.class) {
      return number.doubleValue();
    }
    return number;
  }

  /** A template compiled, to hand to another as a subreport parameter. */
  public JasperReport compiled(String template) {
    return compiled.computeIfAbsent(template, ReportRenderer::compile);
  }

  private static JasperReport compile(String template) {
    ClassPathResource resource = new ClassPathResource("reports/" + template + ".jrxml");
    try (InputStream jrxml = resource.getInputStream()) {
      return JasperCompileManager.compileReport(jrxml);
    } catch (IOException ex) {
      throw new ReportGenerationException("No report template " + template, ex);
    } catch (JRException ex) {
      throw new ReportGenerationException("Could not compile the " + template + " report", ex);
    }
  }
}
