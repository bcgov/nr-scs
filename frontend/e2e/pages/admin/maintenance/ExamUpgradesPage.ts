import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../../common/authNav';

/**
 * Page Object for Maintain Exams / Upgrades (route: /maintenance/exam-upgrades).
 *
 * Single route: list + Carbon Modal (create/edit/view; `ExamUpgradesAdminPage` + `ExamUpgradesModal`) +
 * the shared ConfirmDeleteModal. Record key is COMPOSITE (Type class code + server-generated typeId).
 * The main modal and the ConfirmDeleteModal are told apart by their test ids (`maintenance-dialog`,
 * `confirm-delete-dialog`).
 */

/** Visible label -> create/edit form element id (ExamUpgradesModal.tsx). */
export const EXAM_UPGRADE_FIELD_IDS: Record<string, string> = {
  Type: '#exam-upgrade-type',
  'Licence Accredit?': '#exam-upgrade-licence-accredit',
  'Effective Date': '#exam-upgrade-effective-date',
  'Expiry Date': '#exam-upgrade-expiry-date',
  Description: '#exam-upgrade-description',
};

export class ExamUpgradesPage {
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
    this.heading = page.getByRole('heading', { name: 'Maintain Exams / Upgrades' });
    this.addButton = page.getByRole('button', { name: 'Add Exam / Upgrade', exact: true });
    this.errorBanner = page.locator('.cds--inline-notification--error');

    // The main modal and the shared ConfirmDeleteModal each carry their own test id, so neither locator
    // matches two modals at once.
    this.modal = page.getByTestId('maintenance-dialog');
    this.confirmDeleteModal = page.getByTestId('confirm-delete-dialog');

    this.saveButton = this.modal.getByRole('button', { name: /^(Add|Save|Saving…)$/ });
    this.resetButton = this.modal.getByRole('button', { name: 'Reset', exact: true });
    this.backButton = this.modal.getByRole('button', { name: 'Cancel', exact: true });
    this.editButton = this.modal.getByRole('button', { name: 'Edit Record', exact: true });

    this.dialogDeleteButton = this.modal.getByTestId('maintenance-dialog-delete');

    this.confirmDeleteButton = this.confirmDeleteModal.getByRole('button', { name: 'danger Delete', exact: true });
    this.cancelDeleteButton = this.confirmDeleteModal.getByRole('button', { name: 'Cancel', exact: true });
  }

  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/maintenance/exam-upgrades');
    await expect(this.heading).toBeVisible();
  }

  async openCreate(): Promise<void> {
    await this.addButton.click();
    await expect(this.modal.getByText('Maintain Exams / Upgrades - Create')).toBeVisible();
  }

  /** Click an exam/upgrade's # link in the list to open its View modal (by server-assigned typeId).
   *  Bumps the pager to 50/page first so the whole (small) list fits on one page and the seeded row —
   *  whose server-generated typeId sorts last — is reachable regardless of default paging. The pager wait
   *  doubles as a "list finished loading" signal, so a cold first run doesn't race the click. */
  async openView(typeId: string): Promise<void> {
    const row = await this.revealRow(typeId);
    await row.getByRole('button', { name: typeId, exact: true }).click();
    await expect(this.modal.getByText('Exam / Upgrade Detail')).toBeVisible();
  }

  /** The list row whose record link reads `name` — its Actions column holds the row's Edit and Delete. */
  rowFor(name: string): Locator {
    return this.page.getByRole('row').filter({ has: this.page.getByRole('button', { name, exact: true }) });
  }

  /** Bring the exam/upgrade's row onto the visible page of the list (see `openView`) and return it. */
  private async revealRow(typeId: string): Promise<Locator> {
    await this.setItemsPerPage(50);
    const link = this.page.getByRole('button', { name: typeId, exact: true });
    await expect(link).toBeVisible({ timeout: 20_000 });
    return this.rowFor(typeId);
  }

  /** Open the record straight into its edit form from its list row's Edit (no view in between). */
  async openEditFromRow(typeId: string): Promise<void> {
    const row = await this.revealRow(typeId);
    await row.getByTestId('maintenance-row-edit').click();
    await expect(this.modal.getByText('Maintain Exams / Upgrades - Edit')).toBeVisible();
  }

  /** Open the shared delete confirmation from the record's list row (Delete is not in the dialog). */
  async openDeleteConfirmFromRow(typeId: string): Promise<void> {
    const row = await this.revealRow(typeId);
    await row.getByTestId('maintenance-row-delete').click();
    await expect(this.confirmDeleteModal.getByText('Are you sure you want to delete this record?')).toBeVisible();
  }

  /** Bump the list pager to `n` items/page. WAITS for the pager first: it only renders once
   *  `TableResource` swaps its loading skeleton for real rows, so selecting before then would silently
   *  no-op (leaving 10/page) and could strand the newest row on a later page. */
  private async setItemsPerPage(n: number): Promise<void> {
    const perPage = this.page.getByLabel('Items per page:');
    await perPage.waitFor({ state: 'visible', timeout: 20_000 });
    await perPage.selectOption(String(n));
  }

  async openEdit(): Promise<void> {
    await this.editButton.click();
    await expect(this.modal.getByText('Maintain Exams / Upgrades - Edit')).toBeVisible();
  }

  fieldId(label: string): string {
    const id = EXAM_UPGRADE_FIELD_IDS[label];
    if (!id) throw new Error(`Unknown Exam/Upgrade field: "${label}". Add it to EXAM_UPGRADE_FIELD_IDS.`);
    return id;
  }

  /** Fill the Description textarea by visible label. */
  async fillField(label: string, value: string): Promise<void> {
    await this.page.locator(this.fieldId(label)).fill(value);
  }

  /** Select the Type native <Select> by its class-code option value (''-clears it). */
  async selectType(classCode: string): Promise<void> {
    await this.page.selectOption(this.fieldId('Type'), classCode);
  }

  /** Select the Licence Accredit? native <Select> by option value ('Y' | 'N' | ''). */
  async selectLicenceAccredit(value: string): Promise<void> {
    await this.page.selectOption(this.fieldId('Licence Accredit?'), value);
  }

  /**
   * Set a Carbon flatpickr date field, then dismiss the calendar via an outside click on the modal header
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

  /** Read the server-assigned Exam / Upgrade # from the view after a create (forwarded to on success). */
  async readCreatedTypeId(): Promise<string> {
    const field = this.page.locator('#view-exam-upgrade-id');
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
