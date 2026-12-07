import { Then, expect } from '../fixtures';

/**
 * Cross-domain assertion steps — no SCS/CHK vocabulary, reusable by any feature. Domain-specific
 * assertions (banners, read-backs, field gating) live under steps/<domain>/.
 */

Then('I should see the error {string}', async ({ page }, message) => {
  // .first(): some SCS forms surface the same message in BOTH the error banner and the field's inline
  // text (2 matches) — asserting the message is visible somewhere is the intent, so avoid a strict-mode
  // violation on the legitimate duplicate.
  await expect(page.getByText(message).first()).toBeVisible();
});

// The negative mirror: a boundary value must NOT trip the rule (asserted after the action that would show it).
Then('I should not see the error {string}', async ({ page }, message) => {
  await expect(page.getByText(message, { exact: true })).toHaveCount(0);
});

Then('I should be returned to {string}', async ({ page }, target) => {
  const re = new RegExp(`${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  await expect(page).toHaveURL(re);
});
