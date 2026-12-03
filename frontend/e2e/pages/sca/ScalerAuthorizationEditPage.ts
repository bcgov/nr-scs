import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate, setDateField } from '../common/authNav';

/**
 * Page object for editing a Scaler Authorization. Editing is in place (nr-cbr's pattern): on the view
 * (/scaler-authorizations/view/{id}), the "Scaler Authorization" card's "Edit Scaler Authorization" turns
 * every card of the record into its inputs together (one PUT saves the whole record), with one Cancel /
 * Save changes under the last card. The old /scaler-authorizations/edit/{id} route still opens the view
 * with that edit showing. Every locator is scoped to the in-card form (`scaler-authorization-edit-form`).
 *
 * When the record has a letter (`letterExists`) every field except the cancellation pair is disabled and
 * validation only enforces that pair (the letter-lock branch — deferred here, no letterExists=true record
 * obtainable). Save changes → PUT /api/scaler-authorizations/{id} → back to the values, fetched afresh.
 * There is no Reset: Cancel drops what was typed and reopening Edit re-seeds the form from the record.
 */
export class ScalerAuthorizationEditPage {
  readonly page: Page;
  readonly editButton: Locator;
  readonly form: Locator;
  readonly licence: Locator;
  readonly expiryDate: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly scaleSitesHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.editButton = page.getByRole('button', { name: 'Edit Scaler Authorization' });
    this.form = page.getByTestId('scaler-authorization-edit-form');
    this.licence = this.form.locator('#authorized-scaler-licence');
    this.expiryDate = this.form.locator('#expiry-date');
    this.saveButton = this.form.getByRole('button', { name: 'Save changes' });
    this.cancelButton = this.form.getByRole('button', { name: 'Cancel', exact: true });
    this.scaleSitesHeading = this.form.getByRole('heading', { name: 'Scale Sites' });
  }

  /** Log in (mock IDIR), open the record's view and its edit in place; wait for the form to be seeded. */
  async goto(scalerAuthorizationId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(
      this.page,
      `/scaler-authorizations/view/${encodeURIComponent(scalerAuthorizationId)}`,
    );
    await this.openEdit();
  }

  /** "Edit Scaler Authorization": the cards turn into the form, seeded from the record. */
  async openEdit(): Promise<void> {
    await this.editButton.click();
    await expect(this.licence).not.toHaveValue('');
  }

  async setExpiryDate(value: string): Promise<void> {
    await setDateField(this.page, '#expiry-date', value);
  }

  async clearExpiryDate(): Promise<void> {
    await setDateField(this.page, '#expiry-date', '');
  }

  async setDistrictWide(value: 'Y' | 'N'): Promise<void> {
    await this.form.locator('#district-wide').selectOption(value);
  }

  async clickSave(): Promise<void> {
    await expect(this.saveButton).toBeVisible();
    await this.saveButton.click();
  }

  /** The old Reset: Cancel drops what was typed, then Edit again re-seeds the form from the record. */
  async reset(): Promise<void> {
    await this.cancelButton.click();
    await expect(this.form).toHaveCount(0);
    await this.openEdit();
  }

  async expectExpiryValue(value: string): Promise<void> {
    await expect(this.expiryDate).toHaveValue(value);
  }
}
