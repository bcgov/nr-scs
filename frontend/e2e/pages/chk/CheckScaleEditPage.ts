import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../common/authNav';
import { fieldError as checkScaleFieldError } from '../common/carbonHelpers';
import {
  CHECK_SCALE_OUTCOME_FIELD_IDS,
  CHECK_SCALE_SELECT_FIELDS,
} from './checkScaleDetailShared';

/**
 * Page Object for the DETAIL Check Scale edit (UC-CHK-002) — nr-cbr's edit in place on the view.
 *
 * The check scale is edited where it is shown: on /check-scales/view/{id}, "Edit Check Scale" in the
 * page's title bar turns the details and comparison cards into one form
 * (`data-testid="check-scale-edit-form"`, CheckScaleForm in `edit` mode — the same six editable outcome
 * fields as the create step-2 preview); while it is open the title bar (`.page-title-actions`) shows only
 * Cancel / Save changes. Save
 * PUTs /api/check-scales/{id} and returns to the record's values; Cancel drops what was typed. The old
 * /check-scales/edit/{id} route still opens the view with the edit already open (leaving the edit then
 * returns the address to /check-scales/view/{id}), which is how `goto` lands in the editor. Legacy Reset
 * is Cancel followed by Edit again (`reset`). Selectors + the error locator are shared with the create
 * page via checkScaleDetailShared.ts (reuse over dup).
 */
export class CheckScaleEditPage {
  readonly page: Page;
  /** The in-place form; every field is scoped to it (its Cancel / Save changes are the title bar's). */
  readonly form: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  /** The title bar's Edit, shown again once the edit ends. */
  readonly editButton: Locator;
  /** The "Save failed" notification: an API failure only (client-side validation shows under the fields). */
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.form = page.getByTestId('check-scale-edit-form');
    const titleActions = page.locator('.page-title-actions');
    this.saveButton = titleActions.getByRole('button', { name: 'Save changes', exact: true });
    this.cancelButton = titleActions.getByRole('button', { name: 'Cancel', exact: true });
    this.editButton = titleActions.getByRole('button', { name: 'Edit Check Scale', exact: true });
    this.errorBanner = page.locator('.cds--inline-notification--error');
  }

  private async navigate(id: string): Promise<void> {
    // Mock auth is in-memory: log in on /dashboard, then CLIENT-SIDE navigate (a full goto reloads the
    // app and drops the session).
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, `/check-scales/edit/${id}`);
  }

  /**
   * Open an existing record with its edit in place open (through the edit route); waits until the record
   * has loaded and the form shows (Save changes present).
   */
  async goto(id: string): Promise<void> {
    await this.navigate(id);
    await expect(this.page.getByRole('heading', { level: 1, name: `Check Scale ${id}` })).toBeVisible();
    await expect(this.form).toBeVisible({ timeout: 30_000 });
    await expect(this.saveButton).toBeVisible();
  }

  /** Open the edit route for a bad/missing id — the page renders its error state, not the form. */
  async gotoExpectingError(id: string): Promise<void> {
    await this.navigate(id);
  }

  field(label: string): Locator {
    const id = CHECK_SCALE_OUTCOME_FIELD_IDS[label];
    if (!id) throw new Error(`Unknown Check Scale edit field: "${label}".`);
    return this.form.locator(id);
  }

  /** Set an outcome field (select or text) by label; '' clears a select. */
  async setField(label: string, value: string): Promise<void> {
    const id = CHECK_SCALE_OUTCOME_FIELD_IDS[label];
    if (!id) throw new Error(`Unknown Check Scale edit field: "${label}".`);
    if (CHECK_SCALE_SELECT_FIELDS.has(label)) await this.form.locator(id).selectOption(value);
    else await this.form.locator(id).fill(value);
  }

  /** Current value of an outcome field (works for both <select> and text/textarea). */
  async readField(label: string): Promise<string> {
    return this.field(label).inputValue();
  }

  async save(): Promise<void> {
    await this.saveButton.click();
  }

  /** Drop what was typed and return to the record's values. */
  async cancel(): Promise<void> {
    await this.cancelButton.click();
    await expect(this.form).toBeHidden();
  }

  /** Open the edit in place from the record's values ("Edit Check Scale"). */
  async openEdit(): Promise<void> {
    await this.editButton.click();
    await expect(this.form).toBeVisible();
  }

  /** Legacy Reset: Cancel, then Edit again — the form re-seeds from the saved record. */
  async reset(): Promise<void> {
    await this.cancel();
    await this.openEdit();
  }

  fieldError(label: string): Locator {
    const id = CHECK_SCALE_OUTCOME_FIELD_IDS[label];
    if (!id) throw new Error(`Unknown Check Scale edit field: "${label}".`);
    return checkScaleFieldError(this.page, id);
  }
}
