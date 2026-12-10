import { type Locator, type Page, expect } from '@playwright/test';
import { waitForActivePanelSettled } from './RecordTabsPage';

/**
 * The record's audit fields (UC-SYS-005) in place of legacy's "Who Did It" popup —
 * `components/core/AuditFields`: Created On / By and Updated On / By, continuing the record's own
 * values in its card's grid (Revision Count is no longer shown).
 *
 * IDIR users only: the component renders nothing for any other IdP, so the block's COUNT is the
 * disclosure assertion in both directions — zero for a non-IDIR user, one or more on a host record view.
 */
export const AUDIT_LABELS = {
  entryTimestamp: 'Created On',
  entryUserid: 'Created By',
  updateTimestamp: 'Updated On',
  updateUserid: 'Updated By',
} as const;

export type AuditFieldKey = keyof typeof AUDIT_LABELS;

export type RenderedAudit = Record<AuditFieldKey, string>;

/** A field with no value reads "—"; compared as the empty string, as the API read normalises it. */
const EMPTY = '—';

export class AuditFieldsPage {
  readonly page: Page;
  /** Every audit block currently rendered: zero for a non-IDIR user, one or more on a host record view. */
  readonly blocks: Locator;
  /** The audit block being read — the first, as a host may show more than one record's. */
  readonly block: Locator;

  constructor(page: Page) {
    this.page = page;
    this.blocks = page.getByTestId('audit-fields');
    this.block = this.blocks.first();
  }

  async blockCount(): Promise<number> {
    return this.blocks.count();
  }

  /**
   * Count the blocks once the host record view's selected tab has finished loading — a count taken
   * straight after navigation can run before the panel carrying the block has rendered and read 0, which
   * would pass the "withheld" direction for the wrong reason.
   */
  async settledBlockCount(): Promise<number> {
    await waitForActivePanelSettled(this.page, 'the record view’s selected panel');
    return this.blocks.count();
  }

  /** Wait for the record's audit fields to be on screen and loaded. */
  async expectShown(): Promise<void> {
    await expect(
      this.block,
      'the record’s card must show its audit fields to an IDIR user — their absence is the finding, not ' +
        'a timing problem',
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      this.block.locator('[class*="cds--skeleton"]'),
      'the audit fields must finish loading — a value read over the skeleton is blank',
    ).toHaveCount(0, { timeout: 15_000 });
  }

  /** The value under one label; `''` when the field shows "—". */
  async fieldValue(key: AuditFieldKey): Promise<string> {
    const field = this.block
      .locator('.read-only-field')
      .filter({ has: this.page.locator('.read-only-field__label', { hasText: new RegExp(`^${AUDIT_LABELS[key]}$`) }) });
    await expect(
      field,
      `the record must show the "${AUDIT_LABELS[key]}" field — the four labels are the UC-SYS-005 contract`,
    ).toHaveCount(1);
    const value = (await field.locator('.read-only-field__value').innerText()).trim();
    return value === EMPTY ? '' : value;
  }

  /** All four values at once, for the whole-record comparison. */
  async renderedAudit(): Promise<RenderedAudit> {
    const entries = await Promise.all(
      (Object.keys(AUDIT_LABELS) as AuditFieldKey[]).map(
        async (key) => [key, await this.fieldValue(key)] as const,
      ),
    );
    return Object.fromEntries(entries) as RenderedAudit;
  }

  /** Every label the block shows, in DOM order — so a missing or reordered field is visible. */
  async renderedLabels(): Promise<string[]> {
    return (await this.block.locator('.read-only-field__label').allInnerTexts()).map((t) => t.trim());
  }
}
