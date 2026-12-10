import { type Locator, type Page, expect } from '@playwright/test';

import { clientSideNavigate, loginAsMockScsUser } from '../common/authNav';

/**
 * Page Object for the Scaler record's "Summary Check Scales" tab (route
 * /scalers/view/:licenceNo?tab=summary-check-scales; SummaryCheckScalesTab + SummaryCheckScaleListTable).
 *
 * The tab is where a summary check scale is opened from, so it carries the record's row actions, as
 * nr-cbr's monitoring-items table does: an "Actions" column with Edit (ghost, opens the update form,
 * as the Check Scale # link does) and Delete (danger--ghost, confirm dialog, deletes the whole record
 * — the update form no longer has a Delete Record). A row is found by its Check Scale # link, so the
 * scaler's other summary check scales (seeded by parallel scenarios) don't matter.
 */
export class ScalerSummaryCheckScalesTabPage {
  readonly page: Page;
  readonly card: Locator;

  constructor(page: Page) {
    this.page = page;
    this.card = page.getByTestId('scaler-section-summary-check-scales');
  }

  /** Log in, then client-side navigate to the scaler's Summary Check Scales tab. */
  async goto(scalerLicenceNo: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(
      this.page,
      `/scalers/view/${encodeURIComponent(scalerLicenceNo)}?tab=summary-check-scales`,
    );
    await expect(this.card).toBeVisible();
  }

  /** The list row for one summary check scale, keyed by its Check Scale # link. */
  row(checkScaleId: string): Locator {
    return this.card
      .getByRole('row')
      .filter({ has: this.page.getByRole('link', { name: checkScaleId, exact: true }) });
  }

  /** Asserted absent: the row no longer offers Edit. */
  rowEditButton(checkScaleId: string): Locator {
    return this.row(checkScaleId).getByRole('button', { name: /Edit/ });
  }

  /** danger--ghost: Carbon prefixes the accessible name with "danger", so match by substring. */
  rowDeleteButton(checkScaleId: string): Locator {
    return this.row(checkScaleId).getByRole('button', { name: /Delete/ });
  }

  /** The row has no Edit (the record's title bar has it); the Check Scale # opens the record to read. */
  async openRecord(checkScaleId: string): Promise<void> {
    await this.row(checkScaleId).getByRole('link', { name: checkScaleId, exact: true }).click();
  }

  /** Click the row's Delete, then confirm the "Delete Summary Check Scale" dialog. */
  async deleteRow(checkScaleId: string): Promise<void> {
    await this.rowDeleteButton(checkScaleId).click();
    const dialog = this.page.getByTestId('summary-check-scale-delete-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Are you sure you want to delete this record?')).toBeVisible();
    // The confirm is a danger Button too ("danger Delete"); scoped to the dialog, it can't hit the row's.
    await dialog.getByRole('button', { name: /Delete$/ }).click();
    await expect(dialog).toBeHidden();
  }
}
