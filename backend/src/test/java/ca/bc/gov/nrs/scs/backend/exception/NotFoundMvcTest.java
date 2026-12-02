package ca.bc.gov.nrs.scs.backend.exception;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Unknown addresses through real MVC dispatch: every one is a 404 in the API's {@code {code, message}}
 * shape, never the generic 500 and never a forward.
 *
 * <p>Set up as production is: no view resolver (with {@code @EnableWebMvc} there is none). This
 * test's predecessor, SpaForwardMvcTest, registered an {@code InternalResourceViewResolver} itself,
 * which is why it passed while the real backend answered 500 for the same requests: its
 * {@code forward:/index.html} could not be resolved without one.
 *
 * <p>A trigger controller raises the two exceptions Spring raises for an unmatched path:
 * {@link NoResourceFoundException} (a resource handler matched the pattern, the file is missing) and
 * {@link NoHandlerFoundException} (nothing is registered for the path at all — e.g. an API path
 * without its {@code /api} prefix).
 */
@DisplayName("Not found (NoResourceFound / NoHandlerFound) MVC dispatch tests")
class NotFoundMvcTest {

  private MockMvc mockMvc;

  @BeforeEach
  void setUp() {
    mockMvc = MockMvcBuilders.standaloneSetup(new TriggerController())
        .setControllerAdvice(new GlobalApiExceptionHandler())
        .build();
  }

  @Test
  @DisplayName("an unmatched path (no handler at all) is a 404, not a 500")
  void noHandlerIs404() throws Exception {
    mockMvc.perform(get("/trigger-no-handler").param("path", "/clients/search"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
        .andExpect(forwardedUrl(null));
  }

  @Test
  @DisplayName("a deep page-like GET is a 404, not forwarded to index.html")
  void deepPagePathIs404() throws Exception {
    mockMvc.perform(get("/trigger").param("path", "scale-sites/123/inspections/view/9/deeper/still"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
        .andExpect(forwardedUrl(null));
  }

  @Test
  @DisplayName("API miss is a 404")
  void apiMissIs404() throws Exception {
    mockMvc.perform(get("/trigger").param("path", "api/v1/unknown"))
        .andExpect(status().isNotFound())
        .andExpect(forwardedUrl(null));
  }

  @Test
  @DisplayName("missing static file is a 404")
  void missingFileIs404() throws Exception {
    mockMvc.perform(get("/trigger").param("path", "assets/missing.js"))
        .andExpect(status().isNotFound())
        .andExpect(forwardedUrl(null));
  }

  @Test
  @DisplayName("non-GET miss is a 404")
  void nonGetIs404() throws Exception {
    mockMvc.perform(post("/trigger").param("path", "scale-sites/123"))
        .andExpect(status().isNotFound())
        .andExpect(forwardedUrl(null));
  }

  /** Stands in for Spring's own unmatched-path handling. */
  @RestController
  static class TriggerController {

    @GetMapping("/trigger")
    public String triggerGet(@RequestParam String path) throws NoResourceFoundException {
      throw new NoResourceFoundException(HttpMethod.GET, path);
    }

    @PostMapping("/trigger")
    public String triggerPost(@RequestParam String path) throws NoResourceFoundException {
      throw new NoResourceFoundException(HttpMethod.POST, path);
    }

    @GetMapping("/trigger-no-handler")
    public String triggerNoHandler(@RequestParam String path) throws NoHandlerFoundException {
      throw new NoHandlerFoundException("GET", path, new HttpHeaders());
    }
  }
}
