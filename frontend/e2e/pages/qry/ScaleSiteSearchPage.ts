import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../common/authNav';

/**
 * Page Object for the re-grounded Scale Site Search screen — legacy `.scaleSiteSearch` (P043) +
 * `.scaleSiteSearchResults` (P044). Like Client/Scaler Search, the new app (`/scale-sites`,
 * pages/Queries/ScaleSites) collapses the two legacy screens into ONE page (form + results together),
 * so there is NO "Back" button. Two new-app behaviours differ from the legacy spec and are logged as
 * divergences (see defects.md):
 *  - a single-result search does NOT auto-forward to the scale site view (it lists the 1 row);
 *  - the Inspection # (legacy "OR enter inspection #"; a field of the form since the nr-cbr layout, filled in
 *    → Search looks the inspection up and ignores the other criteria) validates a non-numeric id CLIENT-SIDE (the legacy app rejected
 *    it as a server-side field error) and, for a valid-but-unknown id, navigates nowhere and shows the
 *    backend not-found message in a notification.
 *
 * SCOPING NOTE (mirrors ScalerSearchPage): the "Site Owner (Client / Loc)" field is a client type-ahead
 * (one combo box, `#ownerClientNumber`; a client-restricted user gets a read-only client box instead).
 * It used to be a Client / Loc pair with its own "Search" button and client-picker dialog, which made a
 * generic `getByRole('button',{name:'Search'})` ambiguous; the scoping is kept. Every locator below is
 * scoped to the page's own regions — the action row
 * `.scale-site-search__actions`, the results column `.scale-site-search-results`, the client-loc
 * cell `.scale-site-search__client-loc` and the title's `.page-title-actions` — or to an id unique to this
 * form (`#scaleSiteIdNmbr`).
 *
 * Read-only entry point (parameter search) — searches never mutate, so pinned real records are shared
 * safely in parallel. The inspection-# happy path seeds its own record (see fixtures.ts).
 */
export class ScaleSiteSearchPage {
  readonly page: Page;
  readonly siteIdInput: Locator;
  readonly siteNameInput: Locator;
  readonly searchButton: Locator;
  readonly resetButton: Locator;
  readonly inspectionInput: Locator;
  readonly createScaleSiteButton: Locator;
  readonly results: Locator;
  readonly resultsTotal: Locator;
  readonly noResults: Locator;
  readonly notification: Locator;
  readonly clientLocLabel: Locator;
  readonly clientInput: Locator;
  readonly clearSortButton: Locator;

  private static readonly FIELD_ID: Record<string, string> = {
    'scale site #': 'scaleSiteIdNmbr',
    'scale site name': 'siteName',
  };

  constructor(page: Page) {
    this.page = page;
    const actions = page.locator('.scale-site-search__actions');
    this.results = page.locator('.scale-site-search-results');
    this.siteIdInput = page.locator('#scaleSiteIdNmbr');
    this.siteNameInput = page.locator('#siteName');
    this.searchButton = actions.getByRole('button', { name: 'Search' });
    // Laid out as Scaler Search / nr-cbr (2026-12-02): "Clear" rather than Reset.
    this.resetButton = actions.getByRole('button', { name: 'Clear' });
    // Filled in, Search opens that inspection directly (the other criteria are ignored).
    this.inspectionInput = page.locator('#inspectionId');
    // A page action beside the title (nr-cbr layout), shown whether or not a search has run.
    this.createScaleSiteButton = page.locator('.page-title-actions').getByRole('button', { name: 'Create Scale Site' });
    // nr-cbr's results table (as Scaler Search): the TableContainer title "Scale Sites — N matches", and a
    // "No scale sites found." row.
    this.resultsTotal = this.results.locator('.cds--data-table-header__title');
    this.noResults = this.results.getByText('No scale sites found.', { exact: true });
    // "Clear sort", shown above the table once a header is sorted.
    this.clearSortButton = this.results.getByTestId('scale-site-search-clear-sort');
    // The page-level "Search failed" InlineNotification (the inspection-# not-found path surfaces here).
    this.notification = page.locator('.scale-site-search__notification');
    // The "Site Owner (Client / Loc)" field, scoped to its own column: the client type-ahead
    // (`#ownerClientNumber`, a Carbon combo box) or, for a client-restricted user, read-only text (LockedClientField)
    // under the same id. Type a client number ("00105328", or "00105328-00" with its location) or pick a
    // suggestion.
    const clientLoc = page.locator('.scale-site-search__client-loc');
    this.clientLocLabel = clientLoc.locator('label.cds--label').first();
    this.clientInput = clientLoc.locator('#ownerClientNumber');
  }

  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/scale-sites');
    // #scaleSiteIdNmbr is unique to this form (the embedded client picker modal has no such field).
    await expect(this.siteIdInput).toBeVisible({ timeout: 30000 });
    await expect(this.searchButton).toBeVisible({ timeout: 30000 });
  }

  private fieldInput(fieldLabel: string): Locator {
    const id = ScaleSiteSearchPage.FIELD_ID[fieldLabel];
    if (!id) {
      throw new Error(
        `Unknown scale-site-search field "${fieldLabel}" (expected one of ${Object.keys(ScaleSiteSearchPage.FIELD_ID).join(', ')}).`,
      );
    }
    return this.page.locator(`#${id}`);
  }

  async fill(fieldLabel: string, value: string): Promise<void> {
    await this.fieldInput(fieldLabel).fill(value);
  }

  async clickSearch(): Promise<void> {
    await this.searchButton.click();
  }

  async clickReset(): Promise<void> {
    await this.resetButton.click();
  }

  /**
   * The inspection # used to sit in its own "OR enter inspection #" accordion panel; it is a field of the
   * form now, and filling it in is what switches Search to the inspection lookup. Kept so the steps read
   * the same: it waits for the field.
   */
  async enterInspectionMode(): Promise<void> {
    await expect(this.inspectionInput).toBeVisible();
  }

  async fillInspection(value: string): Promise<void> {
    await this.inspectionInput.fill(value);
  }

  /** The results-table Scale Site # cell link for an id (scoped to the results column). */
  scaleSiteLink(id: string): Locator {
    return this.results.getByRole('link', { name: id, exact: true });
  }

  /** A results-table cell by column header label containing text (scoped to the results column). */
  cell(label: string, text: string): Locator {
    // Cells carry their sort column (nr-cbr's results table).
    return this.results.locator(`.scale-site-search__cell-${ScaleSiteSearchPage.sortColumn(label)}`, { hasText: text });
  }

  /** The results' columns by header label, mapped to their `ScaleSiteSortColumn` (the API's sort key). */
  private static readonly SORT_COLUMN: Record<string, string> = {
    'scale site #': 'SITE_NUMBER',
    'scale site name': 'SITE_NAME',
    region: 'REGION',
    district: 'DISTRICT',
    'site type': 'SITE_TYPE',
    'site owner (client / loc)': 'SITE_OWNER',
  };

  private static sortColumn(labelOrKey: string): string {
    const column = ScaleSiteSearchPage.SORT_COLUMN[labelOrKey.toLowerCase()];
    if (!column) {
      throw new Error(`Unknown scale-site-search column "${labelOrKey}".`);
    }
    return column;
  }

  /** A sortable header's button, by its column label (e.g. "Scale Site #"). */
  sortHeader(label: string): Locator {
    return this.results.getByTestId(`scale-site-search-sort-${ScaleSiteSearchPage.sortColumn(label)}`);
  }

  /**
   * Click a header and wait for the search it causes: the sort is done on the server, so every header
   * click is a new `GET /api/scale-sites/search`. Returns that request's URL, so a step can assert the
   * `sortBy` / `sortDirection` it carried.
   */
  async clickSortHeader(label: string): Promise<URL> {
    const [response] = await Promise.all([
      this.page.waitForResponse((r) => r.url().includes('/api/scale-sites/search') && r.request().method() === 'GET'),
      this.sortHeader(label).click(),
    ]);
    return new URL(response.url());
  }

  /** Click "Clear sort" and wait for the default-order search it causes; returns its URL. */
  async clickClearSort(): Promise<URL> {
    const [response] = await Promise.all([
      this.page.waitForResponse((r) => r.url().includes('/api/scale-sites/search') && r.request().method() === 'GET'),
      this.clearSortButton.click(),
    ]);
    return new URL(response.url());
  }

  /**
   * A sortable header's cell, which carries `aria-sort` (`ascending` / `descending` / `none`). Found from
   * its button rather than by name: sorted by several columns, a header's name gains ", sort 2 of 3".
   */
  sortHeaderCell(label: string): Locator {
    return this.sortHeader(label).locator('xpath=ancestor::th[1]');
  }

  /** The Scale Site # column's values, top to bottom (the page on screen). */
  siteNumberCells(): Locator {
    return this.results.locator('.scale-site-search__cell-SITE_NUMBER');
  }

  columnHeader(name: string): Locator {
    return this.results.getByRole('columnheader', { name, exact: true });
  }

  /**
   * Assert the "Site Owner (Client / Loc)" field is rendered with the given label as an EDITABLE client
   * type-ahead: one combo box takes the client number and its location (picked, or typed as
   * "00105328-00"), in place of the old Client and Loc boxes. Its role is asserted so the field's real
   * shape is pinned, not just its presence.
   */
  async expectClientLocFieldEditable(label: string): Promise<void> {
    await expect(this.clientLocLabel).toContainText(label);
    await expect(this.clientInput).toBeVisible();
    await expect(this.clientInput).toBeEditable();
    await expect(this.clientInput).toHaveAttribute('role', 'combobox');
  }
}
