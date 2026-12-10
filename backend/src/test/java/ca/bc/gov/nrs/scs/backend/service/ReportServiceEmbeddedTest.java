package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.exception.ReportGenerationException;
import ca.bc.gov.nrs.scs.backend.model.SortOrder;
import ca.bc.gov.nrs.scs.backend.model.report.OutputFormatEnum;
import ca.bc.gov.nrs.scs.backend.model.report.ReportDefinition;
import ca.bc.gov.nrs.scs.backend.model.report.ReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.ScalerRegisterReportRequest;
import ca.bc.gov.nrs.scs.backend.model.report.ScalingAdministrationReportRequest;
import ca.bc.gov.nrs.scs.backend.security.JWTService;
import ca.bc.gov.nrs.scs.backend.service.report.EmbeddedReportRenderer;
import ca.bc.gov.nrs.scs.backend.service.report.EmbeddedReports;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;

/** Which reports {@code ReportService} renders in-process, per {@code reports.embedded} and format. */
@DisplayName("ReportService embedded rendering")
class ReportServiceEmbeddedTest {

  private static final byte[] EMBEDDED = "embedded".getBytes(StandardCharsets.UTF_8);
  private static final byte[] SERVER = "server".getBytes(StandardCharsets.UTF_8);

  private JasperServerClient client;
  private ReportEmailService emailService;
  private JWTService jwtService;
  private EmbeddedReportRenderer embedded;

  @BeforeEach
  void setUp() {
    client = mock(JasperServerClient.class);
    emailService = mock(ReportEmailService.class);
    jwtService = spy(new JWTService());
    doReturn("tester").when(jwtService).resolveUsername(any());
    embedded = mock(EmbeddedReportRenderer.class);
    when(embedded.render(any(), anyMap(), any())).thenReturn(EMBEDDED);
    when(client.fetchReport(anyString(), anyString(), any(ReportRequest.class), any()))
        .thenReturn(new JasperServerClient.ReportPayload(SERVER, MediaType.APPLICATION_PDF));
    when(emailService.buildFilename(anyString(), any())).thenAnswer(
        i -> EmbeddedReports.XLS.equals(i.getArgument(1)) ? "report.xls" : "report.pdf");
  }

  private ReportService service(String setting) {
    return new ReportService(client, emailService, jwtService, Runnable::run,
        mock(ReportReferenceValidator.class), embedded, setting);
  }

  @Test
  @DisplayName("an embedded report renders in-process with the server's parameters, as PDF")
  void embeddedPdf() {
    ScalerRegisterReportRequest request = scalerRegister(OutputFormatEnum.PDF);

    ReportService.Rendered outcome = (ReportService.Rendered)
        service("SCALER_REGISTER").fetchScalerRegisterReport(request, null);

    ArgumentCaptor<Map<String, String>> parameters = ArgumentCaptor.captor();
    verify(embedded).render(eq(ReportDefinition.SCALER_REGISTER), parameters.capture(), eq(OutputFormatEnum.PDF));
    assertThat(parameters.getValue()).isEqualTo(request.buildParameters("tester"));
    assertThat(outcome.document().content()).isEqualTo(EMBEDDED);
    assertThat(outcome.document().mediaType()).isEqualTo(MediaType.APPLICATION_PDF);
    assertThat(outcome.filename()).isEqualTo("report.pdf");
    verify(emailService).handleEmail(anyString(), eq(request), eq(EMBEDDED), eq(MediaType.APPLICATION_PDF));
    verifyNoInteractions(client);
  }

  @Test
  @DisplayName("XLS is rendered in-process too, as application/vnd.ms-excel like the server's")
  void embeddedXls() {
    ReportService.Rendered outcome = (ReportService.Rendered)
        service("SCALER_REGISTER").fetchScalerRegisterReport(scalerRegister(OutputFormatEnum.XLS), null);

    verify(embedded).render(eq(ReportDefinition.SCALER_REGISTER), anyMap(), eq(OutputFormatEnum.XLS));
    assertThat(outcome.document().mediaType()).isEqualTo(MediaType.parseMediaType("application/vnd.ms-excel"));
    assertThat(outcome.filename()).isEqualTo("report.xls");
    verifyNoInteractions(client);
  }

  @Test
  @DisplayName("a report left out of the setting goes to the report server")
  void leftOutGoesToServer() {
    service("SCALER_REGISTER").fetchScalingAdministrationReport(administration(), null);

    verify(client).fetchReport(anyString(), eq(ReportDefinition.SCALING_ADMINISTRATION.getReportName()),
        any(ReportRequest.class), eq("tester"));
    verifyNoInteractions(embedded);
  }

  @Test
  @DisplayName("letters in the setting do not route reports, and a blank setting embeds nothing")
  void lettersAndBlank() {
    service("SCALER_AUTHORIZATION_LETTER").fetchScalingAdministrationReport(administration(), null);
    service("").fetchScalerRegisterReport(scalerRegister(OutputFormatEnum.PDF), null);

    verifyNoInteractions(embedded);
  }

  @Test
  @DisplayName("the five-argument constructor (server only) embeds nothing")
  void serverOnlyConstructor() {
    new ReportService(client, emailService, jwtService, Runnable::run, mock(ReportReferenceValidator.class))
        .fetchScalingAdministrationReport(administration(), null);

    verify(client).fetchReport(anyString(), anyString(), any(ReportRequest.class), any());
  }

  @Test
  @DisplayName("a preview render failure is a ReportGenerationException (the 502)")
  void renderFailure() {
    when(embedded.render(any(), anyMap(), any())).thenThrow(new ReportGenerationException("boom", null));

    ReportService service = service("SCALING_ADMINISTRATION");
    ScalingAdministrationReportRequest request = administration();

    assertThatThrownBy(() -> service.fetchScalingAdministrationReport(request, null))
        .isInstanceOf(ReportGenerationException.class);
  }

  @Test
  @DisplayName("the default setting names all thirteen definitions, every one with a template")
  void defaultCoversAll() {
    String fallback = "SCALER_AUTHORIZATION_LETTER,SCALE_SITE_AUTHORIZATION_LETTER,MARK_SITE_DESIGNATION_LETTER,"
        + "CHECK_SCALE_ADVISORY_LETTER,SCALER_REGISTER,SCALE_SITE_REGISTER,MARK_SITE_DESIGNATION,"
        + "DESIGNATED_MARKS_EXCEPTION,SCALING_ADMINISTRATION,SCALING_EXCEPTION,DISTRICT_CHECK_SCALE_PERFORMANCE,"
        + "DISTRICT_SITE_INSPECTION_PERFORMANCE,SCALE_SITE_COMPLIANCE";
    assertThat(EmbeddedReports.parse(fallback)).containsExactlyInAnyOrder(ReportDefinition.values());
    assertThat(EmbeddedReports.supported()).containsExactlyInAnyOrder(ReportDefinition.values());
  }

  private static ScalerRegisterReportRequest scalerRegister(OutputFormatEnum format) {
    ScalerRegisterReportRequest request = new ScalerRegisterReportRequest();
    request.setRegDist("DPG");
    request.setPrimarySort(SortOrder.fromValue(1));
    request.setOutputFormat(format);
    request.setPreview(true);
    return request;
  }

  private static ScalingAdministrationReportRequest administration() {
    ScalingAdministrationReportRequest request = new ScalingAdministrationReportRequest();
    request.setRegDist("DPG");
    request.setFromDate(LocalDate.of(2026, 1, 1));
    request.setToDate(LocalDate.of(2026, 12, 31));
    request.setPreview(true);
    return request;
  }
}
