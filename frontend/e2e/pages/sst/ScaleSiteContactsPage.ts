import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate, setDateField } from '../common/authNav';

/**
 * Page object for the Scale Site CONTACTS tab (UC-SST-006) on the view page (/scale-sites/view/{id}).
 * The tab lists the Site Owner, a Primary Site Contact section ("Add Primary Contact", disabled once a
 * primary exists) and an Additional Site Contacts section ("Add Site Contact"). Add and View each
 * REPLACE the tab content inline (not a modal); Delete uses a confirm modal. Edit is nr-cbr's edit in
 * place: the contact detail's Site Contact card turns into its form (`data-testid=
 * "scale-site-contact-edit-form"`) from its header's "Edit Site Contact" — a list row's Edit opens the
 * detail with that card already in edit — and Cancel / Save changes return to the detail. The add form
 * (card `data-testid="scale-site-contact-form"`) has the same Cancel / Save changes. Writes:
 *   POST   /scale-sites/{id}/contacts           (create — clientContactId typed in full, or picked from the
 *                                                 #contact-client-contact-id type-ahead of the owner's contacts)
 *   PUT    /scale-sites/{id}/contacts/{cc}       (update — clientContactId a read-only value)
 *   DELETE /scale-sites/{id}/contacts/{cc}       (delete — confirm modal)
 * Client-side `validateContactForm` blocks create/update writes (inline errors, no request). Form field
 * ids (ScaleSiteContactForm): #contact-client-contact-id, #contact-site-info-access-ind (Y/N),
 * #contact-effective-date / #contact-expiry-date (Carbon flatpickr), #contact-role-description.
 */

export type ContactFormInput = {
  clientContactId?: string;
  siteAccess?: 'Y' | 'N';
  effectiveDate?: string;
  expiryDate?: string;
  role?: string;
};

export class ScaleSiteContactsPage {
  readonly page: Page;
  readonly contactsTab: Locator;
  readonly addSiteContactButton: Locator;
  readonly addPrimaryContactButton: Locator;
  readonly clientContactId: Locator;
  readonly siteAccess: Locator;
  readonly role: Locator;
  /** The open add form or in-place edit form (only one is ever open). */
  readonly contactForm: Locator;
  readonly saveChangesButton: Locator;
  readonly cancelButton: Locator;
  readonly backButton: Locator;
  readonly editSiteContactButton: Locator;
  readonly deleteConfirmModal: Locator;
  readonly confirmDeleteButton: Locator;

  scaleSiteId = '';

  constructor(page: Page) {
    this.page = page;
    this.contactsTab = page.getByRole('tab', { name: 'Contacts' });
    this.addSiteContactButton = page.getByRole('button', { name: 'Add Site Contact' });
    this.addPrimaryContactButton = page.getByRole('button', { name: 'Add Primary Contact' });
    this.clientContactId = page.locator('#contact-client-contact-id');
    this.siteAccess = page.locator('#contact-site-info-access-ind');
    this.role = page.locator('#contact-role-description');
    this.contactForm = page.locator(
      '[data-testid="scale-site-contact-form"], [data-testid="scale-site-contact-edit-form"]',
    );
    this.saveChangesButton = this.contactForm.getByRole('button', { name: 'Save changes', exact: true });
    this.cancelButton = this.contactForm.getByRole('button', { name: 'Cancel', exact: true });
    this.backButton = page.getByRole('button', { name: 'Back' });
    this.editSiteContactButton = page.getByRole('button', { name: 'Edit Site Contact', exact: true });
    // The delete confirm: a "Delete Contact" dialog with the standard sentence, then Cancel / Delete. Mounted
    // only while open. The Delete is matched non-exact (Carbon names a danger button "danger Delete") and
    // scoped to the dialog so it never meets the row's own Delete.
    this.deleteConfirmModal = page
      .locator('.cds--modal.is-visible')
      .filter({ hasText: 'Are you sure you want to delete this record?' });
    this.confirmDeleteButton = this.deleteConfirmModal.getByRole('button', { name: 'Delete' });
  }

  /** Log in, navigate to the site view, open the Contacts tab, and wait for the list to render. */
  async openForSite(scaleSiteIdNmbr: string): Promise<void> {
    this.scaleSiteId = scaleSiteIdNmbr;
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, `/scale-sites/view/${encodeURIComponent(scaleSiteIdNmbr)}`);
    await expect(this.contactsTab).toBeVisible({ timeout: 30_000 });
    await this.contactsTab.click();
    await expect(this.addSiteContactButton).toBeVisible();
  }

  async clickAddSiteContact(): Promise<void> {
    await this.addSiteContactButton.click();
    await expect(this.role).toBeVisible();
  }

  async clickAddPrimaryContact(): Promise<void> {
    await this.addPrimaryContactButton.click();
    await expect(this.role).toBeVisible();
  }

  /** Fill only the provided create/edit-form fields. */
  async fillContactForm(values: ContactFormInput): Promise<void> {
    if (values.clientContactId !== undefined) {
      // A type-ahead on create: typing opens the owner's contact suggestions under the field. Leave it, so
      // the list closes rather than lying over the next fields; the typed ID stays the value.
      await this.clientContactId.fill(values.clientContactId);
      await this.clientContactId.blur();
    }
    if (values.siteAccess !== undefined) await this.siteAccess.selectOption(values.siteAccess);
    if (values.effectiveDate !== undefined) await setDateField(this.page, '#contact-effective-date', values.effectiveDate);
    if (values.expiryDate !== undefined) await setDateField(this.page, '#contact-expiry-date', values.expiryDate);
    if (values.role !== undefined) await this.role.fill(values.role);
  }

  async clickSave(): Promise<void> {
    await this.saveChangesButton.click();
  }

  /** Leave the add / edit form without saving: what was typed is dropped. */
  async clickCancel(): Promise<void> {
    await this.cancelButton.click();
    await expect(this.role).toBeHidden();
  }

  /** Save the in-place edit and wait for the Site Contact card to show its values again (the detail). */
  async saveEditExpectingReturnToView(): Promise<void> {
    await this.clickSave();
    await expect(this.role).toBeHidden();
    await expect(this.editSiteContactButton).toBeVisible();
  }

  /** Save the add form and wait for the inline form to close (back to the contacts list). */
  async saveExpectingReturnToList(): Promise<void> {
    await this.clickSave();
    await expect(this.role).toBeHidden();
    await expect(this.addSiteContactButton).toBeVisible();
  }

  /**
   * A contacts-list data row scoped by its Contact Name cell (stable across role edits).
   *
   * `.filter({ has })`, NOT `getByRole('row', { has })` — `has` is not a getByRole option, and Playwright
   * ignores options it does not know, so that form silently returned EVERY row (header included).
   */
  contactRow(contactName: string): Locator {
    return this.page
      .getByRole('row')
      .filter({ has: this.page.getByText(contactName, { exact: true }) });
  }

  /** A list row's Edit: the contact's detail opens with its Site Contact card already in edit. */
  async openEdit(contactName: string): Promise<void> {
    await this.contactRow(contactName).getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(this.page.getByTestId('scale-site-contact-edit-form')).toBeVisible();
    await expect(this.role).toBeVisible();
  }

  async openView(contactName: string): Promise<void> {
    await this.page.getByRole('button', { name: contactName, exact: true }).click();
    // exact: true — the View panel heading is exactly "Site Contact"; without it the name substring-matches
    // the Edit/Create panels' "Scale Site Contact" / "Scale Site Contact - Create" headings.
    await expect(this.page.getByRole('heading', { name: 'Site Contact', exact: true })).toBeVisible();
  }

  async deleteContact(contactName: string): Promise<void> {
    await this.contactRow(contactName).getByRole('button', { name: 'Delete' }).click();
    await expect(this.deleteConfirmModal).toBeVisible();
    await this.confirmDeleteButton.click();
    await expect(this.deleteConfirmModal).toBeHidden();
  }
}
