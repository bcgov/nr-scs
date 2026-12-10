import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../../common/authNav';

/**
 * Page Object for Maintain Signatories / Signature Blocks (route: /maintenance/signatories).
 *
 * Single route: a list plus an in-page Carbon `Modal` (create/edit/view; `SignatureBlocksAdminPage` +
 * `SignatureBlocksModal`). Delete uses the SHARED `ConfirmDeleteModal` component. The main modal is
 * `data-testid="maintenance-dialog"`; the confirm modal `data-testid="confirm-delete-dialog"`, so the two are told
 * apart by that class rather than by heading text.
 */

/** Visible label -> create/edit form element id (SignatureBlocksModal.tsx). */
export const SIGNATORY_FIELD_IDS: Record<string, string> = {
  'First Name': '#block-first-name',
  'Middle Name': '#block-middle-name',
  'Last Name': '#block-last-name',
  Position: '#block-position',
  'Reg / Dist': '#block-regdist',
};

export class SignatureBlocksPage {
  readonly page: Page;

  readonly heading: Locator;
  readonly addButton: Locator;

  readonly modal: Locator; // main create/edit/view modal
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
    this.heading = page.getByRole('heading', { name: 'Maintain Signatories' });
    this.addButton = page.getByRole('button', { name: 'Add Signatory', exact: true });
    this.errorBanner = page.locator('.cds--inline-notification--error');

    // The main modal and the shared ConfirmDeleteModal each carry their own test id, so neither locator
    // matches two modals at once.
    this.modal = page.getByTestId('maintenance-dialog');
    this.confirmDeleteModal = page.getByTestId('confirm-delete-dialog');

    this.saveButton = this.modal.getByRole('button', { name: /^(Add|Save|Saving…)$/ });
    this.resetButton = this.modal.getByRole('button', { name: 'Reset', exact: true });
    this.backButton = this.modal.getByRole('button', { name: 'Cancel', exact: true });
    this.editButton = this.modal.getByRole('button', { name: 'Edit Signatory', exact: true });
    this.dialogDeleteButton = this.modal.getByTestId('maintenance-dialog-delete');

    this.confirmDeleteButton = this.confirmDeleteModal.getByRole('button', { name: 'danger Delete', exact: true });
    this.cancelDeleteButton = this.confirmDeleteModal.getByRole('button', { name: 'Cancel', exact: true });
  }

  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/maintenance/signature-blocks');
    await expect(this.heading).toBeVisible();
  }

  async openCreate(): Promise<void> {
    await this.addButton.click();
    await expect(this.modal.getByText('Signature Block - Create')).toBeVisible();
  }

  /**
   * Click a signatory's Block # link in the list to open its View modal. The whole signatory list is
   * small (≤ a dozen real rows plus at most a handful of concurrent per-scenario seeds), so bumping the
   * pager to 50/page puts every row on ONE page — the target is then deterministically present with no
   * paging at all.
   *
   * Cold-start ordering matters: while the list is loading, `TableResource` renders a skeleton with NO
   * pagination bar, so `setItemsPerPage` waits for the pager to appear before selecting. Without that
   * wait it silently no-op'd on the first (cold-cache) run, the list stayed at 10/page, and the newest
   * block — whose server-generated id sorts LAST — was stranded on a later page while the old
   * forward-only page-walk raced ("signatory NNNN not found in the list (any page)"). See PR review
   * (parallel-safety) + first-run flake.
   */
  async openView(blockId: string): Promise<void> {
    const row = await this.revealRow(blockId);
    await row.getByRole('button', { name: blockId, exact: true }).click();
    await expect(this.modal.getByText('Signature Block Details')).toBeVisible();
  }

  /** The list row whose record link reads `name` — its Actions column holds the row's Edit and Delete. */
  rowFor(name: string): Locator {
    return this.page.getByRole('row').filter({ has: this.page.getByRole('button', { name, exact: true }) });
  }

  /** Bring the signatory's row onto the visible page of the list (see `openView`) and return it. */
  private async revealRow(blockId: string): Promise<Locator> {
    await this.setItemsPerPage(50);
    const link = this.page.getByRole('button', { name: blockId, exact: true });
    await expect(link).toBeVisible({ timeout: 20_000 });
    return this.rowFor(blockId);
  }

  /** Open the record straight into its edit form from its list row's Edit (no view in between). */
  async openEditFromRow(blockId: string): Promise<void> {
    const row = await this.revealRow(blockId);
    await row.getByTestId('maintenance-row-edit').click();
    await expect(this.modal.getByText('Signature Block - Edit')).toBeVisible();
  }

  /** Open the shared delete confirmation from the record's list row (Delete is not in the dialog). */
  async openDeleteConfirmFromRow(blockId: string): Promise<void> {
    const row = await this.revealRow(blockId);
    await row.getByTestId('maintenance-row-delete').click();
    await expect(this.confirmDeleteModal.getByText('Are you sure you want to delete this record?')).toBeVisible();
  }

  /** Bump the list pager to `n` items/page (Carbon options are [10, 25, 50]) so the whole small list
   *  fits on one page. WAITS for the pager first: it only renders once `TableResource` swaps its loading
   *  skeleton for real rows, so selecting before then would be a silent no-op (leaving 10/page). */
  private async setItemsPerPage(n: number): Promise<void> {
    const perPage = this.page.getByLabel('Items per page:');
    await perPage.waitFor({ state: 'visible', timeout: 20_000 });
    await perPage.selectOption(String(n));
  }

  async openEdit(): Promise<void> {
    await this.editButton.click();
    await expect(this.modal.getByText('Signature Block - Edit')).toBeVisible();
  }

  fieldId(label: string): string {
    const id = SIGNATORY_FIELD_IDS[label];
    if (!id) throw new Error(`Unknown Signatory field: "${label}". Add it to SIGNATORY_FIELD_IDS.`);
    return id;
  }

  /** Fill a simple text field (names, Position) by visible label. */
  async fillField(label: string, value: string): Promise<void> {
    await this.page.locator(this.fieldId(label)).fill(value);
  }

  /** Select the Reg / Dist native <Select> by its org-unit-code option value (''-clears it). */
  async selectRegDist(orgUnitCode: string): Promise<void> {
    await this.page.selectOption(this.fieldId('Reg / Dist'), orgUnitCode);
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

  /**
   * Assert a read-only view field's value. The view shows each value as a ReadOnlyField (text, not an
   * input), and an empty one as "—".
   */
  async expectViewValue(id: string, value: string): Promise<void> {
    await expect(this.page.locator(id)).toHaveText(value === '' ? '—' : value);
  }

  /**
   * Read the server-assigned Block # from the view modal after a create (the app forwards to the view on
   * success). Waits for the field to be populated — the backend search doesn't filter by last name, so
   * this is how the just-created id is discovered for read-back + cleanup.
   */
  async readCreatedBlockId(): Promise<string> {
    const field = this.page.locator('#view-block-id');
    // A ReadOnlyField: its text, once it holds a number rather than the empty field's "—".
    await expect(field).not.toHaveText(/^\s*—?\s*$/, { timeout: 10_000 });
    return ((await field.textContent()) ?? '').trim();
  }

  async expectModalClosed(): Promise<void> {
    await expect(this.modal).toBeHidden();
  }
}
