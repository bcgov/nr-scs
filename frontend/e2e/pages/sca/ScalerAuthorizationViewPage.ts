import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate } from '../common/authNav';

/**
 * Page object for the read-only Scaler Authorization VIEW screen
 * (route /scaler-authorizations/view/{id}, GET /api/scaler-authorizations/{id}). Renders a read-only
 * "Authorized Scaler" tombstone + authorization fields, Job Functions / Special Forest Products / Scale
 * Sites tables (Scale Sites only when NOT district-wide), a read-only AuthorizationConditionsSection,
 * and the title-bar actions: "Edit Scaler Authorization" first (the whole-page edit in place — see
 * ScalerAuthorizationEditPage), a Create Letter / View Letter toggle keyed on letterExists, then Delete.
 * While editing, the title bar shows only Cancel / Save changes.
 *
 * Delete branches (requestDelete): letterExists → a warning notice on the page (cannot delete, cancel
 * instead; it was a window.alert); else the "Delete Scaler Authorization" confirm dialog (Cancel / Delete; it
 * was a window.confirm) → DELETE → navigate /scalers/view/{licence}?tab=authorizations.
 * Also used by UC-SCA-004 (delete).
 */

/** The exact notice shown when Delete is pressed on a letter-issued authorization (STA/ERR; was an alert). */
export const DELETE_LETTER_BLOCK_ALERT =
  'The current record has a Scaler Authorization Designation Letter associated to it and cannot be deleted. ' +
  'You can cancel this Authorization by setting a cancellation date and reason for this Scaler Authorization.';

export const VIEW_FIELD_ID = {
  authorizedScalerLicence: '#authorized-scaler-licence',
  authorizationNumber: '#authorization-number',
  effectiveDate: '#effective-date',
  expiryDate: '#expiry-date',
  regDist: '#reg-dist',
  districtWide: '#district-wide',
  status: '#status',
} as const;

export class ScalerAuthorizationViewPage {
  readonly page: Page;
  readonly licenceField: Locator;
  readonly editButton: Locator;
  readonly deleteButton: Locator;
  /** The delete confirm dialog (nr-cbr's: the sentence, then Cancel / Delete), mounted only while open. */
  readonly deleteDialog: Locator;
  readonly createLetterButton: Locator;
  readonly viewLetterButton: Locator;
  readonly jobFunctionsTable: Locator;
  readonly scaleSitesTable: Locator;
  readonly scaleSitesHeading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.licenceField = page.locator('#authorized-scaler-licence');
    this.editButton = page.locator('.page-title-actions').getByRole('button', { name: 'Edit Scaler Authorization' });
    // Carbon `danger` button exposes a "danger "-prefixed accessible name — substring match is unambiguous.
    this.deleteButton = page.getByRole('button', { name: 'Delete' });
    this.deleteDialog = page
      .locator('.cds--modal.is-visible')
      .filter({ hasText: 'Are you sure you want to delete this record?' });
    this.createLetterButton = page.getByRole('button', { name: 'Create Letter' });
    this.viewLetterButton = page.getByRole('button', { name: 'View Letter' });
    this.jobFunctionsTable = page
      .getByRole('table')
      .filter({ has: page.getByRole('columnheader', { name: 'Job Function', exact: true }) });
    this.scaleSitesTable = page
      .getByRole('table')
      .filter({ has: page.getByRole('columnheader', { name: 'Site #', exact: true }) });
    this.scaleSitesHeading = page.getByRole('heading', { name: 'Scale Sites' });
  }

  /** Log in (mock IDIR) then client-side navigate to the view route so the in-memory session survives. */
  async goto(scalerAuthorizationId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, `/scaler-authorizations/view/${encodeURIComponent(scalerAuthorizationId)}`);
  }

  /** Wait web-first for the read-only record to have loaded (the licence field is present). */
  async waitReady(): Promise<void> {
    await expect(this.licenceField).toBeVisible();
  }

  /**
   * The view shows each value as text (a label-over-value field in a record card), not a read-only
   * input, under the id the input carried — so it is read by its text, exactly.
   */
  async expectFieldValue(field: keyof typeof VIEW_FIELD_ID, value: string): Promise<void> {
    await expect(this.page.locator(VIEW_FIELD_ID[field])).toHaveText(value);
  }

  /** A Job Functions table cell (e.g. the LOV label "Piece Scale"). */
  jobFunctionCell(text: string): Locator {
    return this.jobFunctionsTable.getByRole('cell', { name: text, exact: true });
  }

  /** A Scale Sites table cell (e.g. the site id). */
  scaleSiteCell(text: string): Locator {
    return this.scaleSitesTable.getByRole('cell', { name: text, exact: true });
  }

  /** Opens the edit in place (the cards turn into the form). */
  async clickEdit(): Promise<void> {
    await this.editButton.click();
  }

  async clickCreateLetter(): Promise<void> {
    await this.createLetterButton.click();
  }

  /** Click the page's Delete, wait for the confirm dialog and return its sentence. */
  private async openDeleteDialog(): Promise<string> {
    await this.deleteButton.click();
    await expect(this.deleteDialog).toBeVisible();
    return (await this.deleteDialog.locator('.scs-dialog__message').innerText()).trim();
  }

  /** Click Delete and confirm in the dialog; returns its sentence. (Letterless record → DELETE + nav.) */
  async confirmDelete(): Promise<string> {
    const message = await this.openDeleteDialog();
    // Not exact: Carbon renders a danger button's accessible name as "danger Delete".
    await this.deleteDialog.getByRole('button', { name: 'Delete' }).click();
    return message;
  }

  /** Click Delete and Cancel the dialog; returns its sentence. (No DELETE, stay on view.) */
  async cancelDelete(): Promise<string> {
    const message = await this.openDeleteDialog();
    await this.deleteDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(this.deleteDialog).toBeHidden();
    return message;
  }

  /** Click Delete on a letter-issued record → a warning notice on the page (no dialog); returns its text. */
  async deleteExpectingLetterAlert(): Promise<string> {
    await this.deleteButton.click();
    const notice = this.page.locator('.cds--inline-notification__subtitle').filter({ hasText: 'cannot be deleted' });
    await expect(notice).toBeVisible();
    await expect(this.deleteDialog).toBeHidden();
    return (await notice.innerText()).trim();
  }
}
