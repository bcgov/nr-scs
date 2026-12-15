import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../common/authNav';

/**
 * Page Object for the re-grounded Scaler Search screen — legacy `.scalerSearch` (P005) +
 * `.scalerSearchResults` (P006). Like Client Search, the new app (`/scalers`, pages/Queries/Scalers)
 * collapses the two legacy screens into ONE page (form + results together), so there is NO "Back"
 * button. One extra new-app behaviour differs from the legacy spec and is logged as a divergence:
 *  - a single-result search does NOT auto-forward to the scaler summary (it lists the 1 row).
 * The "OR enter check scale #" branch matches legacy: it looks the number up first, opens
 * /check-scales/view/{id} on a match, and otherwise shows a field error on the form.
 *
 * SCOPING NOTE: the "Scaler (Client / Loc)" field embeds a `ClientLocSearch`, which renders its own
 * "Search"/"Reset" buttons AND a (hidden) client-search picker modal that ALSO contains the text
 * "Choose your search parameters." and a Table. So generic `getByRole('button', {name:'Search'})` /
 * `getByText('Choose your search parameters.')` are AMBIGUOUS here. Every locator below is therefore
 * scoped to the scaler page's own regions — the action row `.scaler-search__actions` and the results
 * column `.scaler-search-results` — or to an id unique to this form (`#scalerLicenceNo`).
 *
 * Read-only entry point — searches never mutate, so pinned real records are shared safely in parallel.
 */
export class ScalerSearchPage {
  readonly page: Page;
  readonly licenceInput: Locator;
  readonly searchButton: Locator;
  readonly resetButton: Locator;
  readonly checkScaleInput: Locator;
  readonly checkScaleError: Locator;
  readonly createScalerButton: Locator;
  readonly results: Locator;
  readonly resultsTotal: Locator;
  readonly noResults: Locator;
  readonly clientLocLabel: Locator;
  readonly clientInput: Locator;

  private static readonly FIELD_ID: Record<string, string> = {
    licence: 'scalerLicenceNo',
    'last name': 'clientName',
    'first name': 'legalFirstName',
  };

  constructor(page: Page) {
    this.page = page;
    const actions = page.locator('.scaler-search__actions');
    this.results = page.locator('.scaler-search-results');
    this.licenceInput = page.locator('#scalerLicenceNo');
    this.searchButton = actions.getByRole('button', { name: 'Search' });
    // Laid out as Client Search / nr-cbr (2026-12-01): "Clear" rather than Reset, and the check scale #
    // is a field of the form rather than an accordion panel.
    this.resetButton = actions.getByRole('button', { name: 'Clear' });
    // The check-scale accordion + Create Scaler button exist ONLY on the standalone scaler page.
    this.checkScaleInput = page.locator('#checkScaleIdDisplay');
    // Carbon renders a TextInput's invalidText as `#<id>-error-msg`.
    this.checkScaleError = page.locator('#checkScaleIdDisplay-error-msg');
    // Beside the page title (2026-12-01; was under the results), shown before any search.
    this.createScalerButton = page.locator('.page-title-actions').getByRole('button', { name: 'Create Scaler' });
    // nr-cbr's results table: the TableContainer title "Scalers — N matches", and a "No scalers found." row.
    this.resultsTotal = this.results.locator('.cds--data-table-header__title');
    this.noResults = this.results.getByText('No scalers found.', { exact: true });
    // The "Scaler (Client)" field (2026-12-02): nr-cbr's type-ahead (`ClientCombo`, #scalerClient) for
    // internal users; for client-restricted ones, read-only text (LockedClientField) under the same id. It replaced
    // `ClientLocSearch` (a Client # box, a read-only "/ 00" box and a Search button opening the client
    // picker). Scoped to the field's column all the same.
    const clientLoc = page.locator('.scaler-search__client-loc');
    this.clientLocLabel = clientLoc.locator('label.cds--label').first();
    this.clientInput = clientLoc.locator('#scalerClient');
  }

  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/scalers');
    // #scalerLicenceNo is unique to this form (the embedded client picker modal has no such field).
    await expect(this.licenceInput).toBeVisible({ timeout: 30000 });
    await expect(this.searchButton).toBeVisible({ timeout: 30000 });
  }

  private fieldInput(fieldLabel: string): Locator {
    const id = ScalerSearchPage.FIELD_ID[fieldLabel];
    if (!id) throw new Error(`Unknown scaler-search field "${fieldLabel}" (expected one of ${Object.keys(ScalerSearchPage.FIELD_ID).join(', ')}).`);
    return this.page.locator(`#${id}`);
  }

  async fill(fieldLabel: string, value: string): Promise<void> {
    await this.fieldInput(fieldLabel).fill(value);
  }

  /**
   * Delete a scaler from its result row (nr-cbr's Site Search): search for its licence #, press the row's
   * danger--ghost Delete, and confirm the dialog's danger "Delete".
   */
  async deleteFromResults(licenceNo: string): Promise<void> {
    await this.licenceInput.fill(licenceNo);
    await this.clickSearch();
    const rowDelete = this.page.getByTestId(`scaler-delete-${licenceNo}`);
    await expect(rowDelete).toBeVisible({ timeout: 30000 });
    await rowDelete.click();
    const dialog = this.page.getByTestId('scaler-delete-dialog');
    await expect(dialog).toBeVisible();
    // nr-cbr's Site Search delete wording.
    await expect(
      dialog.getByText(`Are you sure you would like to delete scaler ${licenceNo}? This cannot be undone.`),
    ).toBeVisible();
    // Carbon prefixes a danger button's name with a visually hidden "danger".
    await dialog.getByRole('button', { name: /Delete$/ }).click();
    await expect(dialog).toBeHidden();
  }

  async clickSearch(): Promise<void> {
    await this.searchButton.click();
  }

  async clickReset(): Promise<void> {
    await this.resetButton.click();
  }

  /**
   * The check scale # used to sit in its own "OR enter check scale #" accordion panel; it is a field of
   * the form now, used whenever it is filled in. Kept so the step reads the same: wait for the field.
   */
  async enterCheckScaleMode(): Promise<void> {
    await expect(this.checkScaleInput).toBeVisible();
  }

  async fillCheckScale(value: string): Promise<void> {
    await this.checkScaleInput.fill(value);
  }

  /** The results-table Licence # cell link for a licence (scoped to the scaler results column). */
  licenceLink(licence: string): Locator {
    return this.results.getByRole('link', { name: licence, exact: true });
  }

  /** A scaler results-table cell by column key containing text (scoped to the scaler results column). */
  cell(key: string, text: string): Locator {
    // Cells carry their sort column (nr-cbr's results table); map the old field keys onto them.
    const column: Record<string, string> = {
      scalerLicenceNo: 'LICENCE',
      orgUnitName: 'REG_DIST',
      clientName: 'LAST_NAME',
      legalFirstName: 'FIRST_NAME',
      legalMiddleName: 'MIDDLE_NAME',
      licenceType: 'LICENCE_TYPE',
      scalerClientLoc: 'SCALER_CLIENT_LOC',
    };
    return this.results.locator(`.scaler-search__cell-${column[key] ?? key}`, { hasText: text });
  }

  columnHeader(name: string): Locator {
    // Sortable headers carry Carbon's "Click to sort…" description in the cell; the cell is named by
    // its label alone (the description is aria-hidden), so find it by role.
    return this.results.getByRole('columnheader', { name, exact: true });
  }

  /**
   * Assert the scaler client field is rendered with the given label as an editable type-ahead (Carbon
   * combobox), where a client number, name or city can be entered.
   */
  async expectClientLocFieldEditable(label: string): Promise<void> {
    await expect(this.clientLocLabel).toContainText(label);
    await expect(this.clientInput).toBeVisible();
    await expect(this.clientInput).toBeEditable();
    await expect(this.clientInput).toHaveAttribute('role', 'combobox');
  }
}
