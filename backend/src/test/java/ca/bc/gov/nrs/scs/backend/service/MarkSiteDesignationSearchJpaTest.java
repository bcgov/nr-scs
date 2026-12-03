package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationSearchPage;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationSearchResult;
import ca.bc.gov.nrs.scs.backend.model.MarkSiteDesignationSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;

/**
 * The mark site designation search (MarkSiteDesignationSearchService +
 * MarkSiteDesignationSearchSpecifications + MarkSiteDesignationSearchEntity) run against H2, as
 * {@code ScaleSiteSearchJpaTest} runs the scale site search.
 *
 * <p>H2, not Oracle: this proves the Specification's WHERE clause (the legacy package's semantics), the
 * timber mark normalisation, and the paging and multi-column sorting. The entity maps
 * {@code SCS_HAUL_MARK_AUTH_SRCH_VW} as it is, which Hibernate creates here as a table
 * ({@code ddl-auto=create-drop}), with values shaped as the view's on DEV.
 */
@DataJpaTest(properties = {"spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(MarkSiteDesignationSearchService.class)
class MarkSiteDesignationSearchJpaTest {

  @Autowired private TestEntityManager em;
  @Autowired private MarkSiteDesignationSearchService service;

  @BeforeEach
  void seed() {
    // id, timber mark, effective, expiry, designated district
    row(1103, "AB1234", "2024-12-01", "2026-12-30", "Peace Natural Resource District");
    row(1101, "AB1234", "2004-01-01", "2005-04-12", "OBSOLETE - Coast Forest Region");
    row(1105, "AB1234", "2024-12-01", "2025-06-30", "Cariboo-Chilcotin Natural Resource District");
    row(1102, "AB123", "2003-06-02", "2004-06-02", "Okanagan Shuswap Natural Resource District");
    row(1104, "XY9999", "2020-01-01", "2021-01-01", "Peace Natural Resource District");
    em.flush();
    em.clear();
  }

  // ---- matching (the package's semantics) ----

  @Test
  void theTimberMark_isTrimmedAndUpperCased_andAPlainValueIsExact() {
    assertThat(ids(search(" ab1234 "))).containsExactly(1101L, 1103L, 1105L);
    assertThat(ids(search("ab123"))).containsExactly(1102L);
    assertThat(ids(search("ZZ0000"))).isEmpty();
  }

  @Test
  void theTimberMark_isLike_asThePackagesWas() {
    // The page refuses % and _ (as legacy's delegate did); the API keeps the package's LIKE.
    assertThat(ids(search("AB123%"))).containsExactly(1102L, 1101L, 1103L, 1105L);
  }

  @Test
  void aBlankTimberMark_isRefused() {
    assertThrows(BadRequestException.class, () -> search("  "));
    assertThrows(BadRequestException.class, () -> search(null));
  }

  @Test
  void theResultFields_areTheViewsColumns() {
    MarkSiteDesignationSearchResult msd = search("XY9999").getContent().getFirst();
    assertThat(msd.getHaulingMarkAuthorizationId()).isEqualTo(1104L);
    assertThat(msd.getTimberMark()).isEqualTo("XY9999");
    assertThat(msd.getEffectiveDate()).isEqualTo(LocalDate.of(2020, 1, 1));
    assertThat(msd.getExpiryDate()).isEqualTo(LocalDate.of(2021, 1, 1));
    assertThat(msd.getOrgUnitName()).isEqualTo("Peace Natural Resource District");
  }

  // ---- paging and sorting ----

  @Test
  void byDefault_ordersByTimberMark_thenMsdNumber() {
    assertThat(ids(search("%"))).containsExactly(1102L, 1101L, 1103L, 1105L, 1104L);
  }

  @Test
  void pagesAreCountedInTheDatabase() {
    MarkSiteDesignationSearchPage page = service.search("AB1234", 1, 2, null, null);
    assertThat(page.getTotalElements()).isEqualTo(3);
    assertThat(page.getTotalPages()).isEqualTo(2);
    assertThat(page.getPageNumber()).isEqualTo(1);
    assertThat(ids(page)).containsExactly(1105L);
  }

  @Test
  void sortsBySeveralColumns_mostSignificantFirst_thenByMsdNumber() {
    MarkSiteDesignationSearchPage page = service.search(
        "AB1234", 0, 20,
        List.of(MarkSiteDesignationSortColumn.EFFECTIVE_DATE, MarkSiteDesignationSortColumn.EXPIRY_DATE),
        List.of(SortDirection.DESC, SortDirection.ASC));
    // 2024-12-01 (1105 expiring 2025, then 1103 expiring 2026), then 2004-01-01 (1101).
    assertThat(ids(page)).containsExactly(1105L, 1103L, 1101L);
  }

  @Test
  void equalValues_areBrokenByMsdNumber() {
    MarkSiteDesignationSearchPage page = service.search(
        "AB1234", 0, 20, List.of(MarkSiteDesignationSortColumn.EFFECTIVE_DATE), List.of(SortDirection.DESC));
    assertThat(ids(page)).containsExactly(1103L, 1105L, 1101L);
  }

  @Test
  void theMsdNumberColumn_canBeDescending() {
    MarkSiteDesignationSearchPage page = service.search(
        "AB1234", 0, 20, List.of(MarkSiteDesignationSortColumn.MSD_NUMBER), List.of(SortDirection.DESC));
    assertThat(ids(page)).containsExactly(1105L, 1103L, 1101L);
  }

  @Test
  void aRepeatedColumn_countsOnce_andAMissingDirectionIsAscending() {
    MarkSiteDesignationSearchPage page = service.search(
        "%", 0, 20,
        List.of(MarkSiteDesignationSortColumn.DESIGNATED_DISTRICT, MarkSiteDesignationSortColumn.DESIGNATED_DISTRICT),
        List.of());
    // Cariboo (1105), OBSOLETE (1101), Okanagan (1102), Peace (1103, 1104).
    assertThat(ids(page)).containsExactly(1105L, 1101L, 1102L, 1103L, 1104L);
  }

  @Test
  void thePageSize_isBounded() {
    assertThat(service.search("%", 0, 0, null, null).getPageSize()).isEqualTo(1);
    assertThat(service.search("%", 0, 10_000, null, null).getPageSize())
        .isEqualTo(MarkSiteDesignationSearchService.MAX_PAGE_SIZE);
  }

  // ---- helpers ----

  private MarkSiteDesignationSearchPage search(String timberMark) {
    return service.search(timberMark, 0, 20, null, null);
  }

  private static List<Long> ids(MarkSiteDesignationSearchPage page) {
    return page.getContent().stream().map(r -> r.getHaulingMarkAuthorizationId()).toList();
  }

  private void row(long id, String timberMark, String effective, String expiry, String orgUnitName) {
    em.getEntityManager()
        .createNativeQuery("INSERT INTO SCS_HAUL_MARK_AUTH_SRCH_VW (HAULING_MARK_AUTHORIZATION_ID, TIMBER_MARK,"
            + " EFFECTIVE_DATE, EXPIRY_DATE, ORG_UNIT_NAME) VALUES (?, ?, ?, ?, ?)")
        .setParameter(1, id).setParameter(2, timberMark)
        .setParameter(3, LocalDate.parse(effective)).setParameter(4, LocalDate.parse(expiry))
        .setParameter(5, orgUnitName)
        .executeUpdate();
  }
}
