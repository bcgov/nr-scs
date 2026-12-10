package ca.bc.gov.nrs.scs.backend.service.report;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum;
import java.io.IOException;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import net.sf.jasperreports.engine.JasperReport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

@DisplayName("ReportRenderer")
class ReportRendererTest {

  private final ReportRenderer renderer = new ReportRenderer();

  @Test
  @DisplayName("every template in resources/reports compiles")
  void everyTemplateCompiles() throws IOException {
    Resource[] templates = new PathMatchingResourcePatternResolver()
        .getResources("classpath:reports/*.jrxml");
    List<String> names = Arrays.stream(templates)
        .map(Resource::getFilename)
        .map(name -> name.replaceFirst("\\.jrxml$", ""))
        .toList();

    assertThat(names).hasSize(31).contains("SCS_REP003", "SCS_REP004", "SCS_REP006", "SCS_REP011",
        "SCS_REP002", "SCS_REP005", "SCS_REP007", "SCS_REP010", "SCS_REP014", "SCS_REP015", "SCS_REP016",
        "SCS_REP025", "SCS_REP026");
    assertThat(renderer.compileTemplates()).containsExactlyInAnyOrderElementsOf(names);
    for (String name : names) {
      assertThat(renderer.compiled(name).getName()).isEqualTo(name);
    }
  }

  @Test
  @DisplayName("a template that is not there fails as a ReportGenerationException")
  void missingTemplate() {
    assertThatThrownBy(() -> renderer.compiled("NO_SUCH_REPORT"))
        .isInstanceOf(ReportGenerationException.class)
        .hasMessageContaining("NO_SUCH_REPORT");
  }

  @Test
  @DisplayName("row values are converted to the class their template field declares")
  void fitsRowsToFieldTypes() {
    JasperReport report = renderer.compiled("SCS_REP004");
    Timestamp checked = Timestamp.valueOf("2026-06-15 00:00:00");

    Map<String, Object> row = new HashMap<>(ReportRenderer.fit(report, List.of(Map.of(
        "ORIGINAL_SCALE_RETURN_NO", new BigDecimal("17"),  // String field
        "CHECK_SCALE_ID", 600004L,                        // BigDecimal field
        "CHK_SCALE_DATE", new java.util.Date(checked.getTime()),
        "NOT_A_FIELD", 5))).get(0));

    assertThat(row)
        .containsEntry("ORIGINAL_SCALE_RETURN_NO", "17")
        .containsEntry("CHECK_SCALE_ID", new BigDecimal("600004"))
        .containsEntry("CHK_SCALE_DATE", checked)
        .containsEntry("NOT_A_FIELD", 5);
  }

  @Test
  @DisplayName("XLS: a short report is one typed sheet; one past the page limit is refused with a 400")
  void xlsLimits() throws Exception {
    List<Map<String, ?>> few = rows(3);
    byte[] xls = renderer.render("SCS_REP016", Map.of("P_USERID", "tester"), few, OutputFormatEnum.XLS);
    try (org.apache.poi.hssf.usermodel.HSSFWorkbook workbook =
        new org.apache.poi.hssf.usermodel.HSSFWorkbook(new java.io.ByteArrayInputStream(xls))) {
      assertThat(workbook.getNumberOfSheets()).isEqualTo(1);
      assertThat(workbook.getSheetName(0)).isEqualTo("SCS_REP016");
    }

    // about 28 lines a page: 12,000 rows is over 400 pages, and over the virtualizing threshold
    List<Map<String, ?>> many = rows(12_000);
    assertThatThrownBy(() -> renderer.render("SCS_REP016", Map.of("P_USERID", "tester"), many,
        OutputFormatEnum.XLS))
        .isInstanceOf(ca.bc.gov.nrs.scs.backend.exception.BadRequestException.class)
        .hasMessageContaining("too large to produce as an XLS file").hasMessageContaining("Choose PDF");
  }

  private static List<Map<String, ?>> rows(int count) {
    List<Map<String, ?>> rows = new java.util.ArrayList<>();
    for (int i = 0; i < count; i++) {
      rows.add(Map.of("SCALE_DATE", Timestamp.valueOf("2026-01-15 00:00:00"), "FULL_NAME", "Pat Example " + i,
          "EXCP_MSG", "The scale site authorization had expired as of the date of scale."));
    }
    return rows;
  }

  @Test
  @DisplayName("a column fills its field whatever the case, as JDBC column lookup did")
  void matchesFieldNamesIgnoringCase() {
    JasperReport report = renderer.compiled("SCS_REP005_SR3"); // its field name is lower case

    Map<String, Object> row =
        new HashMap<>(ReportRenderer.fit(report, List.of(Map.of("ORG_UNIT_NAME", "Sample District"))).get(0));

    assertThat(row)
        .containsEntry("org_unit_name", "Sample District")
        .doesNotContainKey("ORG_UNIT_NAME");
  }
}
