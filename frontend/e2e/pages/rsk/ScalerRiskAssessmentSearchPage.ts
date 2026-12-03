import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../common/authNav';

/** The results table's data-testid prefix (pages/Queries/ScalerRiskAssessments). */
const TEST_ID = 'scaler-risk-assessment-search';
/** Each results cell's class: this prefix and its `ScalerRiskAssessmentSortColumn`. */
const CELL_PREFIX = `${TEST_ID}__cell-`;
const SEARCH_PATH = '/api/scaler-risk-assessments/search';

/**
 * Page Object for the Scaler Risk Assessment search screen (route `/scaler-risk-assessments`,
 * pages/Queries/ScalerRiskAssessments). Like the other query pages (Clients, Scalers, Scale Sites), the
 * new app renders the filter form and the results table together on ONE page — there is no legacy
 * two-screen search → results → Back flow.
 *
 * SCOPING NOTE: the "Scaler (Client / Loc)" filter is a client type-ahead (one combo box, `#clientNumber`;
 * only location-00 clients). It used to be a Client / Loc pair with its own "Search" button and a
 * client-picker modal that portaled a second `#clientNumber` to document.body; the scoping that kept those
 * apart is kept. The main Search/Clear buttons are therefore scoped to the page's own action row
 * (`.criteria-actions` in the page's form), and results locators to the results column (`.scaler-risk-assessment-results`).
 *
 * RESULTS (as Scale Site Search, 2026-12-03): nr-cbr's results table, one page at a time (20 / 50 / 100),
 * paged, sorted and counted in the database. Each header sorts (several at once, the first clicked
 * deciding); every header click, Clear sort or page change is a new `GET /api/scaler-risk-assessments/search`
 * carrying `pageNumber`, `pageSize` and repeated `sortBy` / `sortDirection`. The Primary / Secondary Sort
 * selects are gone.
 *
 * Read-only entry point — searches never mutate, so pinned real records are shared safely in parallel.
 */
export class ScalerRiskAssessmentSearchPage {
  readonly page: Page;
  // The only field addressed directly (goto readiness); every other filter is reached through `fill()`
  // via the id maps below, so no per-field Locators are kept.
  readonly assessmentIdInput: Locator;
  readonly searchButton: Locator;
  readonly resetButton: Locator;
  // The page's own filter form — scopes the widget locators so a portaled duplicate (a second
  // `#clientNumber`, as the old client-picker modal rendered) can never match.
  readonly form: Locator;
  readonly results: Locator;
  readonly resultsTotal: Locator;
  readonly noResults: Locator;
  // Data rows currently rendered in the results table — one <tr> per row on the CURRENT page (the server
  // returns one page at a time, so this counts the visible page, not the full result set).
  readonly resultRows: Locator;
  // Assessment ID cells in DOM (render) order — the read-order for sort assertions.
  readonly assessmentIdCells: Locator;
  // MSG-001 page-load prompt — the page subtitle (there is no filter accordion any more).
  readonly searchParamsHeading: Locator;
  // "Clear sort", shown above the table once a header is sorted.
  readonly clearSortButton: Locator;

  // Text-input filters, keyed by their feature-facing label.
  private static readonly TEXT_FIELD_ID: Record<string, string> = {
    'assessment id': 'riskQuestionnaireId',
    'licence #': 'scalerLicenceNo',
  };
  // Select filters, keyed by their feature-facing label (chosen by visible option label).
  private static readonly SELECT_FIELD_ID: Record<string, string> = {
    level: 'riskTypeCode',
    complete: 'completeInd',
    'licence type': 'scalerLicenceTypeCode',
  };

  constructor(page: Page) {
    this.page = page;
    // The Clear / Search row under the criteria (nr-cbr layout), scoped to this page's own form.
    const actions = page.locator('.scaler-risk-assessment-form .criteria-actions');
    this.form = page.locator('.scaler-risk-assessment-form');
    this.results = page.locator('.scaler-risk-assessment-results');
    this.assessmentIdInput = page.locator('#riskQuestionnaireId');
    this.searchButton = actions.getByRole('button', { name: 'Search' });
    this.resetButton = actions.getByRole('button', { name: 'Clear' });
    // nr-cbr's results table: the TableContainer title "Scaler Risk Assessments — N matches", and a
    // "No scaler risk assessments found." row.
    this.resultsTotal = this.results.locator('.cds--data-table-header__title');
    this.noResults = this.results.getByText('No scaler risk assessments found.', { exact: true });
    this.resultRows = this.results.locator('table tbody tr');
    // Cells carry their sort column.
    this.assessmentIdCells = this.results.locator(`.${CELL_PREFIX}ASSESSMENT_ID`);
    this.clearSortButton = this.results.getByTestId(`${TEST_ID}-clear-sort`);
    // Re-grounded MSG-001: the nr-cbr layout has no "Choose your search parameters." heading; the page's
    // subtitle carries the same page-load prompt.
    this.searchParamsHeading = page.getByText('Search scaler risk assessments by parameters.', { exact: true });
  }

  /** The InlineNotification carrying an error `title` (scoped to this page's notification container so it
   *  never matches a shell-level banner). Covers both "Search failed" and "Could not load dropdown options". */
  errorNotification(title: string): Locator {
    return this.page.locator('.scaler-risk-assessment-notification', { hasText: title });
  }

  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/scaler-risk-assessments');
    await expect(this.assessmentIdInput).toBeVisible({ timeout: 30000 });
    await expect(this.searchButton).toBeVisible({ timeout: 30000 });
  }

  /**
   * Assert we landed on this list/search page (route `/scaler-risk-assessments`). This is where the shared
   * form's `onBack` sends the EDIT and VIEW surfaces (`navigate(config.listPath)`), which is a DIFFERENT
   * destination than the CREATE surface's Back (`createReturnPath` → the subject's Risk Rating tab). Asserts
   * the URL (a predicate so query-param order is irrelevant) plus the filter form having rendered, so it
   * can't pass on a half-loaded shell. Does NOT log in / navigate — the caller arrives here via the app.
   */
  async expectOnListPage(): Promise<void> {
    await expect(this.page).toHaveURL((url) => url.pathname === '/scaler-risk-assessments');
    await expect(this.assessmentIdInput).toBeVisible({ timeout: 30000 });
  }

  /** Fill a text filter, or select a dropdown filter, by its feature-facing label. */
  async fill(fieldLabel: string, value: string): Promise<void> {
    const key = fieldLabel.toLowerCase();
    const textId = ScalerRiskAssessmentSearchPage.TEXT_FIELD_ID[key];
    if (textId) {
      await this.page.locator(`#${textId}`).fill(value);
      return;
    }
    const selectId = ScalerRiskAssessmentSearchPage.SELECT_FIELD_ID[key];
    if (selectId) {
      // Carbon Select renders the LOV description as the option label; selectOption auto-waits for the
      // select to be enabled (it is disabled until its LOV finishes loading).
      await this.page.locator(`#${selectId}`).selectOption({ label: value });
      return;
    }
    throw new Error(
      `Unknown scaler-risk-assessment-search field "${fieldLabel}" (expected one of ` +
        `${[...Object.keys(ScalerRiskAssessmentSearchPage.TEXT_FIELD_ID), ...Object.keys(ScalerRiskAssessmentSearchPage.SELECT_FIELD_ID)].join(', ')}).`,
    );
  }

  async clickSearch(): Promise<void> {
    await this.searchButton.click();
  }

  async clickReset(): Promise<void> {
    await this.resetButton.click();
  }

  /** Reg / Dist filter via the `DistrictSelect` widget (`#orgUnitNo`, a native Select). Choose by the
   *  visible LOV label; the option value is the region/district code and `doSearch` sends `Number(orgUnitNo)`.
   *  Scoped to the page form (a bare `#orgUnitNo` is unique today, but the scope keeps the convention). */
  async selectDistrict(label: string): Promise<void> {
    await this.form.locator('#orgUnitNo').selectOption({ label });
  }

  /** Scaler (Client / Loc) filter via the client type-ahead (`#clientNumber`, a combo box), scoped to the
   *  form. A client number typed in full counts without picking a suggestion. Only `clientNumber` reaches
   *  the search (the location, fixed at 00, is not sent — defects.md Bug #1). */
  async fillClientNumber(value: string): Promise<void> {
    await this.form.locator('#clientNumber').fill(value);
  }

  /** Client-side navigate AWAY to another route (history.pushState, no reload) so the in-memory
   *  usePersistentState store survives, then assert this page's form is gone. A full `goto()` would reload
   *  the SPA and drop both the mock session AND the store — the whole point of the restore test. */
  async navigateAway(): Promise<void> {
    await clientSideNavigate(this.page, '/dashboard');
    await expect(this.assessmentIdInput).toBeHidden({ timeout: 30000 });
  }

  /** Client-side navigate BACK to the list (no reload) and assert the form re-rendered from the store. */
  async returnToList(): Promise<void> {
    await clientSideNavigate(this.page, '/scaler-risk-assessments');
    await expect(this.assessmentIdInput).toBeVisible({ timeout: 30000 });
  }

  /** Advance to the next page of results via the Carbon Pagination "Next page" control (scoped to the
   *  results column so it never collides with the filter form's own controls), and wait for the search it
   *  causes: the next page is fetched from the server. Returns that request's URL. */
  async gotoNextPage(): Promise<URL> {
    return this.waitForSearch(() => this.results.getByRole('button', { name: 'Next page' }).click());
  }

  /** The results' columns by header label (or legacy row key), mapped to their `ScalerRiskAssessmentSortColumn`. */
  private static readonly SORT_COLUMN: Record<string, string> = {
    'assessment id': 'ASSESSMENT_ID',
    'rating / max rating': 'RATING',
    ratingmaxrating: 'RATING',
    'responses / questions': 'RESPONSES',
    responsesquestions: 'RESPONSES',
    level: 'LEVEL',
    range: 'RANGE',
    'ver.': 'VERSION',
    version: 'VERSION',
    'licence #': 'LICENCE_NUMBER',
    scalerlicenceno: 'LICENCE_NUMBER',
    'scaler (client / loc)': 'SCALER_CLIENT',
    scalerclientloc: 'SCALER_CLIENT',
    'reg / dist': 'REG_DIST',
    orgunitname: 'REG_DIST',
    'client name': 'CLIENT_NAME',
    clientname: 'CLIENT_NAME',
  };

  private static sortColumn(labelOrKey: string): string {
    const column = ScalerRiskAssessmentSearchPage.SORT_COLUMN[labelOrKey.toLowerCase()];
    if (!column) {
      throw new Error(`Unknown scaler-risk-assessment-search column "${labelOrKey}".`);
    }
    return column;
  }

  /** A sortable header's button, by its column label (e.g. "Level"). */
  sortHeader(label: string): Locator {
    return this.results.getByTestId(`${TEST_ID}-sort-${ScalerRiskAssessmentSearchPage.sortColumn(label)}`);
  }

  /**
   * A sortable header's cell, which carries `aria-sort` (`ascending` / `descending` / `none`). Found from
   * its button rather than by name: sorted by several columns, a header's name gains ", sort 2 of 3".
   */
  sortHeaderCell(label: string): Locator {
    return this.sortHeader(label).locator('xpath=ancestor::th[1]');
  }

  /**
   * Click a header and wait for the search it causes: the sort is done on the server, so every header
   * click is a new search. Returns that request's URL, so a step can assert the `sortBy` / `sortDirection`
   * it carried.
   */
  async clickSortHeader(label: string): Promise<URL> {
    return this.waitForSearch(() => this.sortHeader(label).click());
  }

  /** Click "Clear sort" and wait for the default-order search it causes; returns its URL. */
  async clickClearSort(): Promise<URL> {
    return this.waitForSearch(() => this.clearSortButton.click());
  }

  private async waitForSearch(action: () => Promise<void>): Promise<URL> {
    const [response] = await Promise.all([
      this.page.waitForResponse((r) => r.url().includes(SEARCH_PATH) && r.request().method() === 'GET'),
      action(),
    ]);
    return new URL(response.url());
  }

  /** Rendered Assessment IDs in row order (trimmed) — snapshot for a sort-order assertion. */
  async assessmentIdOrder(): Promise<string[]> {
    return (await this.assessmentIdCells.allTextContents()).map((t) => t.trim());
  }

  /** Fault injection (same page.route + route.fulfill pattern as steps/chk/verify.steps.ts): force the
   *  SEARCH endpoint to 500 so the "Search failed" notification path is exercised. Register after load. */
  async failSearchWith500(): Promise<void> {
    await this.page.route('**/api/scaler-risk-assessments/search*', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL_SERVER_ERROR', message: 'Simulated search failure.' }),
      }),
    );
  }

  /** Fault injection: force the static-LOV endpoint (both dropdowns load through it) to 500 so the
   *  "Could not load dropdown options" notification path is exercised. Register BEFORE navigating, since
   *  the LOVs fetch on mount. */
  async failDropdownOptionsWith500(): Promise<void> {
    await this.page.route('**/api/static-lov*', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL_SERVER_ERROR', message: 'Simulated LOV failure.' }),
      }),
    );
  }

  /** The results-table Assessment ID cell link for an id (scoped to the results column). */
  assessmentLink(id: string): Locator {
    return this.results.getByRole('link', { name: id, exact: true });
  }

  /** A results-table cell by column (header label or row key, e.g. "clientName") containing text. */
  cell(key: string, text: string): Locator {
    return this.results.locator(`.${CELL_PREFIX}${ScalerRiskAssessmentSearchPage.sortColumn(key)}`, { hasText: text });
  }

  columnHeader(name: string): Locator {
    return this.results.getByRole('columnheader', { name, exact: true });
  }
}
