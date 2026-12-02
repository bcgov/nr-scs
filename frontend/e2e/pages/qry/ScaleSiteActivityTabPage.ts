import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate } from '../common/authNav';

/**
 * Scale Site view's ACTIVITY SUMMARY tab (UC-QRY-008). nr-scs
 * `pages/View/ScaleSite/components/tabs/ActivityTab`, route
 * `/scale-sites/view/:scaleSiteIdNmbr?tab=activity-summary`. Read-only: a Summary card of four
 * label-over-value fields (Date of Last Return / Number of Samples / Sample Volume / Scaled Volume), a
 * `role="group"` named "Scale site activity summary", sourced from
 * `GET /api/scale-sites/{id}/activity-summary`. Null metrics render as an em dash '—' (asText); a load
 * failure shows an "Activity summary unavailable." notification instead of the fields.
 *
 * Re-grounds the legacy separate screen `.scaleSiteSummaryActivityView` (P052) at `/scaleSiteActivity.do`,
 * which was driven by a SESSION tombstone — here the site id is a path param, so there is no tombstone to
 * lose (the legacy S05 "tombstone missing" crash re-grounds to a clean 404 on the endpoint).
 */
export class ScaleSiteActivityTabPage {
  /** The four fields (ReadOnlyField label over value), grouped and named for the summary. */
  private readonly fields: Locator;
  private readonly errorNotification: Locator;

  constructor(private readonly page: Page) {
    this.fields = page.getByRole('group', { name: 'Scale site activity summary' });
    this.errorNotification = page.getByText('Activity summary unavailable.');
  }

  /** Log in, then client-side navigate straight to the site's Activity Summary tab; wait for the fields. */
  async open(scaleSiteIdNmbr: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(
      this.page,
      `/scale-sites/view/${encodeURIComponent(scaleSiteIdNmbr)}?tab=activity-summary`,
    );
    await expect(this.fields).toBeVisible({ timeout: 30_000 });
  }

  /**
   * The value of the field whose label reads `label`. The feature tables keep legacy's trailing colon
   * ("Date of Last Return:"); the field's label has none, so it is dropped before matching.
   */
  private valueCell(label: string): Locator {
    // The `has:` filter must be a PAGE-rooted locator — a locator scoped to `this.fields` fails to re-root
    // inside each field. Each label is unique on the page, so page scope is safe.
    const fieldLabel = this.page.getByText(label.replace(/:\s*$/, ''), { exact: true });
    return this.fields.locator('.read-only-field', { has: fieldLabel }).locator('.read-only-field__value');
  }

  /** Assert the value rendered next to a given summary-row label. */
  async expectField(label: string, expected: string): Promise<void> {
    await expect(this.valueCell(label)).toHaveText(expected);
  }

  /**
   * Assert the tab settled WITHOUT the load-error notification (an empty roll-up is a valid, non-error
   * state). The query has exactly two mutually-exclusive terminal branches — the summary fields or the
   * "Activity summary unavailable." notification — so wait for whichever one wins the race, then assert
   * it was not the error. Anchoring on that race rather than on the fields is what makes this real: it does
   * NOT presuppose the happy path, so a load failure fails this assertion instead of being masked by a
   * prior fields-visible wait (both `open()` and the field checks require the fields). A bare `toHaveCount(0)`
   * would also pass mid-load — before either branch renders — so settle first, then check.
   */
  async expectNoError(): Promise<void> {
    await expect(this.fields.or(this.errorNotification).first()).toBeVisible({ timeout: 30_000 });
    await expect(this.errorNotification).toHaveCount(0);
  }
}
