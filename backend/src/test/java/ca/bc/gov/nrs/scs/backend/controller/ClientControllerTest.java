package ca.bc.gov.nrs.scs.backend.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ca.bc.gov.nrs.scs.backend.exception.GlobalApiExceptionHandler;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.openapitools.jackson.nullable.JsonNullableModule;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import ca.bc.gov.nrs.scs.backend.model.Client;
import ca.bc.gov.nrs.scs.backend.model.ClientSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ClientSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.service.ClientService;
import ca.bc.gov.nrs.scs.backend.specification.ClientSearchSpecifications;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.MethodValidationInterceptor;

/**
 * Query-parameter validation on {@code GET /clients/search}.
 *
 * <p>The client number and location code filters accept both the {@code %} (multi-character) and
 * {@code _} (single-character) wildcards, matching the legacy {@code clientSearch.do} form
 * (free-text inputs, no validation rules in {@code validation.xml}).
 * The search ({@code ClientSearchSpecifications}) passes a wildcard value straight to a LIKE, as the
 * legacy package did — so the OpenAPI {@code pattern} on these two parameters must not reject
 * {@code %} or {@code _}, or the search 400s before it runs.
 *
 * <p>The controller is wrapped in a method-validation proxy, which is what the runtime
 * {@code MethodValidationPostProcessor} does to every controller — without it the generated
 * {@code @Pattern}/{@code @Size} constraints on the {@code ClientApi} parameters are inert.
 * See {@link MethodValidationProxyWiringTest}.
 */
class ClientControllerTest {

  private ClientService service;
  private MockMvc mockMvc;

  @BeforeEach
  void setUp() {
    service = mock(ClientService.class);
    when(service.searchClients(any(), anyInt(), anyInt(), any(), any()))
        .thenReturn(new ClientSearchPage()
            .content(List.of()).totalElements(0L).totalPages(0).pageNumber(0).pageSize(20));

    ClientController target = new ClientController(service);
    ProxyFactory proxyFactory = new ProxyFactory(target);
    proxyFactory.setProxyTargetClass(true);
    proxyFactory.addAdvice(new MethodValidationInterceptor());
    ClientController validatingController = (ClientController) proxyFactory.getProxy();

    // Mirror WebConfig's ObjectMapper so JsonNullable fields serialize as values.
    MappingJackson2HttpMessageConverter converter = new MappingJackson2HttpMessageConverter();
    converter.setObjectMapper(new ObjectMapper()
        .registerModule(new JsonNullableModule())
        .registerModule(new JavaTimeModule()));

    mockMvc = MockMvcBuilders
        .standaloneSetup(validatingController)
        .setControllerAdvice(new GlobalApiExceptionHandler(), new RequestParamTrimmingAdvice())
        .setMessageConverters(converter)
        .build();
  }

  @Test
  void searchClients_clientNumberWildcard_reachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "00021%")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo("00021%");
  }

  @Test
  void searchClients_clientNumberWildcardOnly_reachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "%")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo("%");
  }

  @Test
  void searchClients_clientLocnCodeWildcard_reachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientLocnCode", "0%")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientLocnCode()).isEqualTo("0%");
  }

  /** Legacy single-character wildcard: "25_0" must reach the LIKE search, not 400 at binding. */
  @Test
  void searchClients_clientNumberSingleCharWildcard_reachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "25_0")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo("25_0");
  }

  @Test
  void searchClients_clientLocnCodeSingleCharWildcard_reachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientLocnCode", "0_")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientLocnCode()).isEqualTo("0_");
  }

  @Test
  void searchClients_plainClientNumber_reachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "21")
            .param("clientLocnCode", "00")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo("21");
    assertThat(criteria.clientLocnCode()).isEqualTo("00");
  }

  /** Widening for % must not open the filters to arbitrary text. */
  @Test
  void searchClients_nonNumericClientNumber_returns400() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "ABC")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  @Test
  void searchClients_nonNumericClientLocnCode_returns400() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientLocnCode", "AB")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  @Test
  void searchClients_overLengthClientNumber_returns400() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "123456789")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  @Test
  void searchClients_overLengthClientLocnCode_returns400() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientLocnCode", "000")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  /**
   * Whitespace around a filter value is a copy/paste artefact, not input: the {@code @Pattern} on
   * these two parameters rejects it, so a pasted " 21 " used to 400 before the search ever ran.
   * {@link RequestParamTrimmingAdvice} trims at binding time, ahead of method validation.
   */
  @Test
  void searchClients_paddedClientNumber_isTrimmedAndReachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "  21  ")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo("21");
  }

  @Test
  void searchClients_paddedClientLocnCode_isTrimmedAndReachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientLocnCode", " 00 ")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientLocnCode()).isEqualTo("00");
  }

  /** A full-width client number plus surrounding spaces exceeds {@code @Size(max = 8)} untrimmed. */
  @Test
  void searchClients_paddedFullLengthClientNumber_isTrimmedAndReachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", " 00000021 ")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo("00000021");
  }

  @Test
  void searchClients_paddedWildcard_isTrimmedAndReachesService() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", " 00021% ")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo("00021%");
  }

  /** Whitespace-only is an empty filter, not a value to match — it must not 400 either. */
  @Test
  void searchClients_blankFilters_areTreatedAsAbsent() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "   ")
            .param("clientLocnCode", "  ")
            .param("companyName", " ")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.companyName()).isNull();
    assertThat(criteria.clientNumber()).isNull();
    assertThat(criteria.clientLocnCode()).isNull();
  }

  /** Trimming must not widen the filters: interior whitespace is still not a legal client number. */
  @Test
  void searchClients_interiorWhitespaceClientNumber_returns400() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", "12 34")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  private ClientSearchSpecifications.Criteria capturedCriteria() {
    ArgumentCaptor<ClientSearchSpecifications.Criteria> captor =
        ArgumentCaptor.forClass(ClientSearchSpecifications.Criteria.class);
    verify(service).searchClients(captor.capture(), anyInt(), anyInt(), any(), any());
    return captor.getValue();
  }

  // ---- paging and header sort (nr-cbr's parameters) ----

  @Test
  void searchClients_withoutPaging_asksForTheFirstPageOfTwenty() throws Exception {
    mockMvc.perform(get("/clients/search").accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    verify(service).searchClients(any(), eq(0), eq(20), any(), any());
  }

  @Test
  void searchClients_passesPagingAndSortThrough() throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("pageNumber", "2")
            .param("pageSize", "50")
            .param("sortBy", "COMPANY_NAME", "CITY")
            .param("sortDirection", "DESC", "ASC")
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    verify(service).searchClients(
        any(),
        eq(2),
        eq(50),
        eq(List.of(ClientSortColumn.COMPANY_NAME, ClientSortColumn.CITY)),
        eq(List.of(SortDirection.DESC, SortDirection.ASC)));
  }

  @Test
  void searchClients_returnsThePage() throws Exception {
    when(service.searchClients(any(), anyInt(), anyInt(), any(), any()))
        .thenReturn(new ClientSearchPage()
            .content(List.of(new Client().client("00000021 / 00").companyName("ACME")))
            .totalElements(41L).totalPages(3).pageNumber(1).pageSize(20));

    mockMvc.perform(get("/clients/search").param("pageNumber", "1").accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].companyName").value("ACME"))
        .andExpect(jsonPath("$.totalElements").value(41))
        .andExpect(jsonPath("$.totalPages").value(3))
        .andExpect(jsonPath("$.pageNumber").value(1));
  }

  @Test
  void searchClients_unknownSortColumn_returns400() throws Exception {
    mockMvc.perform(get("/clients/search").param("sortBy", "PASSWORD").accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  @Test
  void searchClients_oversizedPage_returns400() throws Exception {
    mockMvc.perform(get("/clients/search").param("pageSize", "201").accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }

  @Test
  void searchClients_negativePage_returns400() throws Exception {
    mockMvc.perform(get("/clients/search").param("pageNumber", "-1").accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isBadRequest());
  }
}
