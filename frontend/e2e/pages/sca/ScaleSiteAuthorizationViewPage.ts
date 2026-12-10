import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate } from '../common/authNav';

/**
 * Page object for the read-only Scale Site Authorization VIEW screen
 * (route /scale-site-authorizations/view/{id}, GET /api/scale-site-authorizations/{id}). Renders a
 * read-only Scale Site section (resolved via searchScaleSites) + Authorization fields + read-only
 * Conditions, and the title-bar actions: "Edit Scale Site Authorization" first (the whole-page edit in
 * place — see ScaleSiteAuthorizationEditPage), a Create Letter / View Letter toggle, then Delete. While
 * editing, the title bar shows only Cancel / Save changes.
 *
 * Delete branches (requestDelete): letterExists → a warning notice on the page (cannot delete, cancel
 * instead; it was a window.alert); else the "Delete Scale Site Authorization" confirm dialog ("Are you sure
 * you want to delete this record?", Cancel / Delete; it was a window.confirm) → DELETE → navigate
 * /scale-sites/view/{scaleSiteIdNmbr}?tab=authorizations. Also used by UC-SCA-008 (delete).
 */

export const VIEW_FIELD_ID = {
  scaleSiteNumber: '#scale-site-number',
  scaleSiteName: '#scale-site-name',
  authorizationNumber: '#authorization-number',
  status: '#status',
  effectiveDate: '#effective-date',
  expiryDate: '#expiry-date',
  expectedVolume: '#expected-volume',
  cancellationDate: '#cancellation-date',
  cancellationReason: '#cancellation-reason',
} as const;

export class ScaleSiteAuthorizationViewPage {
  readonly page: Page;
  readonly statusField: Locator;
  readonly deleteButton: Locator;
  /** The delete confirm dialog (nr-cbr's: the sentence, then Cancel / Delete), mounted only while open. */
  readonly deleteDialog: Locator;

  constructor(page: Page) {
    this.page = page;
    // #status is on the authorization record itself (not the async-loaded Scale Site block), so it is the
    // reliable readiness gate for the loaded record.
    this.statusField = page.locator('#status');
    this.deleteButton = page.getByRole('button', { name: 'Delete' });
    this.deleteDialog = page
      .locator('.cds--modal.is-visible')
      .filter({ hasText: 'Are you sure you want to delete this record?' });
  }

  /** Log in (mock IDIR) then client-side navigate to the view route so the in-memory session survives. */
  async goto(scaleSiteAuthorizationId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(
      this.page,
      `/scale-site-authorizations/view/${encodeURIComponent(scaleSiteAuthorizationId)}`,
    );
  }

  /** Wait web-first for the read-only record to have loaded (the status field is present). */
  async waitReady(): Promise<void> {
    await expect(this.statusField).toBeVisible({ timeout: 30000 });
  }

  /**
   * The view shows each value as text (a label-over-value field in a record card), not a read-only
   * input, under the id the input carried — so it is read by its text, exactly.
   */
  async expectFieldValue(field: keyof typeof VIEW_FIELD_ID, value: string): Promise<void> {
    await expect(this.page.locator(VIEW_FIELD_ID[field])).toHaveText(value);
  }

  /** Click the page's Delete, wait for the confirm dialog and return its sentence. */
  private async openDeleteDialog(): Promise<string> {
    await this.deleteButton.click();
    await expect(this.deleteDialog).toBeVisible();
    return (await this.deleteDialog.locator('.scs-dialog__message').innerText()).trim();
  }

  /** Click Delete and confirm in the dialog; returns the dialog's sentence. (Letterless record → DELETE + nav.) */
  async confirmDelete(): Promise<string> {
    const message = await this.openDeleteDialog();
    // Not exact: Carbon renders a danger button's accessible name as "danger Delete".
    await this.deleteDialog.getByRole('button', { name: 'Delete' }).click();
    return message;
  }

  /** Click Delete and Cancel the dialog; returns the dialog's sentence. (No DELETE, stay on view.) */
  async cancelDelete(): Promise<string> {
    const message = await this.openDeleteDialog();
    await this.deleteDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(this.deleteDialog).toBeHidden();
    return message;
  }
}
