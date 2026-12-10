package ca.bc.gov.nrs.scs.backend.service.report;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.SortOrder;
import ca.bc.gov.nrs.scs.backend.model.report.DesignatedMarksExceptionReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.DistrictPerformanceReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.MarkSiteDesignationReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum;
import ca.bc.gov.nrs.scs.backend.model.report.ReportDefinition;
import ca.bc.gov.nrs.scs.backend.model.report.ReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.ScaleSiteComplianceReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.ScaleSiteRegisterReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.ScalerRegisterReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.ScalingAdministrationReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.ScalingExceptionReportRequest;
import ca.bc.gov.nrs.scs.backend.repository.ReportDataRepository;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import net.sf.jasperreports.engine.JRField;
import net.sf.jasperreports.engine.JasperReport;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * The nine reports rendered by the real templates, as PDF and XLS, from representative rows (made
 * up, one value per declared field), and the procedure arguments each report's criteria become.
 */
@DisplayName("EmbeddedReportRenderer")
class EmbeddedReportRendererTest {

  private static ReportRenderer renderer;

  private ReportDataRepository repository;
  private EmbeddedReportRenderer reports;

  @BeforeAll
  static void compileOnce() {
    renderer = new ReportRenderer();
  }

  @BeforeEach
  void setUp() {
    repository = mock(ReportDataRepository.class);
    reports = new EmbeddedReportRenderer(renderer, repository);
  }

  /** Each report: its definition, template, main procedure, and a request with typical criteria. */
  static Stream<Arguments> reports() {
    return Stream.of(
        Arguments.of(ReportDefinition.SCALER_REGISTER, "SCS_REP005", "PRC_REP005_MAIN", scalerRegister()),
        Arguments.of(ReportDefinition.SCALE_SITE_REGISTER, "SCS_REP007", "PRC_REP007_MAIN", siteRegister()),
        Arguments.of(ReportDefinition.MARK_SITE_DESIGNATION, "SCS_REP010", "PRC_REP010", markSite()),
        Arguments.of(ReportDefinition.DESIGNATED_MARKS_EXCEPTION, "SCS_REP002", "PRC_REP002", marksException()),
        Arguments.of(ReportDefinition.SCALING_ADMINISTRATION, "SCS_REP015", "PRC_REP015",
            dated(new ScalingAdministrationReportRequest())),
        Arguments.of(ReportDefinition.SCALING_EXCEPTION, "SCS_REP016", "PRC_REP016", scalingException()),
        Arguments.of(ReportDefinition.DISTRICT_CHECK_SCALE_PERFORMANCE, "SCS_REP025", "PRC_REP025",
            dated(new DistrictPerformanceReportRequest())),
        Arguments.of(ReportDefinition.DISTRICT_SITE_INSPECTION_PERFORMANCE, "SCS_REP026", "PRC_REP026",
            dated(new DistrictPerformanceReportRequest())),
        Arguments.of(ReportDefinition.SCALE_SITE_COMPLIANCE, "SCS_REP014", "PRC_REP014", compliance()));
  }

  @ParameterizedTest(name = "{0} renders a PDF")
  @MethodSource("reports")
  void rendersPdf(ReportDefinition definition, String template, String procedure, ReportRequest request)
      throws IOException {
    stubRows(template, procedure);

    String text = pdfText(reports.render(definition, request.buildParameters("tester"), OutputFormatEnum.PDF));

    assertThat(text).contains("Province of British Columbia", "SCS-R" + template.substring(7), "tester");
    assertThat(text).containsPattern("1 of\\s*\\d");
  }

  @ParameterizedTest(name = "{0} renders an XLS workbook")
  @MethodSource("reports")
  void rendersXls(ReportDefinition definition, String template, String procedure, ReportRequest request)
      throws IOException {
    stubRows(template, procedure);

    byte[] xls = reports.render(definition, request.buildParameters("tester"), OutputFormatEnum.XLS);

    try (HSSFWorkbook workbook = new HSSFWorkbook(new ByteArrayInputStream(xls))) {
      assertThat(workbook.getNumberOfSheets()).isEqualTo(1);
      Sheet sheet = workbook.getSheetAt(0);
      assertThat(sheet.getSheetName()).isEqualTo(template);
      List<String> strings = new ArrayList<>();
      int numbers = 0;
      for (Row row : sheet) {
        for (Cell cell : row) {
          if (cell.getCellType() == CellType.STRING) {
            strings.add(cell.getStringCellValue());
          } else if (cell.getCellType() == CellType.NUMERIC) {
            numbers++;
          }
        }
      }
      // Header fields that overlap their neighbours (Rundate, Report Id on some templates) are left out
      // by Jasper's grid exporter, as they were from the server's XLS; the body is what must be there.
      assertThat(String.join("|", strings)).contains("Province of British Columbia");
      assertThat(numbers).as("numbers and dates detected as typed cells").isPositive();
    }
  }

  @Test
  @DisplayName("Scaler Register: each procedure gets the criteria and sorts the report server got, by name")
  void scalerRegisterArguments() {
    stubRows("SCS_REP005", "PRC_REP005_MAIN");
    ScalerRegisterReportRequest request = scalerRegister();
    request.setLicenceStatus("VAL");
    request.setAuthStatus("VALID");

    reports.render(ReportDefinition.SCALER_REGISTER, request.buildParameters("tester"), OutputFormatEnum.PDF);

    verify(repository).rows("PRC_REP005_MAIN", ordered(
        "P_ORG_UNIT_CODE", "DPG", "P_LICENSE_STATUS", "VAL", "P_APPOINTMENT_TYPES", "",
        "P_SITE_AUTH_STATUS", request.buildParameters("tester").get("P_SITE_AUTH_STATUS"),
        "P_SCALER_AUTH_FROM_DATE", "20260101", "P_SCALER_AUTH_TO_DATE", "20261231",
        "P_PRIMARY_SORT", "1", "P_SECONDARY_SORT", "2"));
    // the per-scaler subreport, once per licence (rows A and B), with the date window and status
    for (String licence : List.of("L1", "L2")) {
      verify(repository).rows("PRC_REP005_SUB", ordered(
          "P_SCALER_LICENCE_NO", licence,
          "P_SITE_AUTH_STATUS", request.buildParameters("tester").get("P_SITE_AUTH_STATUS"),
          "P_SCALER_AUTH_FROM_DATE", "20260101", "P_SCALER_AUTH_TO_DATE", "20261231"));
    }
    verify(repository).orgUnitName("DPG");
  }

  @Test
  @DisplayName("every report's main procedure gets exactly its template's arguments, by name")
  void mainProcedureArguments() {
    Map<ReportDefinition, Map<String, String>> expected = new LinkedHashMap<>();
    expected.put(ReportDefinition.SCALE_SITE_REGISTER, ordered(
        "P_ORG_UNIT_CODE", "DPG", "P_SCALE_TYPE", "W", "P_SCALE_SITE_NMBR", "019V", "P_SCALE_SITE_STATUS", "",
        "P_SCALE_SITE_FROM_DATE", "20260101", "P_SCALE_SITE_TO_DATE", "20261231", "P_AUTH_SCALER_ONLY", "Y",
        "P_PRIMARY_SORT", "3", "P_SECONDARY_SORT", ""));
    expected.put(ReportDefinition.MARK_SITE_DESIGNATION, ordered(
        "P_ORG_UNIT_CODE", "DPG", "P_MARK_SITE", "MARK", "P_MARK_EXEMPTION", "", "P_EFFECTIVE_DATE_FROM", "20260101",
        "P_EFFECTIVE_DATE_TO", "20260630", "P_EXPIRY_DATE_FROM", "", "P_EXPIRY_DATE_TO", "",
        "P_SM1", "AB123", "P_SM2", "", "P_SM3", "", "P_SM4", "", "P_SM5", "", "P_SM6", ""));
    expected.put(ReportDefinition.DESIGNATED_MARKS_EXCEPTION, ordered(
        "P_FROM_DATE", "20260101", "P_TO_DATE", "20261231", "P_ORG_UNIT_CODE", "DPG", "P_TM_ORG_UNIT_CODE", "DKA",
        "P_SS1", "415", "P_SS2", "", "P_SS3", "", "P_SS4", "", "P_SS5", "", "P_SS6", "",
        "P_TM1", "XY1", "P_TM2", "", "P_TM3", "", "P_TM4", "", "P_TM5", "", "P_TM6", ""));
    expected.put(ReportDefinition.SCALING_ADMINISTRATION,
        ordered("P_ORG_UNIT_CODE", "DPG", "P_FROM_DATE", "20260101", "P_TO_DATE", "20261231"));
    expected.put(ReportDefinition.SCALING_EXCEPTION, ordered("P_ORG_UNIT_CODE", "DPG", "P_FROM_DATE", "20260101",
        "P_TO_DATE", "20261231", "P_PRIMARY_SORT", "2", "P_SECONDARY_SORT", "3"));
    expected.put(ReportDefinition.DISTRICT_CHECK_SCALE_PERFORMANCE,
        ordered("P_ORG_UNIT_CODE", "DPG", "P_FROM_DATE", "20260101", "P_TO_DATE", "20261231"));
    expected.put(ReportDefinition.DISTRICT_SITE_INSPECTION_PERFORMANCE,
        ordered("P_ORG_UNIT_CODE", "DPG", "P_FROM_DATE", "20260101", "P_TO_DATE", "20261231"));
    expected.put(ReportDefinition.SCALE_SITE_COMPLIANCE, ordered("P_INSPECTION_ID", "400145"));

    Map<ReportDefinition, Object[]> cases = new LinkedHashMap<>();
    reports().forEach(a -> cases.put((ReportDefinition) a.get()[0], a.get()));
    for (Map.Entry<ReportDefinition, Map<String, String>> entry : expected.entrySet()) {
      Object[] c = cases.get(entry.getKey());
      setUp();
      stubRows((String) c[1], (String) c[2]);

      reports.render(entry.getKey(), ((ReportRequest) c[3]).buildParameters("tester"), OutputFormatEnum.PDF);

      verify(repository).rows((String) c[2], entry.getValue());
    }
  }

  @Test
  @DisplayName("Site Inspection Performance calls its subreport once per site, with the date window")
  void siteInspectionSubreportArguments() {
    stubRows("SCS_REP026", "PRC_REP026");

    reports.render(ReportDefinition.DISTRICT_SITE_INSPECTION_PERFORMANCE,
        dated(new DistrictPerformanceReportRequest()).buildParameters("tester"), OutputFormatEnum.PDF);

    verify(repository).rows("PRC_REP026_SUB",
        ordered("P_SITE_NO", "S1", "P_FROM_DATE", "20260101", "P_TO_DATE", "20261231"));
    verify(repository).rows("PRC_REP026_SUB",
        ordered("P_SITE_NO", "S2", "P_FROM_DATE", "20260101", "P_TO_DATE", "20261231"));
  }

  @Test
  @DisplayName("Site Compliance's subreport gets the inspection id")
  void complianceSubreportArguments() {
    stubRows("SCS_REP014", "PRC_REP014");

    reports.render(ReportDefinition.SCALE_SITE_COMPLIANCE, compliance().buildParameters("tester"),
        OutputFormatEnum.PDF);

    verify(repository, times(1)).rows("PRC_REP014_SUB", ordered("P_INSPECTION_ID", "400145"));
  }

  @Test
  @DisplayName("no rows still renders the report's headers")
  void noRows() throws IOException {
    when(repository.rows(anyString(), anyMap())).thenReturn(List.of());

    String text = pdfText(reports.render(ReportDefinition.SCALING_EXCEPTION,
        scalingException().buildParameters("tester"), OutputFormatEnum.PDF));

    assertThat(text).contains("Scaling Exception Report");
  }

  @Test
  @DisplayName("a letter is not one of these reports")
  void notAReport() {
    assertThat(EmbeddedReportRenderer.supported()).hasSize(9)
        .doesNotContain(ReportDefinition.SCALER_AUTHORIZATION_LETTER);
    assertThatThrownBy(() -> reports.render(ReportDefinition.SCALER_AUTHORIZATION_LETTER, Map.of(),
        OutputFormatEnum.PDF)).isInstanceOf(ReportGenerationException.class);
  }

  // ── fixtures ───────────────────────────────────────────────────────────────

  /**
   * Rows for a template and its subreports: a value for every declared field (by its class), with
   * two different values for the fields the subreports are keyed on.
   */
  private void stubRows(String template, String procedure) {
    JasperReport main = renderer.compiled(template);
    List<Map<String, Object>> mainRows = List.of(sample(main, 1), sample(main, 2));
    when(repository.rows(eq(procedure), anyMap())).thenReturn(mainRows);
    for (String sub : List.of("_SR1", "_SR2", "_SR3")) {
      try {
        JasperReport compiled = renderer.compiled(template + sub);
        List<Map<String, Object>> rows = List.of(sample(compiled, 1));
        when(repository.rows(eq(template.replace("SCS_REP", "PRC_REP") + "_SUB"), anyMap())).thenReturn(rows);
        when(repository.orgUnitName(any())).thenReturn(List.of(Map.of("ORG_UNIT_NAME", "Sample District")));
      } catch (ReportGenerationException absent) {
        // no such subreport
      }
    }
  }

  private static Map<String, Object> sample(JasperReport report, int n) {
    Map<String, Object> row = new HashMap<>();
    for (JRField field : report.getFields()) {
      String name = field.getName().toUpperCase();
      Class<?> type = field.getValueClass();
      Object value;
      if (name.equals("SCALER_LICENCE_NO") || name.equals("SCALE_SITE_ID_NMBR")) {
        value = "L" + n;
      } else if (name.equals("SCALE_SITE_NO")) {
        value = "S" + n;
      } else if (name.endsWith("_IND") || name.equals("ACTIVE")) {
        value = "Y";
      } else if (type == String.class) {
        value = "VALUE " + n;
      } else if (type == BigDecimal.class) {
        value = BigDecimal.valueOf(10L * n);
      } else if (type == Integer.class) {
        value = 10 * n;
      } else if (type == Long.class) {
        value = 10L * n;
      } else if (type == Double.class) {
        value = 10.0 * n;
      } else if (java.util.Date.class.isAssignableFrom(type)) {
        value = Timestamp.valueOf(LocalDate.of(2026, 3, n).atStartOfDay());
      } else {
        value = null;
      }
      row.put(field.getName(), value);
    }
    return row;
  }

  private static Map<String, String> ordered(String... keyValues) {
    Map<String, String> map = new LinkedHashMap<>();
    for (int i = 0; i < keyValues.length; i += 2) {
      map.put(keyValues[i], keyValues[i + 1]);
    }
    return map;
  }

  private static <T extends ReportRequest> T dated(T request) {
    request.setRegDist("DPG");
    request.setFromDate(LocalDate.of(2026, 1, 1));
    request.setToDate(LocalDate.of(2026, 12, 31));
    return request;
  }

  private static ScalerRegisterReportRequest scalerRegister() {
    ScalerRegisterReportRequest request = dated(new ScalerRegisterReportRequest());
    request.setPrimarySort(SortOrder.fromValue(1));
    request.setSecondarySort(SortOrder.fromValue(2));
    return request;
  }

  private static ScaleSiteRegisterReportRequest siteRegister() {
    ScaleSiteRegisterReportRequest request = dated(new ScaleSiteRegisterReportRequest());
    request.setScaleType("W");
    request.setScaleSiteNumber("019v");
    request.setAuthorizedScalersOnly(true);
    request.setPrimarySort(SortOrder.fromValue(3));
    return request;
  }

  private static MarkSiteDesignationReportRequest markSite() {
    MarkSiteDesignationReportRequest request = new MarkSiteDesignationReportRequest();
    request.setRegDist("DPG");
    request.setMarkOrSite("MARK");
    request.setEffectiveFrom(LocalDate.of(2026, 1, 1));
    request.setEffectiveTo(LocalDate.of(2026, 6, 30));
    request.setSiteMark1("ab123");
    return request;
  }

  private static DesignatedMarksExceptionReportRequest marksException() {
    DesignatedMarksExceptionReportRequest request = dated(new DesignatedMarksExceptionReportRequest());
    request.setSiteRegDist("DPG");
    request.setMarkRegDist("DKA");
    request.setSite1("415");
    request.setMark1("xy1");
    return request;
  }

  private static ScalingExceptionReportRequest scalingException() {
    ScalingExceptionReportRequest request = dated(new ScalingExceptionReportRequest());
    request.setPrimarySort(SortOrder.fromValue(2));
    request.setSecondarySort(SortOrder.fromValue(3));
    return request;
  }

  private static ScaleSiteComplianceReportRequest compliance() {
    ScaleSiteComplianceReportRequest request = new ScaleSiteComplianceReportRequest();
    request.setInspectionId(400145L);
    return request;
  }

  private static String pdfText(byte[] pdf) throws IOException {
    assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
    try (PDDocument document = PDDocument.load(pdf)) {
      PDFTextStripper stripper = new PDFTextStripper();
      stripper.setSortByPosition(true);
      return stripper.getText(document).replaceAll("[ \\t]+", " ");
    }
  }
}
