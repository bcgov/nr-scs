import { When, expect } from '../fixtures';

/**
 * Cross-domain form-action button clicks. "Save" is the primary title action (beside Cancel) on the MSD,
 * Scaler Authorization and Scale Site Authorization create screens (each a single step: Save validates the
 * whole form), so it is a generic click-by-role here rather than duplicated per domain. No domain
 * vocabulary — the button's accessible name is stable across these forms. The calling feature's own
 * assertions prove the right screen/effect; this step only performs the click.
 */

// exact: "Save" is the page's primary; a substring match would also take any "Save …" button.
When('I click Save', async ({ page }) => {
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeVisible();
  await save.click();
});
