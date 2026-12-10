package ca.bc.gov.nrs.scs.backend.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultHandlers.print;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ca.bc.gov.nrs.scs.backend.domain.riskassessment.RiskAssessmentCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.riskassessment.RiskAssessmentUpdateCommand;
import ca.bc.gov.nrs.scs.backend.exception.GlobalApiExceptionHandler;
import ca.bc.gov.nrs.scs.backend.exception.ResourceNotFoundException;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentDetail;
import ca.bc.gov.nrs.scs.backend.model.RiskAssessmentResponseInput;
import ca.bc.gov.nrs.scs.backend.model.RiskAssessmentSaveRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchResult;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.service.ScaleSiteRiskAssessmentSearchService;
import ca.bc.gov.nrs.scs.backend.service.ScaleSiteRiskAssessmentService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.math.BigDecimal;
import java.util.List;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.openapitools.jackson.nullable.JsonNullableModule;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ScaleSiteRiskAssessmentControllerTest {

  private ScaleSiteRiskAssessmentService service;
  private ScaleSiteRiskAssessmentSearchService searchService;
  private MockMvc mockMvc;
  private ObjectMapper objectMapper;

  @BeforeEach
  void setUp() {
    service = mock(ScaleSiteRiskAssessmentService.class);
    searchService = mock(ScaleSiteRiskAssessmentSearchService.class);

    objectMapper = new ObjectMapper()
        .registerModule(new JsonNullableModule())
        .registerModule(new JavaTimeModule())
        .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    MappingJackson2HttpMessageConverter converter = new MappingJackson2HttpMessageConverter();
    converter.setObjectMapper(objectMapper);

    mockMvc = MockMvcBuilders
        .standaloneSetup(new ScaleSiteRiskAssessmentController(service, searchService))
        .setControllerAdvice(new GlobalApiExceptionHandler())
        .setMessageConverters(converter)
        .build();
  }

  private ScaleSiteRiskAssessmentSearchResult stubResult(Long id, String scaleSiteIdNmbr) {
    return new ScaleSiteRiskAssessmentSearchResult()
        .riskQuestionnaireId(id)
        .scaleSiteIdNmbr(scaleSiteIdNmbr)
        .riskRating(BigDecimal.valueOf(3.5))
        .riskTypeCode("MEDIUM");
  }

  private ScaleSiteRiskAssessmentDetail stubDetail(Long id) {
    return new ScaleSiteRiskAssessmentDetail()
        .riskQuestionnaireId(id)
        .scaleSiteIdNmbr("SITE001")
        .siteName("MAIN YARD")
        .templateId(7L)
        .comments("Test comment");
  }

  private RiskAssessmentSaveRequest minimalSaveRequest() {
    return new RiskAssessmentSaveRequest()
        .comments("Test comment")
        .responses(List.of(new RiskAssessmentResponseInput().questionId(11L).answerId(101L)));
  }

  @Test
  void getScaleSiteRiskAssessment_found_returns200() throws Exception {
    when(service.getScaleSiteRiskAssessment(42L)).thenReturn(stubDetail(42L));

    mockMvc.perform(get("/scale-site-risk-assessments/42")
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isOk())
        .andExpect(content().string(Matchers.containsString("SITE001")));
  }

  @Test
  void getScaleSiteRiskAssessment_notFound_returns404() throws Exception {
    when(service.getScaleSiteRiskAssessment(999L))
        .thenThrow(new ResourceNotFoundException("Scale site risk assessment not found for id: 999"));

    mockMvc.perform(get("/scale-site-risk-assessments/999")
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isNotFound());
  }

  @Test
  void updateScaleSiteRiskAssessment_valid_returns200() throws Exception {
    when(service.updateScaleSiteRiskAssessment(eq(42L), any(RiskAssessmentUpdateCommand.class)))
        .thenReturn(stubDetail(42L));

    mockMvc.perform(put("/scale-site-risk-assessments/42")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(minimalSaveRequest()))
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isOk())
        .andExpect(content().string(Matchers.containsString("SITE001")));

    verify(service).updateScaleSiteRiskAssessment(eq(42L), any(RiskAssessmentUpdateCommand.class));
  }

  @Test
  void updateScaleSiteRiskAssessment_notFound_returns404() throws Exception {
    when(service.updateScaleSiteRiskAssessment(eq(999L), any(RiskAssessmentUpdateCommand.class)))
        .thenThrow(new ResourceNotFoundException("Scale site risk assessment not found for id: 999"));

    mockMvc.perform(put("/scale-site-risk-assessments/999")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(minimalSaveRequest()))
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isNotFound());
  }

  @Test
  void searchScaleSiteRiskAssessments_passesCriteriaPagingAndSortAndReturnsThePage() throws Exception {
    when(searchService.search(
            any(ScaleSiteRiskAssessmentSearchService.Criteria.class), anyInt(), anyInt(), any(), any()))
        .thenReturn(new ScaleSiteRiskAssessmentSearchPage()
            .content(List.of(stubResult(100L, "SITE001")))
            .totalElements(1L)
            .totalPages(1)
            .pageNumber(2)
            .pageSize(50));

    mockMvc.perform(get("/scale-site-risk-assessments/search")
            .param("riskQuestionnaireId", "100")
            .param("riskTypeCode", "MEDIUM")
            .param("completeInd", "Y")
            .param("scaleSiteIdNmbr", "SITE001")
            .param("orgUnitNo", "10")
            .param("methodTypes", "W", "P")
            .param("siteName", "Test%")
            .param("ownerClientNumber", "12345678")
            .param("ownerClientLocnCode", "00")
            .param("pageNumber", "2")
            .param("pageSize", "50")
            .param("sortBy", "REG_DIST", "SITE_OWNER")
            .param("sortDirection", "DESC", "ASC")
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isOk())
        .andExpect(content().string(Matchers.containsString("SITE001")))
        .andExpect(content().string(Matchers.containsString("\"totalElements\":1")));

    verify(searchService).search(
        new ScaleSiteRiskAssessmentSearchService.Criteria(
            "100", "MEDIUM", "Y", "SITE001", 10L, List.of("W", "P"), "Test%", "12345678", "00"),
        2,
        50,
        List.of(ScaleSiteRiskAssessmentSortColumn.REG_DIST, ScaleSiteRiskAssessmentSortColumn.SITE_OWNER),
        List.of(SortDirection.DESC, SortDirection.ASC));
  }

  @Test
  void searchScaleSiteRiskAssessments_withoutPaging_asksForTheFirstPageOfTwenty() throws Exception {
    when(searchService.search(
            any(ScaleSiteRiskAssessmentSearchService.Criteria.class), anyInt(), anyInt(), any(), any()))
        .thenReturn(new ScaleSiteRiskAssessmentSearchPage()
            .content(List.of()).totalElements(0L).totalPages(0).pageNumber(0).pageSize(20));

    mockMvc.perform(get("/scale-site-risk-assessments/search")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk())
        .andExpect(content().string(Matchers.containsString("\"content\":[]")));

    verify(searchService).search(
        new ScaleSiteRiskAssessmentSearchService.Criteria(null, null, null, null, null, null, null, null, null),
        0, 20, null, null);
  }

  @Test
  void searchScaleSiteRiskAssessments_unknownSortColumn_returns400() throws Exception {
    mockMvc.perform(get("/scale-site-risk-assessments/search")
            .param("sortBy", "NOT_A_COLUMN")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  @Test
  void getScaleSiteRiskAssessmentCreateInit_found_returns200() throws Exception {
    when(service.getScaleSiteRiskAssessmentCreateInit("123")).thenReturn(stubDetail(0L));

    mockMvc.perform(get("/scale-sites/123/risk-assessments/create-init")
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isOk())
        .andExpect(content().string(Matchers.containsString("SITE001")));
  }

  @Test
  void getScaleSiteRiskAssessmentCreateInit_scaleSiteNotFound_returns404() throws Exception {
    when(service.getScaleSiteRiskAssessmentCreateInit("9999"))
        .thenThrow(new ResourceNotFoundException("No scale site tombstone found for scale site id 9999"));

    mockMvc.perform(get("/scale-sites/9999/risk-assessments/create-init")
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isNotFound());
  }

  @Test
  void createScaleSiteRiskAssessment_valid_returns201() throws Exception {
    when(service.createScaleSiteRiskAssessment(eq("123"), any(RiskAssessmentCreateCommand.class)))
        .thenReturn(stubDetail(55L));

    mockMvc.perform(post("/scale-sites/123/risk-assessments")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(minimalSaveRequest()))
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isCreated())
        .andExpect(content().string(Matchers.containsString("SITE001")));

    verify(service).createScaleSiteRiskAssessment(eq("123"), any(RiskAssessmentCreateCommand.class));
  }

  @Test
  void createScaleSiteRiskAssessment_scaleSiteNotFound_returns404() throws Exception {
    when(service.createScaleSiteRiskAssessment(eq("9999"), any(RiskAssessmentCreateCommand.class)))
        .thenThrow(new ResourceNotFoundException("No scale site tombstone found for scale site id 9999"));

    mockMvc.perform(post("/scale-sites/9999/risk-assessments")
            .contentType(MediaType.APPLICATION_JSON)
            .content(objectMapper.writeValueAsString(minimalSaveRequest()))
            .accept(MediaType.APPLICATION_JSON))
        .andDo(print())
        .andExpect(status().isNotFound());
  }
}
