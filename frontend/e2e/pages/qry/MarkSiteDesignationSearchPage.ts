import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../common/authNav';

/**
 * Page Object for the re-grounded Mark Site Designation Search screen — legacy `.markSiteDesignationSearch`
 * (P066) + `.markSiteDesignationSearchResults` (P067). Like the sibling QRY search screens, the new app
 * (`/mark-site-designations`, pages/Queries/MarkSiteDesignations) collapses the two legacy screens into ONE
 * page (form + results together), so there is NO "Back" button. The search is driven entirely by the
 * `timberMark` URL param, so searching from the form and arriving via a `?timberMark=` link (the Scale Site
 * MSD tab) take the identical path.
 *
 * All DOM selectors live here; steps call these methods. The screen is READ-ONLY (searches never mutate),
 * so pinned real records are shared safely in parallel — no seed, no cleanup.
 *
 * New-app re-groundings vs the legacy spec (see coverage.md / defects.md):
 *  - single-page layout (no Back button);
 *  - legacy "Result List: 0 records" empty table → a "No mark site designations found." row (nr-cbr's
 *    results table, as Scale Site Search);
 *  - the results are paged and sorted on the server: each header sorts (several at once, the first clicked
 *    deciding), with "Clear sort" back to the default order (timber mark, then MSD #). Legacy had no header
 *    sort;
 *  - the % / _ wildcard guard and the required check are CLIENT-side (the legacy app rejected them as
 *    server-side field errors), and the wildcard guard also blocks a hand-crafted `?timberMark=` URL;
 *  - MSD # links / Create MSD button are not per-role gated (single-role mock auth).
 */
export class MarkSiteDesignationSearchPage {
  readonly page: Page;
  readonly timberMarkInput: Locator;
  readonly searchButton: Locator;
  readonly resetButton: Locator;
  readonly createMsdButton: Locator;
  readonly results: Locator;
  readonly resultsTotal: Locator;
  readonly noResults: Locator;
  readonly initialEmptyState: Locator;
  readonly serverErrorBanner: Locator;
  readonly clearSortButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.timberMarkInput = page.locator('#timberMark');
    // Only one Search / Clear button on this page (no embedded client-picker modal, unlike ScaleSiteSearch).
    // Laid out as Scaler Search / nr-cbr (2026-12-02): "Clear" rather than Reset.
    this.searchButton = page.getByRole('button', { name: 'Search' });
    this.resetButton = page.getByRole('button', { name: 'Clear' });
    this.results = page.locator('.mark-site-designation-search-results');
    this.createMsdButton = page.getByRole('button', { name: 'Create MSD' });
    // nr-cbr's results table (as Scale Site Search): the TableContainer title "Mark Site Designations — N
    // matches", and a "No mark site designations found." row.
    this.resultsTotal = this.results.locator('.cds--data-table-header__title');
    this.noResults = this.results.getByText('No mark site designations found.', { exact: true });
    // "Clear sort", shown above the table once a header is sorted.
    this.clearSortButton = this.results.getByTestId('mark-site-designation-search-clear-sort');
    // The pre-search state: since the nr-cbr layout (2026-12-02) the results column is not rendered at all
    // until a search runs, and again after Clear — so "no results column" is the initial state.
    this.initialEmptyState = this.results;
    // The page-level "Search failed" InlineNotification (server-error branch).
    this.serverErrorBanner = page.locator('.mark-site-designation-notification');
    // No field-error locator here: nothing asserts one on this page, and the shared
    // `fieldError(page, id)` helper in pages/common/carbonHelpers.ts covers it if a scenario ever needs it.
  }

  /** Log in (mock IDIR) then client-side navigate to the search page (in-memory session survives). */
  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/mark-site-designations');
    await expect(this.timberMarkInput).toBeVisible({ timeout: 30000 });
    await expect(this.searchButton).toBeVisible({ timeout: 30000 });
  }

  /**
   * Arrive with a `?timberMark=` query already set — the exact path the Scale Site MSD tab link uses. The
   * param drives the query, so this exercises the auto-search-from-URL behaviour (no form interaction).
   */
  async gotoWithTimberMark(timberMark: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(
      this.page,
      `/mark-site-designations?timberMark=${encodeURIComponent(timberMark)}`,
    );
    await expect(this.timberMarkInput).toBeVisible({ timeout: 30000 });
  }

  async search(timberMark: string): Promise<void> {
    await this.timberMarkInput.fill(timberMark);
    await this.searchButton.click();
  }

  /** Click Search without entering a value (drives the required-field guard). */
  async clickSearch(): Promise<void> {
    await this.searchButton.click();
  }

  async clickReset(): Promise<void> {
    await this.resetButton.click();
  }

  /** A results-table Timber Mark cell (proves a matching row rendered). */
  timberMarkCell(mark: string): Locator {
    return this.cells('Timber Mark').filter({ hasText: mark });
  }

  /** The first MSD # cell rendered as a RouterLink (→ the MSD view). */
  firstMsdLink(): Locator {
    return this.cells('MSD #').locator('a').first();
  }

  /** The results' columns by header label, mapped to their `MarkSiteDesignationSortColumn` (the API's sort key). */
  private static readonly SORT_COLUMN: Record<string, string> = {
    'msd #': 'MSD_NUMBER',
    'timber mark': 'TIMBER_MARK',
    'effective date': 'EFFECTIVE_DATE',
    'expiry date': 'EXPIRY_DATE',
    'designated district': 'DESIGNATED_DISTRICT',
  };

  /** A column's sort key, from its header label ("Expiry Date") or the key itself ("EXPIRY_DATE"). */
  static sortColumn(labelOrKey: string): string {
    const column =
      MarkSiteDesignationSearchPage.SORT_COLUMN[labelOrKey.toLowerCase()] ??
      Object.values(MarkSiteDesignationSearchPage.SORT_COLUMN).find((key) => key === labelOrKey);
    if (!column) {
      throw new Error(`Unknown mark-site-designation-search column "${labelOrKey}".`);
    }
    return column;
  }

  /** A column's cells, top to bottom (the page on screen). Cells carry their sort column. */
  cells(labelOrKey: string): Locator {
    return this.results.locator(
      `.mark-site-designation-search__cell-${MarkSiteDesignationSearchPage.sortColumn(labelOrKey)}`,
    );
  }

  /** A sortable header's button, by its column label (e.g. "Expiry Date"). */
  sortHeader(label: string): Locator {
    return this.results.getByTestId(
      `mark-site-designation-search-sort-${MarkSiteDesignationSearchPage.sortColumn(label)}`,
    );
  }

  /**
   * Click a header and wait for the search it causes: the sort is done on the server, so every header
   * click is a new `GET /api/mark-site-designations/search`. Returns that request's URL, so a step can
   * assert the `sortBy` / `sortDirection` it carried.
   */
  async clickSortHeader(label: string): Promise<URL> {
    const [response] = await Promise.all([
      this.waitForSearch(),
      this.sortHeader(label).click(),
    ]);
    return new URL(response.url());
  }

  /** Click "Clear sort" and wait for the default-order search it causes; returns its URL. */
  async clickClearSort(): Promise<URL> {
    const [response] = await Promise.all([this.waitForSearch(), this.clearSortButton.click()]);
    return new URL(response.url());
  }

  private waitForSearch() {
    return this.page.waitForResponse(
      (r) => r.url().includes('/api/mark-site-designations/search') && r.request().method() === 'GET',
    );
  }

  /**
   * A sortable header's cell, which carries `aria-sort` (`ascending` / `descending` / `none`). Found from
   * its button rather than by name: sorted by several columns, a header's name gains ", sort 2 of 3".
   */
  sortHeaderCell(label: string): Locator {
    return this.sortHeader(label).locator('xpath=ancestor::th[1]');
  }

  columnHeader(name: string): Locator {
    return this.results.getByRole('columnheader', { name, exact: true });
  }

  /** A validation/error message rendered on the page (Carbon invalidText, or the notification body). */
  errorMessage(text: string): Locator {
    return this.page.getByText(text, { exact: true });
  }
}
