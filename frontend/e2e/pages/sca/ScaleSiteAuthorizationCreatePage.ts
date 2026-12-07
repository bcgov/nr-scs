import { type Page, type Locator, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate, setDateField } from '../common/authNav';

/**
 * Page object for the Scale Site Authorization CREATE screen (route /scale-site-authorizations/create).
 * All DOM selectors live here; steps call these methods.
 *
 * One step (mirrors the Scaler Authorization create form): the basics (Scale Site #, Effective/Expiry dates,
 * Expected Annual Scale Volume) and the Conditions section (Condition # add, Template apply) render together
 * on load. The ONLY write (POST /api/scale-site-authorizations) fires from "Save", which validates the whole
 * form first (errors inline, no banner). On success the app navigates to /scale-site-authorizations/view/{id}.
 * The Scale Site record's Site Authorizations tab opens this page with ?scaleSiteIdNmbr= prefilled.
 *
 * Field ids (pages/Create/ScaleSiteAuthorization/index.tsx): #scale-site-number (a type-ahead combo box —
 * ScaleSiteCombo, no Search button; `fill()` sets the site # as typed, uppercased on save),
 * #effective-date, #expiry-date (DateInput YYYY-MM-DD), #expected-annual-scale-volume (numeric text). The
 * conditions section (AuthorizationConditionsSection classCode 'SIA') has #condition-id + Add, #template-select
 * + Apply. The title "Add Scale Site Authorization" carries Cancel and Save; there is no Back or Reset.
 * "Save" is clicked via the shared step (steps/common/formActions.steps.ts).
 */

export type ScaleSiteAuthBasics = {
  scaleSiteNumber: string;
  effectiveDate: string;
  expiryDate: string;
  expectedVolume: string;
};

export const BASICS_FIELD_BY_LABEL: Record<string, keyof ScaleSiteAuthBasics> = {
  'Scale Site #': 'scaleSiteNumber',
  'Effective Date': 'effectiveDate',
  'Expiry Date': 'expiryDate',
  'Expected Annual Scale Volume': 'expectedVolume',
};

export class ScaleSiteAuthorizationCreatePage {
  readonly page: Page;
  readonly heading: Locator;
  readonly scaleSiteNumber: Locator;
  readonly effectiveDate: Locator;
  readonly expiryDate: Locator;
  readonly expectedVolume: Locator;
  readonly saveRecordButton: Locator;
  readonly cancelButton: Locator;
  readonly conditionInput: Locator;
  readonly conditionAddButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Add Scale Site Authorization' });
    this.scaleSiteNumber = page.locator('#scale-site-number');
    this.effectiveDate = page.locator('#effective-date');
    this.expiryDate = page.locator('#expiry-date');
    this.expectedVolume = page.locator('#expected-annual-scale-volume');
    this.saveRecordButton = page.getByRole('button', { name: 'Save', exact: true });
    this.cancelButton = page.getByRole('button', { name: 'Cancel', exact: true });
    this.conditionInput = page.locator('#condition-id');
    // exact: true is load-bearing — the conditions section's own add-by-number button is exactly "Add".
    this.conditionAddButton = page.getByRole('button', { name: 'Add', exact: true });
  }

  async goto(): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, '/scale-site-authorizations/create');
    await expect(this.heading).toBeVisible();
  }

  /**
   * Open the Scale Site record's Site Authorizations tab and click its "Add Authorization", which navigates
   * here with ?scaleSiteIdNmbr= (the site prefilled) and the breadcrumb trail back to the record.
   */
  async openFromSiteAuthorizationsTab(scaleSiteIdNmbr: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, `/scale-sites/view/${encodeURIComponent(scaleSiteIdNmbr)}?tab=authorizations`);
    const add = this.page.getByRole('button', { name: 'Add Authorization' });
    // The Scale Site view's queries can be slow under parallel load (see ScaleSiteAuthorizedScalersTabPage).
    await expect(add).toBeVisible({ timeout: 30000 });
    await add.click();
    await expect(this.heading).toBeVisible();
  }

  /** Apply only the provided basics (a field left '' is not filled — the "missing" case). */
  async fillBasics(values: Partial<ScaleSiteAuthBasics>): Promise<void> {
    if (values.scaleSiteNumber !== undefined && values.scaleSiteNumber !== '') {
      await this.scaleSiteNumber.fill(values.scaleSiteNumber);
    }
    if (values.effectiveDate) await setDateField(this.page, '#effective-date', values.effectiveDate);
    if (values.expiryDate) await setDateField(this.page, '#expiry-date', values.expiryDate);
    if (values.expectedVolume !== undefined && values.expectedVolume !== '') {
      await this.expectedVolume.fill(values.expectedVolume);
    }
  }

  async clickSaveRecord(): Promise<void> {
    await this.saveRecordButton.click();
  }

  /** Cancel returns the way the user came (the caller's `backTo`, else history back) with nothing saved. */
  async clickCancel(): Promise<void> {
    await this.cancelButton.click();
  }

  /** Enter a condition number and click Add (the conditions section renders with the page). */
  async addConditionById(conditionId: string): Promise<void> {
    await this.conditionInput.fill(conditionId);
    await this.conditionAddButton.click();
  }

  /**
   * The created record's id, read from the post-save redirect (/scale-site-authorizations/view/{id}).
   * Waits web-first for the navigation.
   */
  async createdId(): Promise<string> {
    await expect(this.page).toHaveURL(/\/scale-site-authorizations\/view\/\d+/);
    const segs = new URL(this.page.url()).pathname.split('/').filter(Boolean);
    const id = segs[segs.length - 1];
    if (!id) throw new Error(`No scale site authorization id in view URL: ${this.page.url()}`);
    return id;
  }

  /** Happy-path create: fill basics, optionally add a condition, then Save. */
  async createRecord(values: Partial<ScaleSiteAuthBasics>, conditionId?: string): Promise<void> {
    await this.fillBasics(values);
    await expect(this.conditionInput).toBeVisible(); // the conditions section renders with the page
    if (conditionId) {
      await this.addConditionById(conditionId);
      await expect(this.page.getByRole('cell', { name: conditionId, exact: true })).toBeVisible();
    }
    await this.clickSaveRecord();
  }
}
