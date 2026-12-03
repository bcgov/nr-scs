import { When, expect } from '../fixtures';

/**
 * Cross-domain form-action button clicks. "Add Conditions" and then "Save" are the same primary title
 * actions (beside Cancel) on the MSD, Scaler Authorization and Scale Site Authorization create screens (and any future authorization create form that reuses
 * the two-step reveal), so they are generic clicks-by-role here rather than duplicated per domain. No
 * domain vocabulary — the button's accessible name is stable across these forms. The calling feature's own
 * assertions prove the right screen/effect; this step only performs the click.
 */

When('I click Add Conditions', async ({ page }) => {
  await page.getByRole('button', { name: 'Add Conditions' }).click();
});

// exact: "Save" is the page's primary; a substring match would also take any "Save …" button.
When('I click Save', async ({ page }) => {
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeVisible();
  await save.click();
});
