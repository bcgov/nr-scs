package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.never;

import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.CheckScaleAdvisoryLetterReportRequest;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationLetterReportRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteAuthorizationDetail;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteAuthorizationLetterReportRequest;
import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationDetail;
import ca.bc.gov.nrs.scs.backend.model.ScalerAuthorizationLetterReportRequest;
import ca.bc.gov.nrs.scs.backend.domain.marksitedesignation.HaulingMarkAuthorizationDetail;
import ca.bc.gov.nrs.scs.backend.model.report.ReportDefinition;
import ca.bc.gov.nrs.scs.backend.model.report.ReportRequest;
import ca.bc.gov.nrs.scs.backend.repository.MarkSiteDesignationRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteAuthorizationRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerAuthorizationRepository;
import ca.bc.gov.nrs.scs.backend.security.JWTService;
import ca.bc.gov.nrs.scs.backend.service.report.EmbeddedLetterRenderer;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

/** Which letters {@code LetterService} renders in-process, per {@code reports.embedded}. */
@DisplayName("LetterService embedded rendering")
class LetterServiceEmbeddedTest {

  private static final String FOUR_LETTERS = "SCALER_AUTHORIZATION_LETTER, SCALE_SITE_AUTHORIZATION_LETTER,"
      + "MARK_SITE_DESIGNATION_LETTER,CHECK_SCALE_ADVISORY_LETTER";
  private static final byte[] EMBEDDED_PDF = "%PDF-embedded".getBytes(StandardCharsets.UTF_8);
  private static final byte[] SERVER_PDF = "%PDF-server".getBytes(StandardCharsets.UTF_8);

  private JasperServerClient client;
  private ReportEmailService emailService;
  private ScalerAuthorizationRepository scalerAuthorizations;
  private ScaleSiteAuthorizationRepository siteAuthorizations;
  private MarkSiteDesignationRepository markSites;
  private EmbeddedLetterRenderer embedded;

  @BeforeEach
  void setUp() {
    client = mock(JasperServerClient.class);
    emailService = mock(ReportEmailService.class);
    scalerAuthorizations = mock(ScalerAuthorizationRepository.class);
    siteAuthorizations = mock(ScaleSiteAuthorizationRepository.class);
    markSites = mock(MarkSiteDesignationRepository.class);
    embedded = mock(EmbeddedLetterRenderer.class);
    when(embedded.render(any(), anyMap(), any())).thenReturn(EMBEDDED_PDF);
    when(client.fetchReport(anyString(), anyString(), any(ReportRequest.class), any()))
        .thenReturn(new JasperServerClient.ReportPayload(SERVER_PDF, MediaType.APPLICATION_PDF));

    ScalerAuthorizationDetail scaler = new ScalerAuthorizationDetail();
    scaler.setLetterExists(false);
    when(scalerAuthorizations.getScalerAuthorization(7L)).thenReturn(scaler);
    ScaleSiteAuthorizationDetail site = new ScaleSiteAuthorizationDetail();
    site.setLetterExists(false);
    when(siteAuthorizations.getScaleSiteAuthorization(8L)).thenReturn(site);
    HaulingMarkAuthorizationDetail markSite = mock(HaulingMarkAuthorizationDetail.class);
    when(markSites.getMarkSiteAuthorizationDetail(9L)).thenReturn(markSite);
    when(markSites.getMarkSiteDesignationLetterExists(9L)).thenReturn(false);
  }

  private LetterService service(String embeddedReports) {
    JWTService jwt = mock(JWTService.class);
    when(jwt.getAuthenticatedUsername()).thenReturn("tester");
    return new LetterService(client, emailService, jwt, scalerAuthorizations, siteAuthorizations,
        markSites, embedded, embeddedReports);
  }

  @Test
  @DisplayName("the four letters render in-process with the server's parameters; the PDF is stored and emailed")
  void fourLettersRenderEmbedded() throws Exception {
    LetterService service = service(FOUR_LETTERS);

    ResponseEntity<Resource> scaler = service.createScalerAuthorizationLetter(7L, scalerRequest());
    service.createScaleSiteAuthorizationLetter(8L, siteRequest());
    service.createMarkSiteDesignationLetter(9L, msdRequest());
    service.createCheckScaleAdvisoryLetter(10L, checkScaleRequest());

    ArgumentCaptor<Map<String, String>> parameters = ArgumentCaptor.captor();
    verify(embedded).render(eq(ReportDefinition.SCALER_AUTHORIZATION_LETTER), parameters.capture(), any());
    assertThat(parameters.getValue()).containsExactly(
        Map.entry("P_ORG_UNIT_CODE", ""), Map.entry("P_CC_Field", "Records"),
        Map.entry("P_SHOW_SIGNATURE_BLOCK", "Y"), Map.entry("P_LETTER_ID", "7"),
        Map.entry("P_SCALE_SIGNATORY_BLOCK_ID", "1163"));
    verify(embedded).render(eq(ReportDefinition.SCALE_SITE_AUTHORIZATION_LETTER), anyMap(), any());
    verify(embedded).render(eq(ReportDefinition.MARK_SITE_DESIGNATION_LETTER), anyMap(), any());
    verify(embedded).render(eq(ReportDefinition.CHECK_SCALE_ADVISORY_LETTER), anyMap(), any());
    verifyNoInteractions(client);

    assertThat(scaler.getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_PDF);
    assertThat(scaler.getBody().getContentAsByteArray()).isEqualTo(EMBEDDED_PDF);
    verify(scalerAuthorizations).upsertScalerAuthorizationLetter(7L, EMBEDDED_PDF);
    verify(siteAuthorizations).upsertScaleSiteAuthorizationLetter(8L, EMBEDDED_PDF);
    verify(markSites).upsertMarkSiteDesignationLetter(9L, EMBEDDED_PDF);
    verify(emailService, times(4))
        .handleEmail(anyString(), any(), eq(EMBEDDED_PDF), eq(MediaType.APPLICATION_PDF));
  }

  @Test
  @DisplayName("a letter left out of the setting goes back to the report server")
  void letterLeftOutGoesToServer() {
    LetterService service = service("SCALE_SITE_AUTHORIZATION_LETTER");

    service.createScalerAuthorizationLetter(7L, scalerRequest());

    verify(client).fetchReport(anyString(),
        eq(ReportDefinition.SCALER_AUTHORIZATION_LETTER.getReportName()), any(ReportRequest.class), eq("tester"));
    verify(scalerAuthorizations).upsertScalerAuthorizationLetter(7L, SERVER_PDF);
    verifyNoInteractions(embedded);
  }

  @Test
  @DisplayName("a blank setting sends every letter to the report server")
  void blankSettingUsesServer() {
    LetterService service = service("  ");

    service.createCheckScaleAdvisoryLetter(10L, checkScaleRequest());

    verify(client).fetchReport(anyString(),
        eq(ReportDefinition.CHECK_SCALE_ADVISORY_LETTER.getReportName()), any(ReportRequest.class), any());
    verifyNoInteractions(embedded);
  }

  @Test
  @DisplayName("an XLS request is rendered in-process too, as application/vnd.ms-excel")
  void xlsRendersEmbedded() {
    ScaleSiteAuthorizationLetterReportRequest request = siteRequest();
    request.setOutputFormat(ScaleSiteAuthorizationLetterReportRequest.OutputFormatEnum.XLS);

    ResponseEntity<Resource> response = service(FOUR_LETTERS).createScaleSiteAuthorizationLetter(8L, request);

    verify(embedded).render(eq(ReportDefinition.SCALE_SITE_AUTHORIZATION_LETTER), anyMap(),
        eq(ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum.XLS));
    assertThat(response.getHeaders().getContentType())
        .isEqualTo(MediaType.parseMediaType("application/vnd.ms-excel"));
    verifyNoInteractions(client);
  }

  @Test
  @DisplayName("a render failure propagates as ReportGenerationException and nothing is stored")
  void renderFailure() {
    when(embedded.render(any(), anyMap(), any())).thenThrow(new ReportGenerationException("boom", null));
    LetterService service = service(FOUR_LETTERS);

    ScalerAuthorizationLetterReportRequest request = scalerRequest();

    assertThatThrownBy(() -> service.createScalerAuthorizationLetter(7L, request))
        .isInstanceOf(ReportGenerationException.class);
    verify(scalerAuthorizations, never()).upsertScalerAuthorizationLetter(any(), any());
    verifyNoInteractions(emailService);
  }

  @Test
  @DisplayName("the setting is checked at startup: an unknown name stops it")
  void settingValidated() {
    assertThat(LetterService.parseEmbedded(null)).isEmpty();
    assertThat(LetterService.parseEmbedded(FOUR_LETTERS)).isEqualTo(EmbeddedLetterRenderer.supported());
    assertThat(LetterService.parseEmbedded("SCALER_REGISTER")).containsExactly(ReportDefinition.SCALER_REGISTER);
    assertThat(LetterService.parseEmbedded(" mark_site_designation_letter ,"))
        .containsExactly(ReportDefinition.MARK_SITE_DESIGNATION_LETTER);
    assertThatThrownBy(() -> LetterService.parseEmbedded("SCALER_LETTER"))
        .isInstanceOf(IllegalStateException.class).hasMessageContaining("SCALER_LETTER");
  }

  // ── requests ───────────────────────────────────────────────────────────────

  private static ScalerAuthorizationLetterReportRequest scalerRequest() {
    ScalerAuthorizationLetterReportRequest req = new ScalerAuthorizationLetterReportRequest();
    req.setCcField("Records");
    req.setShowSignatureBlockInd("Y");
    req.setScaleSignatoryBlockId(1163L);
    req.setPreview(true);
    return req;
  }

  private static ScaleSiteAuthorizationLetterReportRequest siteRequest() {
    ScaleSiteAuthorizationLetterReportRequest req = new ScaleSiteAuthorizationLetterReportRequest();
    req.setShowSignatureBlockInd("Y");
    req.setScaleSignatoryBlockId(1163L);
    req.setPreview(true);
    return req;
  }

  private static MarkSiteDesignationLetterReportRequest msdRequest() {
    MarkSiteDesignationLetterReportRequest req = new MarkSiteDesignationLetterReportRequest();
    req.setScaleSignatoryBlockId(1163L);
    req.setPreview(true);
    return req;
  }

  private static CheckScaleAdvisoryLetterReportRequest checkScaleRequest() {
    CheckScaleAdvisoryLetterReportRequest req = new CheckScaleAdvisoryLetterReportRequest();
    req.setScaleSignatoryBlockId(1163L);
    req.setPreview(true);
    return req;
  }
}
