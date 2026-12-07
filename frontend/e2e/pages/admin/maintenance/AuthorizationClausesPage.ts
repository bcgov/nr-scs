import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../../common/authNav';

/**
 * Page Object for Maintain Authorization Clauses (route: /maintenance/authorization-clauses).
 *
 * Single route: list + Carbon Modal (create/edit/view; `AuthorizationClausesAdminPage` +
 * `AuthorizationClausesModal`) + the shared ConfirmDeleteModal. Record key is COMPOSITE
 * (scaleMethodTypeCode + server-generated scaleMethodAuthClauseId). The main modal and the
 * ConfirmDeleteModal carry identical classes, so they are told apart by the confirm modal's unique body
 * text (as on the Exam/Upgrades screen).
 */

/** Visible label -> create/edit form element id (AuthorizationClausesModal.tsx). */
export const AUTH_CLAUSE_FIELD_IDS: Record<string, string> = {
  'Scale Method': '#clause-type',
  'Effective Date': '#clause-effective-date',
  'Expiry Date': '#clause-expiry-date',
  Clause: '#clause-text',
};

export class AuthorizationClausesPage {
  readonly page: Page;

  readonly heading: Locator;
  readonly addButton: Locator;

  readonly modal: Locator;
  readonly saveButton: Locator;
  readonly resetButton: Locator;
  readonly backButton: Locator;
  readonly editButton: Locator;
  /** The view dialog's Delete — which no longer exists: Delete is a row action. Kept for absence checks. */
  readonly dialogDeleteButton: Locator;

  readonly confirmDeleteModal: Locator;
  readonly confirmDeleteButton: Locator;
  readonly cancelDeleteButton: Locator;

  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Maintain Authorization Clauses' });
    this.addButton = page.getByRole('button', { name: 'Add Authorization Clause', exact: true });
    this.errorBanner = page.locator('.cds--inline-notification--error');

    // The page's main modal carries its entity class (`authz-clauses__modal`) while the shared
    // ConfirmDeleteModal carries `data-testid="confirm-delete-dialog"` — so each locator matches exactly one
    // modal even when both are open at once (view + delete-confirm).
    this.modal = page.locator('.cds--modal.authz-clauses__modal');
    this.confirmDeleteModal = page.getByTestId('confirm-delete-dialog');

    this.saveButton = this.modal.getByRole('button', { name: /^(Add|Save|Saving…)$/ });
    this.resetButton = this.modal.getByRole('button', { name: 'Reset', exact: true });
    this.backButton = this.modal.getByRole('button', { name: 'Cancel', exact: true });
    this.editButton = this.modal.getByRole('button', { name: 'Edit Clause', exact: true });

    this.dialogDeleteButton = this.modal.getByTestId('maintenance-dialog-delete');

    this.confirmDeleteButton = this.confirmDeleteModal.getByRole('button', { name: 'danger Delete', exact: true });
    this.cancelDeleteButton = this.confirmDeleteModal.getByRole('button', { name: 'Cancel', exact: true });
  }

  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/maintenance/authorization-clauses');
    await expect(this.heading).toBeVisible();
  }

  async openCreate(): Promise<void> {
    await this.addButton.click();
    await expect(this.modal.getByText('Maintain Authorization Clauses - Create')).toBeVisible();
  }

  /** Click a clause's # link in the list to open its View modal (by server-assigned clause id). */
  async openView(clauseId: string): Promise<void> {
    const row = await this.revealRow(clauseId);
    await row.getByRole('button', { name: clauseId, exact: true }).click();
    await expect(this.modal.getByText('Authorization Clause Detail')).toBeVisible();
  }

  /** The list row whose record link reads `name` — its Actions column holds the row's Edit and Delete. */
  rowFor(name: string): Locator {
    return this.page.getByRole('row').filter({ has: this.page.getByRole('button', { name, exact: true }) });
  }

  /** Wait for the clause's row to be listed and return it. */
  private async revealRow(clauseId: string): Promise<Locator> {
    await expect(this.page.getByRole('button', { name: clauseId, exact: true })).toBeVisible({ timeout: 20_000 });
    return this.rowFor(clauseId);
  }

  /** Open the record straight into its edit form from its list row's Edit (no view in between). */
  async openEditFromRow(clauseId: string): Promise<void> {
    const row = await this.revealRow(clauseId);
    await row.getByTestId('maintenance-row-edit').click();
    await expect(this.modal.getByText('Maintain Authorization Clauses - Edit')).toBeVisible();
  }

  /** Open the shared delete confirmation from the record's list row (Delete is not in the dialog). */
  async openDeleteConfirmFromRow(clauseId: string): Promise<void> {
    const row = await this.revealRow(clauseId);
    await row.getByTestId('maintenance-row-delete').click();
    await expect(this.confirmDeleteModal.getByText('Are you sure you want to delete this record?')).toBeVisible();
  }

  async openEdit(): Promise<void> {
    await this.editButton.click();
    await expect(this.modal.getByText('Maintain Authorization Clauses - Edit')).toBeVisible();
  }

  fieldId(label: string): string {
    const id = AUTH_CLAUSE_FIELD_IDS[label];
    if (!id) throw new Error(`Unknown Authorization Clause field: "${label}". Add it to AUTH_CLAUSE_FIELD_IDS.`);
    return id;
  }

  /** Fill the Clause textarea by visible label. */
  async fillField(label: string, value: string): Promise<void> {
    await this.page.locator(this.fieldId(label)).fill(value);
  }

  /** Select the Scale Method native <Select> by its method-code option value (''-clears it). */
  async selectScaleMethod(code: string): Promise<void> {
    await this.page.selectOption(this.fieldId('Scale Method'), code);
  }

  /**
   * Set a Carbon date-picker field, then dismiss the calendar via an outside click on the modal header
   * (the open calendar otherwise overlays and intercepts the Save click). NOT Escape — Carbon Modal
   * captures Escape globally and would close the whole modal.
   */
  async setDate(label: 'Effective Date' | 'Expiry Date', value: string): Promise<void> {
    const input = this.page.locator(this.fieldId(label));
    await input.click();
    await input.fill(value);
    await this.modal.locator('.cds--modal-header').click();
  }

  async save(): Promise<void> {
    await this.saveButton.click();
  }

  async reset(): Promise<void> {
    await this.resetButton.click();
  }

  async back(): Promise<void> {
    await this.backButton.click();
  }

  async confirmDelete(): Promise<void> {
    await this.confirmDeleteButton.click();
  }

  async cancelDelete(): Promise<void> {
    await this.cancelDeleteButton.click();
  }

  /** Read the server-assigned Clause # from the view (forwarded to on create success). */
  async readCreatedClauseId(): Promise<string> {
    const field = this.page.locator('#view-clause-id');
    // A ReadOnlyField: its text, once it holds a number rather than the empty field's "—".
    await expect(field).not.toHaveText(/^\s*—?\s*$/, { timeout: 10_000 });
    return ((await field.textContent()) ?? '').trim();
  }

  /**
   * Assert a read-only view field's value. The view shows each value as a ReadOnlyField (text, not an
   * input), and an empty one as "—".
   */
  async expectViewValue(id: string, value: string): Promise<void> {
    await expect(this.page.locator(id)).toHaveText(value === '' ? '—' : value);
  }

  async expectModalClosed(): Promise<void> {
    await expect(this.modal).toBeHidden();
  }
}
