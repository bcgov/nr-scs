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
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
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

  /**
   * Values for {@code clientNumber} that must reach the search, with the value the search gets.
   * Legacy wildcards ({@code %} multi-character, {@code _} single-character) must reach the LIKE
   * search, not 400 at binding. Whitespace around a filter value is a copy/paste artefact, not
   * input: the {@code @Pattern} rejects it, so {@link RequestParamTrimmingAdvice} trims at binding
   * time, ahead of method validation (a full-width client number plus surrounding spaces would
   * otherwise exceed {@code @Size(max = 8)}).
   */
  static Stream<Arguments> clientNumbersReachingService() {
    return Stream.of(
        Arguments.of("00021%", "00021%"),
        Arguments.of("%", "%"),
        Arguments.of("25_0", "25_0"),
        Arguments.of("  21  ", "21"),
        Arguments.of(" 00000021 ", "00000021"),
        Arguments.of(" 00021% ", "00021%"));
  }

  @ParameterizedTest(name = "clientNumber [{0}] reaches the service as [{1}]")
  @MethodSource("clientNumbersReachingService")
  void searchClients_clientNumber_reachesService(String param, String expected) throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientNumber", param)
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientNumber()).isEqualTo(expected);
  }

  /** Values for {@code clientLocnCode} that must reach the search (wildcards, trimmed padding). */
  static Stream<Arguments> clientLocnCodesReachingService() {
    return Stream.of(
        Arguments.of("0%", "0%"),
        Arguments.of("0_", "0_"),
        Arguments.of(" 00 ", "00"));
  }

  @ParameterizedTest(name = "clientLocnCode [{0}] reaches the service as [{1}]")
  @MethodSource("clientLocnCodesReachingService")
  void searchClients_clientLocnCode_reachesService(String param, String expected) throws Exception {
    mockMvc.perform(get("/clients/search")
            .param("clientLocnCode", param)
            .accept(MediaType.APPLICATION_JSON))
        .andExpect(status().isOk());

    ClientSearchSpecifications.Criteria criteria = capturedCriteria();
    assertThat(criteria.clientLocnCode()).isEqualTo(expected);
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
