import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate } from '../common/authNav';

/**
 * Page object for the View Scaler screen (route /scalers/view/{licenceNo}) and its "Scaler Record - Edit"
 * modal — the new app's Update Scaler surface (UC-SCL-003). There is NO separate update route: the Summary
 * tab's "Edit Record" button opens ScalerEditModal, which renders the shared ScalerForm in mode="edit"
 * (components/Form/ScalerForm) and saves with PUT /api/scalers/{licenceNo}. Appointment and Exam are
 * managed on their own tabs (sibling UCs SCL-004..009); on this edit form the Appointment/Exam sections
 * are "add new" (never prefilled).
 *
 * Edit-mode field ids (ScalerForm/index.tsx): #district (Reg/Dist), #licence-type-scaling /
 * #licence-type-waste (edit-only checkboxes), #effective-date, #expiry-date (edit-only),
 * #scaler-oath-taken; Appointment section #appointment, #province-wide, #appointment-effective-date;
 * Exam section #exam-upgrade, #completed-by. Client/Loc + Licence # are read-only display rows in edit
 * mode. All form selectors are scoped to the modal — the View page behind it and the delete-confirm modal
 * also live in the DOM.
 *
 * Delete is NOT part of the edit: it is the record's title-bar action (nr-cbr's danger--tertiary
 * "Delete", last in `.page-title-actions`), confirmed in the "Delete Scaler Record" dialog.
 */
export class ScalerViewPage {
  readonly page: Page;
  readonly editRecordButton: Locator;
  readonly editModal: Locator;
  readonly saveRecordButton: Locator;
  readonly resetButton: Locator;
  /** The record's title-bar Delete (Carbon prefixes a danger button's name with "danger"). */
  readonly titleDeleteButton: Locator;
  readonly deleteDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    // nr-cbr's edit in place: the Summary card's "Edit Summary" turns its values into the form, in the
    // card (no modal); Cancel / Save changes turn it back. `editModal` is that in-card form — the name
    // is kept so the steps read as before. The confirm-delete dialog is still a modal of its own.
    this.editRecordButton = page.getByRole('button', { name: 'Edit Summary' });
    this.editModal = page.getByTestId('scaler-edit-form');
    this.saveRecordButton = this.editModal.getByRole('button', { name: 'Save changes' });
    // nr-cbr has no Reset: Cancel drops what was typed. "Reset" (S08) is Cancel, then Edit again.
    this.resetButton = this.editModal.getByRole('button', { name: 'Cancel', exact: true });
    this.titleDeleteButton = page.locator('.page-title-actions').getByRole('button', { name: /Delete$/ });
    this.deleteDialog = page.getByTestId('scaler-delete-dialog');
  }

  /** Log in (mock IDIR) then client-side navigate to the scaler view so the in-memory session survives. */
  async gotoView(licenceNo: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, `/scalers/view/${licenceNo}`);
    // Readiness: the Summary tab's Edit Record button proves the scaler view loaded.
    await expect(this.editRecordButton).toBeVisible();
  }

  async openEditModal(): Promise<void> {
    await this.editRecordButton.click();
    // Readiness: the Reg/Dist select is unique to the loaded edit form.
    await expect(this.editModal.locator('#district')).toBeVisible();
  }

  // --- core-section setters/clearers (all modal-scoped) ---
  async setDistrict(orgUnitNo: string): Promise<void> {
    await this.editModal.locator('#district').selectOption(orgUnitNo);
  }
  async clearDistrict(): Promise<void> {
    await this.editModal.locator('#district').selectOption('');
  }
  async setOath(label: 'Yes' | 'No'): Promise<void> {
    await this.editModal.locator('#scaler-oath-taken').selectOption({ label });
  }
  async clearOath(): Promise<void> {
    await this.editModal.locator('#scaler-oath-taken').selectOption('');
  }
  /** The Oath select locator — Reset asserts (web-first) that it reverted to the persisted DB value. */
  oathSelect(): Locator {
    return this.editModal.locator('#scaler-oath-taken');
  }
  async setLicenceScaling(checked: boolean): Promise<void> {
    await this.setCheckbox('licence-type-scaling', checked);
  }
  async setLicenceWaste(checked: boolean): Promise<void> {
    await this.setCheckbox('licence-type-waste', checked);
  }
  async setEffectiveDate(value: string): Promise<void> {
    await this.setModalDate('#effective-date', value);
  }
  async clearEffectiveDate(): Promise<void> {
    await this.clearModalDate('#effective-date');
  }
  async setExpiryDate(value: string): Promise<void> {
    await this.setModalDate('#expiry-date', value);
  }
  async clearExpiryDate(): Promise<void> {
    await this.clearModalDate('#expiry-date');
  }

  // --- appointment / exam "add new" sections (used only to trip the both-sections rule) ---
  async fillAppointmentSection(appointmentLabel: string, provinceWide: 'Yes' | 'No', effectiveDate: string): Promise<void> {
    await this.editModal.locator('#appointment').selectOption({ label: appointmentLabel });
    await this.editModal.locator('#province-wide').selectOption({ label: provinceWide });
    await this.setModalDate('#appointment-effective-date', effectiveDate);
  }
  async fillExamSection(examLabel: string, completedBy: string): Promise<void> {
    await this.editModal.locator('#exam-upgrade').selectOption({ label: examLabel });
    await this.setModalDate('#completed-by', completedBy);
  }

  async clickSave(): Promise<void> {
    await this.saveRecordButton.click();
  }
  async clickReset(): Promise<void> {
    // Cancel discards the unsaved edit; reopening the card's form seeds it from the persisted record.
    await this.resetButton.click();
    await this.openEditModal();
  }

  /** Title-bar Delete, then confirm the dialog's danger "Delete" (scoped to the dialog). */
  async deleteFromTitle(): Promise<void> {
    await this.titleDeleteButton.click();
    await expect(this.deleteDialog).toBeVisible();
    await expect(this.deleteDialog.getByText('Are you sure you want to delete this record?')).toBeVisible();
    await this.deleteDialog.getByRole('button', { name: /Delete$/ }).click();
  }

  /** The edit modal closes on a successful save (ScalerEditModal.onSuccess → onClose). */
  async expectEditModalClosed(): Promise<void> {
    await expect(this.editModal).toBeHidden();
  }
  async expectEditModalOpen(): Promise<void> {
    await expect(this.editModal).toBeVisible();
  }

  // --- Address (read-only, S09): its Contact Info and Address cards are on the Summary tab now ---
  async openAddressTab(): Promise<void> {
    await this.page.getByRole('tab', { name: 'Summary', exact: true }).click();
  }
  /**
   * The Summary panel holding the address (the whole `role="tabpanel"`, identified by its "Contact Info" heading) — NOT
   * just the display table. Scoping the read-only assertion to the panel means it fails if the tab ever
   * gains an editable control, instead of tautologically passing against a table built only from text.
   */
  addressPanel(): Locator {
    return this.page.getByRole('tabpanel').filter({ hasText: 'Contact Info' });
  }

  /**
   * Set a Carbon checkbox to an explicit state. The styled `<label>` intercepts pointer events (so a
   * direct setChecked on the hidden input times out) — click the LABEL, and only when the state differs,
   * so this is idempotent (Carbon quirk; see the skill's Carbon notes).
   */
  private async setCheckbox(id: string, checked: boolean): Promise<void> {
    const input = this.editModal.locator(`#${id}`);
    if ((await input.isChecked()) !== checked) {
      await this.editModal.locator(`label[for="${id}"]`).click();
    }
  }

  /**
   * Commit a value into the edit form's Carbon DatePicker: click, type, blur (onBlur reads the typed value
   * and closes the flatpickr calendar). No Escape needed: blur closes the calendar.
   */
  private async setModalDate(id: string, value: string): Promise<void> {
    const input = this.editModal.locator(id);
    await input.click();
    await input.fill(value);
    await input.blur();
  }

  /** Clear a modal Carbon DatePicker — fill '' then blur so onBlur reports the empty value to the form. */
  private async clearModalDate(id: string): Promise<void> {
    const input = this.editModal.locator(id);
    await input.click();
    await input.fill('');
    await input.blur();
  }
}
