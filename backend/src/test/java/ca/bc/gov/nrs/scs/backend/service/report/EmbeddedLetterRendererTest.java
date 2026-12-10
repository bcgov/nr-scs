package ca.bc.gov.nrs.scs.backend.service.report;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.report.ReportDefinition;
import ca.bc.gov.nrs.scs.backend.repository.ReportDataRepository;
import java.io.IOException;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Each letter rendered by the real templates from representative package rows (made up, not real
 * records), with the text read back out of the PDF.
 */
@DisplayName("EmbeddedLetterRenderer")
class EmbeddedLetterRendererTest {

  private static ReportRenderer renderer;

  private ReportDataRepository repository;
  private EmbeddedLetterRenderer letters;

  @BeforeAll
  static void compileOnce() {
    renderer = new ReportRenderer();
  }

  @BeforeEach
  void setUp() {
    repository = mock(ReportDataRepository.class);
    letters = new EmbeddedLetterRenderer(renderer, repository);
    when(repository.rows(eq("PRC_LETTER_ISSUED_BY_DETAILS"), anyString())).thenReturn(List.of(signatory()));
  }

  @Test
  @DisplayName("scaler authorization letter (REP003)")
  void scalerAuthorizationLetter() throws IOException {
    Map<String, Object> main = row(
        "SCALER_AUTHORIZATION_ID", 900001, "SCALER_LICENCE_NO", "T123",
        "AUTHORIZATION_EFFECTIVE_DATE", date(2026, 3, 2), "AUTHORIZATION_EXPIRY_DATE", date(2031, 3, 1),
        "SCALER_NAME", "Pat Example", "ADDRESS_1", "100 Sample Road", "ADDRESS_2", null,
        "ADDRESS_3", null, "CITY", "SOMETOWN", "PROVINCE", "BC", "COUNTRY", "CANADA",
        "POSTAL_CODE", "V0V 0V0", "SCALER_AUTHORIZATION_CLAUSE", "To weigh and stratify");
    when(repository.rows("PRC_REP003", "900001")).thenReturn(List.of(main));
    when(repository.rows("PRC_REP003_SUB3", "900001")).thenReturn(List.of(
        row("SCALER_AUTHORIZATION_ID", 900001, "SCALER_AUTHORIZATION_CLAUSE", "To measure Special Forest Products",
            "SPECIAL_FORESTS_PRODUCTS", "Woodchips"),
        row("SCALER_AUTHORIZATION_ID", 900001, "SCALER_AUTHORIZATION_CLAUSE", "To weigh and stratify",
            "SPECIAL_FORESTS_PRODUCTS", null)));
    when(repository.rows("PRC_REP003_SUB", "900001")).thenReturn(List.of(
        row("SCALER_AUTHORIZATION_ID", 900001, "SCALE_SITE_ID_NMBR", null, "SITE_NAME", null,
            "DISTRICT_WIDE_IND", "Y", "ORG_UNIT_NAME", "Sample Natural Resource District",
            "DESCRIPTION", "Weight Scale")));
    when(repository.rows("PRC_REP003_SUB2", "900001")).thenReturn(List.of(
        condition("ORDERLY SCALING", "The scale is to be made in an orderly manner.", 1),
        condition("FAILURE TO COMPLY", "This authorization may be suspended.", 2)));

    String text = text(letters.render(ReportDefinition.SCALER_AUTHORIZATION_LETTER,
        parameters("900001", "Y", "Records Office")));

    assertThat(text).contains(
        "Province of British Columbia", "SCALER AUTHORIZATION", "Page 1 of 1", "900001", "T123",
        "March 02, 2026", "Pat Example, of", "100 Sample Road", "SOMETOWN, BC V0V 0V0",
        "To measure Special Forest Products - Woodchips", "To weigh and stratify",
        "at all Weight Scale sites within Sample Natural Resource District",
        "for a period commencing March 02, 2026 and ending March 01, 2031",
        "1.", "ORDERLY SCALING", "2.", "FAILURE TO COMPLY",
        "This is to signify that I have read and understand the conditions",
        "Scaler's Signature", "On This ", " Day of ", "Alex Signer", "Scaling Officer", "Records Office")
        .doesNotContainPattern("On This 0\\d");
  }

  @Test
  @DisplayName("scaler authorization letter leaves out the signature lines when asked")
  void scalerAuthorizationLetterWithoutSignatureBlock() throws IOException {
    when(repository.rows("PRC_REP003", "900001")).thenReturn(List.of(row(
        "SCALER_AUTHORIZATION_ID", 900001, "SCALER_LICENCE_NO", "T123", "SCALER_NAME", "Pat Example",
        "AUTHORIZATION_EFFECTIVE_DATE", date(2026, 3, 2), "AUTHORIZATION_EXPIRY_DATE", date(2031, 3, 1))));

    String text = text(letters.render(ReportDefinition.SCALER_AUTHORIZATION_LETTER,
        parameters("900001", "N", "")));

    assertThat(text).contains("SCALER AUTHORIZATION", "Alex Signer").doesNotContain("Scaler's Signature");
  }

  @Test
  @DisplayName("scale site authorization letter (REP006)")
  void scaleSiteAuthorizationLetter() throws IOException {
    when(repository.rows("PRC_REP006", "800002")).thenReturn(List.of(row(
        "SCALE_SITE_ID_NMBR", "415", "SCALE_SITE_AUTHORIZATION_ID", 800002, "OWNER_CLIENT_NUMBER", "00001234",
        "OWNER_CLIENT_LOCN_CODE", "00", "SITE_NAME", "Sample Mill", "SITE_LOCATION", "MILL ROAD NORTH",
        "AUTHORIZATION_EFFECTIVE_DATE", date(2026, 4, 1), "AUTHORIZATION_EXPIRY_DATE", date(2031, 3, 31),
        "LATITUDE_DEGREES", 53, "LATITUDE_MINUTES", 55, "LATITUDE_SECONDS", 1,
        "LONGITUDE_DEGREES", 122, "LONGITUDE_MINUTES", 45, "LONGITUDE_SECONDS", 2,
        "ADDRESS_1", "PO BOX 1", "CITY", "SOMETOWN", "PROVINCE", "BC", "POSTAL_CODE", "V0V0V0",
        "SCALE_TYPE", "Weight Scale")));
    when(repository.rows("PRC_REP006_SUB", "800002")).thenReturn(List.of(
        siteCondition("COMPUTER SOFTWARE", "Applications must be approved.", 1)));

    String text = text(letters.render(ReportDefinition.SCALE_SITE_AUTHORIZATION_LETTER,
        parameters("800002", "Y", "")));

    assertThat(text).contains(
        "SCALE SITE AUTHORIZATION", "800002", "April 01, 2026", "00001234-00", "415",
        "In accordance with the requirements of the Forest Act", "Sample Mill, of", "PO BOX 1",
        "Weight Scale", "MILL ROAD NORTH", "March 31, 2031", "The following conditions apply:",
        "COMPUTER SOFTWARE", "Applications must be approved.", "Operator's Signature", "Alex Signer");
  }

  @Test
  @DisplayName("mark site designation letter (REP011)")
  void markSiteDesignationLetter() throws IOException {
    Map<String, Object> site = row(
        "HAULING_MARK_AUTHORIZATION_ID", 7003, "TIMBER_MARK", "XY123", "ORG_UNIT_NO", 18,
        "EFFECTIVE_DATE", date(2026, 5, 1), "EXPIRY_DATE", date(2031, 4, 30), "DISTRICT_WIDE_IND", "N",
        "SCALE_SITE_ID_NMBR", "424", "SITE_NAME", "Sample Lumber", "SITE_LOCATION", "RIVER ROAD",
        "CLIENT_NAME", "SAMPLE HOLDINGS", "ADDRESS_1", "1 Main St", "CITY", "SOMETOWN", "PROVINCE", "BC",
        "POSTAL_CODE", "V0V 0V0", "ORG_UNIT_NAME", "Sample Natural Resource District");
    when(repository.rows("PRC_REP011", "7003")).thenReturn(List.of(site));
    when(repository.rows("PRC_REP011_SUB", "7003")).thenReturn(List.of(row(
        "HAULING_MARK_AUTHORIZATION_ID", 7003, "SCALE_AUTH_CONDITION_TITLE", "DIRECT TRANSPORTATION",
        "SCALE_AUTH_CONDITION_DESC", "Timber must be transported directly.", "ROWNUM", 1)));

    Map<String, String> parameters = parameters("7003", null, "");
    String text = text(letters.render(ReportDefinition.MARK_SITE_DESIGNATION_LETTER, parameters));

    assertThat(text).contains(
        "TIMBER MARK / SCALE SITE DESIGNATION", "XY123", "SAMPLE HOLDINGS, of", "1 Main St",
        "424 (Sample Lumber) - RIVER ROAD", "May 01, 2026", "April 30, 2031",
        "DIRECT TRANSPORTATION", "Timber must be transported directly.",
        "Issued At:", "100 Office Road", "Alex Signer");
    // The issued-at and issued-by subreports share one call; the sites subreport reuses PRC_REP011.
    verify(repository, times(1)).rows("PRC_LETTER_ISSUED_BY_DETAILS", "1163");
  }

  @Test
  @DisplayName("check scale advisory letter (REP004), numbers in String fields included")
  void checkScaleAdvisoryLetter() throws IOException {
    when(repository.rows("PRC_REP004", "600004")).thenReturn(List.of(row(
        "CHECK_SCALE_ID", 600004, "WITHIN_MINISTRY_STANDARDS_TEXT", "Followed good scaling practices.",
        "CHK_SCALER_COMMENT_TXT", "Well done", "SCALE_SITE_ID_NMBR", "614", "SITE_NAME", "Sample Yard",
        "CHK_SCALE_DATE", date(2026, 6, 15), "SCALER_NAME", "Sam Scaler", "ORIGINAL_SCALER_LICENCE_NO", "211E",
        "ADDRESS_1", "2 Side St", "CITY", "SOMETOWN", "PROVINCE", "BC", "POSTAL_CODE", "V0V 0V0",
        "CHECK_SCALER_NAME", "Chris Checker", "TIMBER_MARK", "R05949",
        // NUMBER in the package, String in the template: the report server read it with getString
        "ORIGINAL_SCALE_RETURN_NO", new BigDecimal("17"))));

    String text = text(letters.render(ReportDefinition.CHECK_SCALE_ADVISORY_LETTER,
        parameters("600004", null, "District Scaling Supervisor")));

    assertThat(text).contains(
        "CHECK SCALE ADVISORY LETTER", "211E", "600004", "Dear Sam Scaler",
        "your return number 17", "Timber Mark # R05949", "Chris Checker", "June 15, 2026",
        "Sample Yard", "614", "Followed good scaling practices.", "Well done", "Yours truly,",
        "Alex Signer", "District Scaling Supervisor");
  }

  @Test
  @DisplayName("check scale advisory letter without a signatory renders without the signature block")
  void checkScaleAdvisoryLetterWithoutSignatory() throws IOException {
    when(repository.rows("PRC_REP004", "600004")).thenReturn(List.of(row(
        "CHECK_SCALE_ID", 600004, "SCALER_NAME", "Sam Scaler", "CHK_SCALE_DATE", date(2026, 6, 15))));
    when(repository.rows("PRC_LETTER_ISSUED_BY_DETAILS", "")).thenReturn(List.of());
    Map<String, String> parameters = parameters("600004", null, "");
    parameters.put("P_SCALE_SIGNATORY_BLOCK_ID", "");

    String text = text(letters.render(ReportDefinition.CHECK_SCALE_ADVISORY_LETTER, parameters));

    assertThat(text).contains("Dear Sam Scaler").doesNotContain("Alex Signer");
  }

  @Test
  @DisplayName("a letter whose procedure returns no rows fails as a ReportGenerationException")
  void noRows() {
    when(repository.rows("PRC_REP003", "1")).thenReturn(List.of());

    Map<String, String> parameters = parameters("1", "Y", "");
    assertThatThrownBy(() -> letters.render(ReportDefinition.SCALER_AUTHORIZATION_LETTER, parameters))
        .isInstanceOf(ReportGenerationException.class)
        .hasMessageContaining("no rows");
  }

  @Test
  @DisplayName("a report without an embedded template is refused")
  void notALetter() {
    assertThat(EmbeddedLetterRenderer.supported()).containsExactlyInAnyOrder(
        ReportDefinition.SCALER_AUTHORIZATION_LETTER, ReportDefinition.SCALE_SITE_AUTHORIZATION_LETTER,
        ReportDefinition.MARK_SITE_DESIGNATION_LETTER, ReportDefinition.CHECK_SCALE_ADVISORY_LETTER);
    Map<String, String> parameters = parameters("1", "Y", "");
    assertThatThrownBy(() -> letters.render(ReportDefinition.SCALER_REGISTER, parameters))
        .isInstanceOf(ReportGenerationException.class);
  }

  // ── fixtures ───────────────────────────────────────────────────────────────

  /** The parameters LetterService sends the report server. */
  private static Map<String, String> parameters(String letterId, String showSignature, String cc) {
    Map<String, String> p = new LinkedHashMap<>();
    p.put("P_ORG_UNIT_CODE", "");
    p.put("P_CC_Field", cc);
    if (showSignature != null) {
      p.put("P_SHOW_SIGNATURE_BLOCK", showSignature);
    }
    p.put("P_LETTER_ID", letterId);
    p.put("P_SCALE_SIGNATORY_BLOCK_ID", "1163");
    return p;
  }

  private static Map<String, Object> signatory() {
    return row("SCALE_SIGNATORY_BLOCK_ID", 1163, "FIRST_NAME", "Alex", "MIDDLE_NAME", null,
        "LAST_NAME", "Signer", "SIGNATURE_TITLE", "Scaling Officer", "ORG_UNIT_CODE", "DSN",
        "ORG_UNIT_NAME", "Sample Natural Resource District", "STREET", "100 Office Road",
        "CITY", "Sometown", "PROVINCE", "BC", "PCODE", "V0V 0V0");
  }

  private static Map<String, Object> condition(String title, String description, int number) {
    return row("SCALER_AUTHORIZATION_ID", 900001, "SCALE_AUTH_CONDITION_TITLE", title,
        "SCALE_AUTH_CONDITION_DESC", description, "ROWNUM", number);
  }

  private static Map<String, Object> siteCondition(String title, String description, int number) {
    return row("SCALE_SITE_AUTHORIZATION_ID", 800002, "SCALE_AUTH_CONDITION_TITLE", title,
        "SCALE_AUTH_CONDITION_DESC", description, "ROWNUM", number);
  }

  /** A package row as the repository returns it: NUMBER as BigDecimal, DATE as Timestamp. */
  private static Map<String, Object> row(Object... keyValues) {
    Map<String, Object> row = new HashMap<>();
    for (int i = 0; i < keyValues.length; i += 2) {
      Object value = keyValues[i + 1];
      row.put((String) keyValues[i], value instanceof Integer n ? BigDecimal.valueOf(n) : value);
    }
    return row;
  }

  private static Timestamp date(int year, int month, int day) {
    return Timestamp.valueOf(LocalDate.of(year, month, day).atStartOfDay());
  }

  private static String text(byte[] pdf) throws IOException {
    assertThat(new String(pdf, 0, 5)).isEqualTo("%PDF-");
    try (PDDocument document = PDDocument.load(pdf)) {
      PDFTextStripper stripper = new PDFTextStripper();
      stripper.setSortByPosition(true);
      return stripper.getText(document).replaceAll("[ \\t]+", " ");
    }
  }
}
