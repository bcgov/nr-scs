import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate, setModalDateField } from '../common/authNav';

/**
 * Page object for the Scaler → Exams / Upgrades tab and its create/edit dialog (UC-SCL-007 / UC-SCL-008).
 * The tab (ExamUpgradesTab.tsx) lists a scaler's training rows; "Add Exam / Upgrade" opens the "Add Exam /
 * Upgrade" dialog (Cancel / Add → POST /api/scalers/{no}/exams), and a row's "Edit" opens the SAME dialog as
 * "Edit Exam / Upgrade" (type a read-only value, only the completion date editable; Cancel / Save → PUT
 * .../exams/{typeId}). The dialogs are nr-cbr's: no Back / Reset (Cancel then Edit again re-seeds the form).
 * They are mounted only while open.
 *
 * Create- and edit-mode selectors scope to their respective dialog heading so they never cross; the list
 * table is scoped to THIS tab's panel so a sibling tab's table can't be mistaken for it.
 */
export class ScalerExamsPage {
  readonly page: Page;
  readonly examsTab: Locator;
  readonly addButton: Locator;
  readonly panel: Locator;
  readonly filter: Locator;
  readonly table: Locator;
  readonly modal: Locator;
  readonly typeSelect: Locator;
  readonly completionDateInput: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  // Delete-confirm modal (UC-SCL-009) + its actions.
  readonly deleteConfirmModal: Locator;
  readonly confirmDeleteButton: Locator;
  readonly cancelDeleteButton: Locator;
  // Edit-mode (UC-SCL-008): the SAME dialog is headed "Edit Exam / Upgrade", so these scope to that heading
  // — never "Add …" (substring filters don't cross). The type is a read-only value; only the date is editable.
  readonly editModal: Locator;
  readonly editCompletionDateInput: Locator;
  readonly editSaveButton: Locator;
  readonly editCancelButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.examsTab = page.getByRole('tab', { name: 'Exams / Upgrades' });
    this.addButton = page.getByRole('button', { name: 'Add Exam / Upgrade' });
    // The Exams/Upgrades tab panel. All scaler tabs share `.scs__tab-view__panel` and render at once, so
    // disambiguate by the exam-only Filter Select id — the table + rows then resolve to THIS tab.
    this.panel = page
      .locator('.scs__tab-view__panel')
      .filter({ has: page.locator('#exam-class-code-filter') });
    this.filter = page.locator('#exam-class-code-filter');
    this.table = this.panel.getByRole('table');
    // The create dialog, scoped by its heading (the page's "Add Exam / Upgrade" button is outside any
    // .cds--modal). The dialog is unmounted when closed, so expectModalClosed asserts toBeHidden.
    this.modal = page.locator('.cds--modal').filter({ hasText: 'Add Exam / Upgrade' });
    this.typeSelect = this.modal.locator('#exam-training-type');
    this.completionDateInput = this.modal.locator('#exam-completion-date');
    this.saveButton = this.modal.getByRole('button', { name: 'Add', exact: true });
    this.cancelButton = this.modal.getByRole('button', { name: 'Cancel', exact: true });
    // Per-row Edit/Delete are built row-scoped in openEditForRow/deleteRow (via rowByText), so no page-level
    // .first() locators are kept here — a bare .first() would silently target the wrong row.
    // Delete-confirm dialog (CNF-001): "Are you sure you want to delete this record?", Cancel / Delete. Only the
    // open one is mounted; the visible filter is kept as a guard.
    this.deleteConfirmModal = page
      .locator('.cds--modal')
      .filter({ hasText: 'Are you sure you want to delete this record?' })
      .filter({ visible: true });
    // Not exact: Carbon renders a danger button's accessible name as "danger Delete".
    this.confirmDeleteButton = this.deleteConfirmModal.getByRole('button', { name: 'Delete' });
    this.cancelDeleteButton = this.deleteConfirmModal.getByRole('button', { name: 'Cancel' });
    // Edit dialog (UC-SCL-008) — distinct from this.modal by heading; buttons + date input scoped to it.
    this.editModal = page.locator('.cds--modal').filter({ hasText: 'Edit Exam / Upgrade' });
    this.editCompletionDateInput = this.editModal.locator('#exam-completion-date');
    this.editSaveButton = this.editModal.getByRole('button', { name: 'Save', exact: true });
    this.editCancelButton = this.editModal.getByRole('button', { name: 'Cancel', exact: true });
  }

  /** Log in (mock IDIR) then client-side navigate to the scaler view and open the Exams / Upgrades tab. */
  async gotoExams(licenceNo: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, `/scalers/view/${licenceNo}`);
    await this.examsTab.click();
    // Readiness: Add Exam / Upgrade proves the tab + its LOVs loaded (it's disabled until then).
    await expect(this.addButton).toBeEnabled();
  }

  async openCreate(): Promise<void> {
    await this.addButton.click();
    await expect(this.typeSelect).toBeVisible();
  }

  async selectType(label: string): Promise<void> {
    await this.typeSelect.selectOption({ label });
  }

  /** Commit a value into the CREATE modal's "Completed By" DatePicker (modal-safe: blur-commit, no Escape). */
  async setCompletionDate(value: string): Promise<void> {
    await setModalDateField(this.completionDateInput, value);
  }

  async saveRecord(): Promise<void> {
    await this.saveButton.click();
  }

  /** Leave the create dialog without saving (Cancel). */
  async cancel(): Promise<void> {
    await this.cancelButton.click();
  }

  // --- edit mode (UC-SCL-008) -----------------------------------------------------------------------
  /** Open the edit dialog for the row matching a cell text: click its ghost "Edit" (exact), await the dialog. */
  async openEditForRow(rowText: string): Promise<void> {
    await this.rowByText(rowText).getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(this.editModal).toBeVisible();
  }

  /** Change the edit modal's completion date (same modal-safe recipe as create). */
  async setEditCompletionDate(value: string): Promise<void> {
    await setModalDateField(this.editCompletionDateInput, value);
  }

  /** Clear the edit modal's completion date (focus → clear → blur), so a save persists null. */
  async clearCompletionDate(): Promise<void> {
    await setModalDateField(this.editCompletionDateInput, '');
  }

  /** The current value of the edit modal's completion-date input (Y-m-d, or '' when cleared). */
  async editCompletionDateValue(): Promise<string> {
    return this.editCompletionDateInput.inputValue();
  }

  async saveEdit(): Promise<void> {
    await this.editSaveButton.click();
  }

  /** Leave the edit dialog without saving (Cancel — closeEditor, no request). */
  async cancelEdit(): Promise<void> {
    await this.editCancelButton.click();
  }

  async expectEditModalOpen(): Promise<void> {
    await expect(this.editModal).toBeVisible();
  }
  async expectEditModalClosed(): Promise<void> {
    await expect(this.editModal).toBeHidden();
  }

  // --- delete (UC-SCL-009) --------------------------------------------------------------------------
  /** Click a row's Delete (danger--ghost "danger Delete", matched non-exact), opening the confirm modal. */
  async deleteRow(rowText: string): Promise<void> {
    await this.rowByText(rowText).getByRole('button', { name: 'Delete' }).click();
    await expect(this.deleteConfirmModal).toBeVisible();
  }
  async confirmDelete(): Promise<void> {
    await this.confirmDeleteButton.click();
  }
  async cancelDelete(): Promise<void> {
    await this.cancelDeleteButton.click();
  }
  async expectDeleteConfirmOpen(): Promise<void> {
    await expect(this.deleteConfirmModal).toBeVisible();
  }
  async expectDeleteConfirmClosed(): Promise<void> {
    await expect(this.deleteConfirmModal).toBeHidden();
  }

  /** Select a class filter by its option label ("All" / "Exam" / "Upgrade"). Filters the list client-side. */
  async selectFilter(label: string): Promise<void> {
    await this.filter.selectOption({ label });
  }

  // --- list helpers ---------------------------------------------------------------------------------
  /** All data rows currently rendered in the list (0 when the empty-state is shown instead of the table). */
  dataRows(): Locator {
    return this.table.locator('tbody tr');
  }

  /** A list row identified by any cell text — e.g. its Type-column training-type description. */
  rowByText(text: string): Locator {
    return this.table.locator('tbody tr').filter({ hasText: text });
  }

  /** The Completion Date cell (3rd column: Type / Description / Completion Date / Actions) of a named row. */
  completionDateCell(text: string): Locator {
    return this.rowByText(text).locator('td').nth(2);
  }

  /** The empty-state message shown when a scaler has no training rows. */
  emptyMessage(): Locator {
    return this.page.getByText('No exams / upgrades found for this scaler.');
  }

  /** The create-modal error text (exact) — used for both the client required error and a surfaced server error. */
  /** The save-failure banner's text (an API rejection, e.g. the duplicate-key 400). */
  errorText(message: string): Locator {
    return this.modal.getByText(message, { exact: true }).first();
  }

  /**
   * A client-side validation failure: the message under its field (Carbon's `.cds--form-requirement`), and
   * no error banner in the dialog — the banner is kept for a failed save from the API.
   */
  async expectFieldError(message: string): Promise<void> {
    await expect(
      this.modal.locator('.cds--form-requirement').filter({ hasText: message }).first(),
    ).toBeVisible();
    await expect(this.modal.locator('.cds--inline-notification--error')).toHaveCount(0);
  }

  async expectModalOpen(): Promise<void> {
    await expect(this.modal).toBeVisible();
  }
  async expectModalClosed(): Promise<void> {
    await expect(this.modal).toBeHidden();
  }
}
