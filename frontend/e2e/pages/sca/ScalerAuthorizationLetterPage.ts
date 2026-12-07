import { type Locator, type Page, expect } from '@playwright/test';

import { loginAsMockScsUser, clientSideNavigate } from '../common/authNav';

/**
 * Page object for the Scaler Authorization letter options screen (UC-RPT-007). Route
 * /scaler-authorizations/{letterId}/letter (pages/Letters/ScalerAuthorizationLetter → shared
 * LetterOptionsPage — the same form the MSD letter uses). Reached from the view's "Create Letter". Titled
 * "Scaler Authorization {id} Letter", with Cancel and "Send / View Letter" in the title bar.
 *
 * SCOPE: drives the CLIENT-SIDE email/preview validation that LetterOptionsPage.handleSend runs BEFORE the generate
 * request. Letter *creation* (POST /{id}/letter → Jasper) is env-blocked (same as MSD — see defects.md), so
 * no generation is asserted; opening the sample record's options + submitting an invalid form mutates
 * nothing. Controls (shared ReportOutputOptions): #email-recipient, #preview-no radio, "Send / View Letter",
 * and the .report-output-email-error message slot.
 */
export class ScalerAuthorizationLetterPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly emailInput: Locator;
  readonly previewNoRadioLabel: Locator;
  readonly sendButton: Locator;
  readonly emailError: Locator;
  readonly signatureBlockSelect: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { level: 1, name: /^Scaler Authorization \d+ Letter$/ });
    this.emailInput = page.locator('#email-recipient');
    this.previewNoRadioLabel = page.locator('label[for="preview-no"]');
    // The page's actions sit in its title bar (`.page-title-actions`).
    this.sendButton = page.locator('.page-title-actions').getByRole('button', { name: 'Send / View Letter' });
    // ReportOutputOptions' inline email/preview validation slot (role="alert").
    this.emailError = page.locator('.report-output-email-error');
    // The letter's signature-block picker (Carbon Select → native <select>, empty option value=''). With
    // real data the default (unfiltered) signatory search returns blocks, so this auto-selects the first;
    // clearing it to '' makes LetterOptionsPage.handleSend raise "Signature block is required." before POST.
    this.signatureBlockSelect = page.locator('#signature-blocks-select');
  }

  /** Any shown error text (a field's message, or the submit-failure notification's subtitle). */
  formError(text: string): Locator {
    return this.page.getByText(text, { exact: false });
  }

  /**
   * A client-side failure on the signature-block picker: the message under the select (marked invalid), and
   * no "Unable to submit report" banner — that banner is kept for a failed send.
   */
  async expectSignatureBlockError(message: string): Promise<void> {
    await expect(this.signatureBlockSelect).toHaveAttribute('aria-invalid', 'true');
    await expect(this.page.locator('.cds--form-requirement').filter({ hasText: message })).toBeVisible();
    await expect(this.page.locator('.cds--inline-notification--error')).toHaveCount(0);
  }

  async clearSignatureBlock(): Promise<void> {
    await this.signatureBlockSelect.selectOption('');
  }

  async open(letterId: string): Promise<void> {
    await loginAsMockScsUser(this.page);
    await clientSideNavigate(this.page, `/scaler-authorizations/${encodeURIComponent(letterId)}/letter`);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  async setEmail(value: string): Promise<void> {
    await this.emailInput.fill(value);
  }

  async setPreviewNo(): Promise<void> {
    await this.previewNoRadioLabel.click();
  }

  async clickSend(): Promise<void> {
    await this.sendButton.click();
  }
}
