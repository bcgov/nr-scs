import { type Locator, type Page, expect } from '@playwright/test';

import type { SpgRowData } from '../../fixtures/chk/chk-test-data';
import { clientSideNavigate, loginAsMockScsUser, setDateField } from '../common/authNav';
import {
  DATE_FIELD_LABELS,
  SELECT_FIELD_LABELS,
  fieldId,
} from './summaryCheckScaleShared';

/**
 * Page Object for the Summary Check Scale record (route: /summary-check-scales/:id/edit).
 *
 * The page follows nr-cbr's whole-page edit (as the Scaler Authorization record): it opens READ-ONLY,
 * with "Edit Summary Check Scale" and Create Letter in the title bar; Edit turns both cards into the form
 * and the title bar then carries only Cancel and Save changes (Cancel replaced legacy's Back and Reset;
 * both return to the read-only record). The Scaler tab's row Edit opens it already editing
 * (`{ editing: true }` route state); the Check Scale # link opens it to read.
 *
 * Shares the header + SPG field ids and the login/date helpers with the Create page via
 * summaryCheckScaleShared.ts (both screens render the same form components). Adds the update-only
 * surface: the title-bar actions, the SPG add-row + per-row delete, and the Carbon confirmation
 * Modal. There is no Delete Record here any more: the whole record is deleted from its row on the
 * Scaler record's Summary Check Scales tab (ScalerSummaryCheckScalesTabPage).
 *
 * Mock-auth gotcha (see loginAsMockScsUser): a full page.goto() to the protected edit route bounces
 * to /dashboard, so we log in then navigate CLIENT-SIDE (history.pushState + popstate) so the in-memory
 * session survives.
 */
export class SummaryCheckScaleUpdatePage {
  readonly page: Page;
  /** The read-only record's title-bar Edit: turns the page into the form. */
  readonly editButton: Locator;
  /** Title bar, while editing. */
  readonly saveButton: Locator;
  /** Title bar, while editing: drops what was typed and returns to the read-only record. */
  readonly cancelButton: Locator;
  /** The read-only record's panes (absent while editing). */
  readonly view: Locator;
  /** No longer rendered (Delete moved to the scaler tab's row); kept to assert its absence. */
  readonly deleteRecordButton: Locator;
  readonly createLetterButton: Locator;
  readonly addButton: Locator;
  /** The "Action failed" notification: an API failure only (client-side validation shows under the fields). */
  readonly errorBanner: Locator;
  /** Per-row trash buttons in the SPG summary table (iconDescription "Delete row"). */
  readonly rowDeleteButtons: Locator;

  constructor(page: Page) {
    this.page = page;
    this.editButton = page.getByRole('button', { name: 'Edit Summary Check Scale' });
    this.view = page.getByTestId('summary-check-scale-view');
    this.saveButton = page.getByRole('button', { name: 'Save changes' });
    this.cancelButton = page.getByRole('button', { name: 'Cancel', exact: true });
    // Matched by visible text (Carbon prefixes a danger button's accessible name with "danger").
    this.deleteRecordButton = page.getByRole('button', { name: /Delete Record/ });
    this.createLetterButton = page.getByRole('button', { name: 'Create Letter' });
    this.addButton = page.getByRole('button', { name: /^Add$/ });
    this.errorBanner = page.locator('.cds--inline-notification--error');
    this.rowDeleteButtons = page.getByRole('button', { name: /Delete row/ });
  }

  /** Log in, open the record (read-only), then Edit: the form, with Cancel / Save changes in the title bar. */
  async goto(checkScaleId: string): Promise<void> {
    await this.gotoView(checkScaleId);
    await this.edit();
  }

  /** Log in and open the record read-only, as the Check Scale # link does. */
  async gotoView(checkScaleId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await this.openRoute(checkScaleId, {});
  }

  /** Open the record as if reached from a scaler context (its breadcrumb leads back there), then Edit. */
  async gotoWithBackContext(checkScaleId: string, scalerName: string, backTo: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await this.openRoute(checkScaleId, { scalerName, backTo });
    await this.edit();
  }

  /** Open the form again after Cancel / Save (already on the read-only record): the title bar's Edit. */
  async reopen(_checkScaleId: string): Promise<void> {
    await this.edit();
  }

  /** The title bar's "Edit Summary Check Scale"; waits for the form's Save changes. */
  async edit(): Promise<void> {
    await this.editButton.click();
    await expect(this.saveButton).toBeVisible();
  }

  /** The read-only record is showing (no form, Edit in the title bar). */
  async expectViewMode(): Promise<void> {
    await expect(this.editButton).toBeVisible();
    await expect(this.view).toBeVisible();
    await expect(this.saveButton).toHaveCount(0);
  }

  private async openRoute(
    checkScaleId: string,
    state: { scalerName?: string; backTo?: string },
  ): Promise<void> {
    await clientSideNavigate(this.page, `/summary-check-scales/${checkScaleId}/edit`, state);
    await expect(
      this.page.getByRole('heading', { name: `Summary Check Scale ${checkScaleId}` }),
    ).toBeVisible();
    // The heading also renders in the loading-skeleton branch, so wait for the loaded record itself
    // (the title bar's Edit only renders once the record has hydrated) before asserting on it.
    await expect(this.editButton).toBeVisible();
  }

  // --- header + SPG field editing (delegates DOM to the shared field map) ---

  /** Set any header/SPG field by visible label, dispatching to select / date / text as appropriate. */
  async setField(label: string, value: string): Promise<void> {
    const id = fieldId(label);
    if (DATE_FIELD_LABELS.has(label)) {
      await setDateField(this.page, id, value);
    } else if (SELECT_FIELD_LABELS.has(label)) {
      await this.page.selectOption(id, value);
    } else {
      await this.page.locator(id).fill(value);
    }
  }

  /**
   * Clear a field to blank. A dropdown is blanked by choosing its "Select…" placeholder (FormSelect's
   * enabled blank option); a date field routes through setField so flatpickr's onBlur commits it.
   */
  async clearField(label: string): Promise<void> {
    await this.setField(label, '');
  }

  field(label: string): Locator {
    return this.page.locator(fieldId(label));
  }

  async commentValue(): Promise<string> {
    return this.field('Check Scaler Comment').inputValue();
  }

  /** Fill the "Add Species Product Grade" row (species first — it gates/resets Product+Grade). */
  async fillSpgAddRow(row: SpgRowData): Promise<void> {
    await this.page.selectOption(fieldId('Species'), row.species);
    if (row.product) await this.page.selectOption(fieldId('Product'), row.product);
    if (row.grade) await this.page.selectOption(fieldId('Grade'), row.grade);
    await this.page.locator(fieldId('Original Pieces')).fill(row.originalPieces);
    await this.page.locator(fieldId('Check Scale Pieces')).fill(row.checkPieces);
    await this.page.locator(fieldId('Original Net Volume')).fill(row.originalNetVolume);
    await this.page.locator(fieldId('Check Scale Net Volume')).fill(row.checkNetVolume);
    await this.page.locator(fieldId('Original Net Value')).fill(row.originalNetValue);
    await this.page.locator(fieldId('Check Scale Net Value')).fill(row.checkNetValue);
  }

  // --- actions ---

  async save(): Promise<void> {
    await this.saveButton.click();
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click();
  }

  async clickAdd(): Promise<void> {
    await this.addButton.click();
  }

  /** Click the trash icon on the SPG row at the given index, then confirm the modal. */
  async deleteSpgRow(index: number): Promise<void> {
    await this.rowDeleteButtons.nth(index).click();
    await this.confirmModal();
  }

  /**
   * Confirm the Carbon danger Modal. Its primary button is a danger Button, so Carbon surfaces the
   * accessible name as "danger Delete" (not "Delete") — match by substring, scoped to the dialog so it
   * can't collide with the per-row "Delete row" buttons.
   */
  private async confirmModal(): Promise<void> {
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Delete/ }).click();
  }
}
