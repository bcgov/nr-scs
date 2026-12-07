import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate, setDateField } from '../common/authNav';

/**
 * Page object for the Scaler view's PERFORMANCE REMARKS tab
 * (`nr-scs pages/View/Scaler/components/tabs/PerformanceRemarks/*`, route
 * `/scalers/view/:scalerLicenceNo?tab=performance-remarks`) — the UC-PRF-001/002/003 surface.
 *
 * Interaction model: there is NO separate create/edit/detail route; everything happens on the tab's URL.
 * - "Add Performance Remark" and a list row's "Edit" open the form in a dialog over the list (nr-cbr's Add
 *   monitoring item): "Add Performance Remark" / "Edit Performance Remark", with Cancel / Add (create) or
 *   Cancel / Save (edit). Either closes back onto the list.
 * - An Issue # opens the remark's read-only detail card; its "Edit Performance Remark" edits it in place
 *   (`data-testid="scaler-performance-remark-edit-form"`), and Cancel / Save changes return to the detail.
 * - DELETE is a confirm dialog.
 *
 * Field ids (all stable, from PerformanceRemarksForm.tsx): #performance-remark-issue-number (a read-only value),
 * #performance-remark-logged-timestamp (Date of Incident, Carbon DatePicker), #performance-remark-issue-type
 * (Select ACTION/OUTCOME), #performance-remark-action-code / #performance-remark-outcome-code (the one shown
 * depends on Issue Type), #performance-remark-description, #performance-remark-outcome-description,
 * #performance-remark-suspend-start-date, #performance-remark-suspend-end-date, #performance-remark-check-scale-id.
 */
export class PerformanceRemarksTabPage {
  readonly page: Page;
  readonly addButton: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  /** The detail card's header button that opens its edit in place. */
  readonly editOnDetailButton: Locator;
  /** The detail card's own Back (to the list) — shown only while the card is not being edited. */
  readonly detailBackButton: Locator;
  /** The delete-confirm Carbon Modal, scoped by its heading (a second dialog can coexist in the DOM). */
  readonly deleteModal: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addButton = page.getByRole('button', { name: 'Add Performance Remark' });
    // Panel-scope the create/edit form controls. Every Scaler tab renders its own `.scs__tab-view__panel`
    // (PerformanceRemarksAction.tsx) and they co-exist in the DOM — the same reason the delete-modal below
    // is scoped to `is-visible` — while sibling tabs (Summary, Exams/Upgrades) carry their OWN "Save
    // changes"/"Cancel". Page-scoped role lookups resolve uniquely only while no sibling panel exposes a
    // same-named button; a future visible-but-inactive tab would flip these into strict-mode violations. So
    // scope to the PRF form panel, pinned by its unique Date-of-Incident input (an input only on the
    // create/edit form — the read-only detail card shows that id on a ReadOnlyField value). Mirrors the
    // sibling SCL tab page objects.
    // The form is either in the open dialog (Add / row Edit) or in the detail card (edit in place); both
    // are pinned by the Date-of-Incident input. Its save is "Add", "Save" or "Save changes" respectively.
    const formPanel = page
      .locator('.cds--modal.is-visible, .scs__tab-view__panel')
      .filter({ has: page.locator('input#performance-remark-logged-timestamp') })
      .last();
    this.saveButton = formPanel.getByRole('button', { name: /^(Add|Save|Save changes)$/ });
    this.cancelButton = formPanel.getByRole('button', { name: 'Cancel', exact: true });
    const detailCard = page.getByTestId('scaler-section-performance-remark');
    this.editOnDetailButton = detailCard.getByRole('button', { name: 'Edit Performance Remark', exact: true });
    this.detailBackButton = detailCard.getByRole('button', { name: 'Back', exact: true });
    // The delete-confirm dialog ("Delete Performance Remark": the sentence, then Cancel / Delete). Sibling
    // Scaler tabs have confirms with the SAME sentence; each is mounted only while open, and the open one
    // carries Carbon's `is-visible`, so scoping to that resolves to exactly the Performance Remarks dialog.
    this.deleteModal = page
      .locator('.cds--modal.is-visible')
      .filter({ hasText: 'Are you sure you want to delete this record?' });
  }

  // --- navigation -----------------------------------------------------------------------------------

  /** Log in (mock IDIR) then client-side navigate to the scaler's Performance Remarks tab. */
  async open(scalerLicenceNo: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await this.navigateToTab(scalerLicenceNo);
    // Readiness: the tab's create trigger renders once the panel (and its remarks query) has resolved.
    // A client-side nav issued right after login can occasionally be missed if it races app hydration
    // (observed once in a repeat-each stress run — the app shell renders but the scaler view doesn't). A
    // reload would drop the in-memory mock session, so re-issue the SPA navigation once instead. Generous
    // timeout because the scaler view + remarks query is slower under heavy parallel load.
    try {
      await expect(this.addButton).toBeVisible({ timeout: 20_000 });
    } catch {
      await this.navigateToTab(scalerLicenceNo);
      await expect(this.addButton).toBeVisible({ timeout: 20_000 });
    }
  }

  private async navigateToTab(scalerLicenceNo: string): Promise<void> {
    await clientSideNavigate(
      this.page,
      `/scalers/view/${encodeURIComponent(scalerLicenceNo)}?tab=performance-remarks`,
    );
  }

  /** The empty-list state for a scaler with no remarks. */
  async expectEmptyList(): Promise<void> {
    await expect(
      this.page.getByText('No performance remarks found for this scaler.'),
    ).toBeVisible();
  }

  /** Open the create form panel (Add Performance Remark). */
  async clickAdd(): Promise<void> {
    await this.addButton.click();
    // Readiness: the Date of Incident input is unique to the loaded create/edit form.
    await expect(this.page.locator('input#performance-remark-logged-timestamp')).toBeVisible();
  }

  // --- form field setters (create + edit share the same form) ---------------------------------------

  async setDateOfIncident(value: string): Promise<void> {
    await setDateField(this.page, '#performance-remark-logged-timestamp', value);
  }

  /** Choose the Issue Type discriminator; the app then shows only the matching Action/Outcome select. */
  async setIssueType(type: 'Action' | 'Outcome'): Promise<void> {
    await this.page
      .locator('#performance-remark-issue-type')
      .selectOption(type === 'Action' ? 'ACTION' : 'OUTCOME');
  }

  async setActionCode(code: string): Promise<void> {
    await this.page.locator('#performance-remark-action-code').selectOption(code);
  }

  async setOutcomeCode(code: string): Promise<void> {
    await this.page.locator('#performance-remark-outcome-code').selectOption(code);
  }

  async setDescription(text: string): Promise<void> {
    await this.page.locator('#performance-remark-description').fill(text);
  }

  async setSuspendStart(value: string): Promise<void> {
    await setDateField(this.page, '#performance-remark-suspend-start-date', value);
  }

  async setSuspendEnd(value: string): Promise<void> {
    await setDateField(this.page, '#performance-remark-suspend-end-date', value);
  }

  async setCheckScaleId(value: string): Promise<void> {
    await this.page.locator('#performance-remark-check-scale-id').fill(value);
  }

  // --- form actions ---------------------------------------------------------------------------------

  async clickSave(): Promise<void> {
    await this.saveButton.click();
  }

  /** Leave the create / edit form without saving: what was typed is dropped. */
  async clickCancel(): Promise<void> {
    await this.cancelButton.click();
  }

  /** After a save or Cancel in the Add / Edit dialog: the dialog is closed and the list is shown. */
  async expectOnList(): Promise<void> {
    await expect(this.page.locator('.cds--modal.is-visible #performance-remark-logged-timestamp')).toHaveCount(0);
    await expect(this.addButton).toBeVisible();
  }

  /** True while the create/edit form panel is shown (Date of Incident input present). */
  async expectOnForm(): Promise<void> {
    // The input: the read-only detail card shows the same id on its Date of Incident value.
    await expect(this.page.locator('input#performance-remark-logged-timestamp')).toBeVisible();
  }

  /** A create form opened afresh (Cancel then Add again) starts from its empty-create defaults
   *  (createEmptyPerformanceRemarkFormValues). Assert every field "I enter a valid performance remark"
   *  populated is cleared: Date + Description blank, the Action code emptied, and Issue Type back to its
   *  'ACTION' default — so "cleared" means the whole entered form is gone, not just two of its fields. */
  async expectFormCleared(): Promise<void> {
    await expect(this.page.locator('#performance-remark-logged-timestamp')).toHaveValue('');
    await expect(this.page.locator('#performance-remark-description')).toHaveValue('');
    await expect(this.page.locator('#performance-remark-action-code')).toHaveValue('');
    await expect(this.page.locator('#performance-remark-issue-type')).toHaveValue('ACTION');
  }

  /** The form-level save-failure banner (server rejection surfaces here, not inline). */
  get saveErrorBanner(): Locator {
    return this.page.getByText('Could not save the performance remark.');
  }

  // --- summary table --------------------------------------------------------------------------------

  /**
   * The "Issue #" cell for a remark renders a <button> whose text is the numeric id. Scope by the row so
   * parallel scenarios adding rows to the same scaler don't collide (never assert on a count).
   */
  private issueNumberButton(remarkId: string): Locator {
    return this.page.getByRole('button', { name: remarkId, exact: true });
  }

  private remarkRow(remarkId: string): Locator {
    return this.page.locator('tr', { has: this.issueNumberButton(remarkId) });
  }

  /** Assert a remark row is listed, optionally checking a substring it must contain (e.g. the description). */
  async expectRemarkListed(remarkId: string, contains?: string): Promise<void> {
    const row = this.remarkRow(remarkId);
    await expect(row).toBeVisible();
    if (contains !== undefined) await expect(row).toContainText(contains);
  }

  /** Assert NO row carries the given remark id (cancelled/aborted create, or a completed delete). */
  async expectRemarkNotListed(remarkId: string): Promise<void> {
    await expect(this.issueNumberButton(remarkId)).toHaveCount(0);
  }

  /** Open a remark's read-only detail panel via its Issue # button. */
  async openDetail(remarkId: string): Promise<void> {
    await this.issueNumberButton(remarkId).click();
    // Detail panel heading confirms the swap.
    await expect(
      this.page.getByRole('heading', { name: 'Scaler Performance Remark', exact: true }),
    ).toBeVisible();
  }

  /** The detail card's "Edit Performance Remark" (UC-PRF-002 S04 — edit via detail view): edits it in place. */
  async clickEditOnDetail(): Promise<void> {
    await this.editOnDetailButton.click();
    await expect(this.page.getByTestId('scaler-performance-remark-edit-form')).toBeVisible();
    await this.expectOnForm();
  }

  /** Click the per-row Edit button (UC-PRF-002 — edit via summary list): the Edit dialog opens over the list. */
  async clickEditForRow(remarkId: string): Promise<void> {
    await this.remarkRow(remarkId).getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(
      this.page.getByRole('dialog', { name: 'Edit Performance Remark' }).getByTestId('scaler-performance-remark-edit-form'),
    ).toBeVisible();
    await this.expectOnForm();
  }

  /** The remark's detail card showing its values again (after Save changes / Cancel on an edit). */
  async expectOnDetail(): Promise<void> {
    await expect(this.page.getByTestId('scaler-performance-remark-edit-form')).toHaveCount(0);
    await expect(this.detailBackButton).toBeVisible();
    await expect(this.editOnDetailButton).toBeVisible();
  }

  // --- delete confirm modal (UC-PRF-003) ------------------------------------------------------------

  /** Click the per-row Delete button, which opens the confirm modal. */
  async clickDeleteForRow(remarkId: string): Promise<void> {
    // NB: substring (not exact) is required — the Carbon `danger--ghost` button's accessible name is
    // "danger Delete", so { name: 'Delete', exact: true } would not match. Scoped to the row and the only
    // Delete-labelled control there, so the substring is unambiguous.
    await this.remarkRow(remarkId).getByRole('button', { name: 'Delete' }).click();
    await expect(this.deleteModal).toBeVisible();
  }

  async confirmDelete(): Promise<void> {
    // Not exact: Carbon renders a danger button's accessible name as "danger Delete".
    await this.deleteModal.getByRole('button', { name: 'Delete' }).click();
  }

  async cancelDelete(): Promise<void> {
    await this.deleteModal.getByRole('button', { name: 'Cancel' }).click();
    await expect(this.deleteModal).toBeHidden();
  }
}
