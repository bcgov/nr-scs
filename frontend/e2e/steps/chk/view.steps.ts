import { Given, Then, When, expect } from '../fixtures';
import { checkScaleLicenceLinkHref } from '../../pages/chk/checkScaleDetailShared';
import {
  detailCheckScaleMissingId,
  detailCheckScaleViewListed,
  detailCheckScaleViewNonLegacyId,
} from '../../fixtures/chk/chk-test-data';

/**
 * Steps for the DETAIL (HBCS) Check Scale VIEW flow (UC-CHK-003) — the read-only view screen
 * /check-scales/view/{id} and its re-grounded "list" entry points (the scaler / scale-site Check
 * Scales tabs). This UC is read-only: every scenario opens a permanent seed record and asserts the
 * display, so nothing mutates and the records are safe to share in parallel.
 *
 * Reuses (do NOT redefine here): `Given I am viewing the legacy check scale` +
 * `Then the Edit Check Scale button should be hidden` (steps/chk/detail-update.steps.ts),
 * `Then I should see the error {string}` (steps/common/assertions.steps.ts).
 */

// ---- open the re-grounded list (scaler / scale-site Check Scales tab) ----

Given("I am on scaler {string}'s Check Scales tab", async ({ checkScaleListPage }, scalerLicenceNo) => {
  await checkScaleListPage.gotoScalerCheckScales(scalerLicenceNo);
});

Given("I am on scale site {string}'s Check Scales tab", async ({ checkScaleListPage }, scaleSiteIdNmbr) => {
  await checkScaleListPage.gotoScaleSiteCheckScales(scaleSiteIdNmbr);
});

When('I open check scale {string} from the list', async ({ checkScaleListPage }, id) => {
  await checkScaleListPage.openCheckScale(id);
});

When('I set the Check Scales filter to {string}', async ({ checkScaleListPage }, value) => {
  await checkScaleListPage.setScalerFilter(value);
});

Then('the Check Scales list should be empty', async ({ checkScaleListPage }) => {
  await expect(checkScaleListPage.emptyState).toBeVisible();
});

// ---- open the view screen directly ----

Given('I am viewing the non-legacy check scale', async ({ checkScaleViewPage }) => {
  await checkScaleViewPage.goto(detailCheckScaleViewNonLegacyId);
});

Given('I am viewing a non-existent check scale', async ({ checkScaleViewPage }) => {
  await checkScaleViewPage.gotoExpectingError(detailCheckScaleMissingId);
});

// ---- view actions ----

When('I follow the breadcrumb back from the view', async ({ checkScaleViewPage }) => {
  await checkScaleViewPage.previousCrumb.click();
});

// ---- assertions ----

Then('I should be on the check scale view page for {string}', async ({ page, checkScaleViewPage }, id) => {
  await expect(page).toHaveURL(new RegExp(`/check-scales/view/${id}$`));
  await expect(checkScaleViewPage.heading).toBeVisible();
});

Then("the listed check scale's header fields are displayed read-only", async ({ checkScaleViewPage }) => {
  const d = detailCheckScaleViewListed;
  // Check Scale # tombstone line.
  await expect(checkScaleViewPage.checkScaleIdText).toContainText(d.id);
  // Scaler licences render as links to the scaler summary (view-mode affordance).
  // The link sits inside the ReadOnlyField's value.
  const checkLink = checkScaleViewPage.fieldLink('Check Scaler Licence #');
  await expect(checkLink).toHaveText(d.checkScalerLicenceNo);
  await expect(checkLink).toHaveAttribute('href', checkScaleLicenceLinkHref(d.checkScalerLicenceNo));
  const origLink = checkScaleViewPage.fieldLink('Original Scaler Licence #');
  await expect(origLink).toHaveText(d.originalScalerLicenceNo);
  await expect(origLink).toHaveAttribute('href', checkScaleLicenceLinkHref(d.originalScalerLicenceNo));
  // Site + comment render as read-only values (ReadOnlyField text, not inputs).
  await expect(checkScaleViewPage.field('Scale Site #')).toHaveText(d.scaleSiteIdNmbr);
  await expect(checkScaleViewPage.field('Check Scaler Comment')).toHaveText(d.comment);
});

Then('the check scale data fields are still displayed read-only', async ({ checkScaleViewPage }) => {
  // Record-agnostic: proves the data still renders as read-only values (used by the legacy-record
  // scenario) — ReadOnlyField text with something in it, and no input anywhere in the details card.
  await expect(checkScaleViewPage.field('Check Scale Type')).toBeVisible();
  await expect(checkScaleViewPage.field('Check Scale Type')).toHaveClass(/read-only-field__value/);
  await expect(checkScaleViewPage.field('Scale Site #')).toHaveText(/\S/);
  await expect(
    checkScaleViewPage.page.getByTestId('check-scale-details').locator('input, select, textarea'),
  ).toHaveCount(0);
});

Then(
  'the Check Scale Summary table shows the Original, Check, Difference, and Variance % rows',
  async ({ checkScaleViewPage }) => {
    await expect(checkScaleViewPage.summaryRowLabel('Original:')).toBeVisible();
    await expect(checkScaleViewPage.summaryRowLabel('Check:')).toBeVisible();
    await expect(checkScaleViewPage.summaryRowLabel('Difference:')).toBeVisible();
    await expect(checkScaleViewPage.summaryRowLabel('Variance %:')).toBeVisible();
    await expect(
      checkScaleViewPage.summaryTable.getByRole('columnheader', { name: 'Net Value' }),
    ).toBeVisible();
  },
);

Then("the Species Product Grade Summary lists the check scale's species rows", async ({ checkScaleViewPage }) => {
  // Record-agnostic: assert the Species Product Grade Summary renders at least one species row. (S01 and
  // S02 open DIFFERENT real records — 145988 has 1 species row, 145849 has 11 — so an exact fixture count
  // no longer fits both; presence of ≥1 row is the shared, meaningful assertion.)
  await expect(checkScaleViewPage.speciesRows().first()).toBeVisible();
});

Then('the Edit Check Scale button is present, with no Back button', async ({ checkScaleViewPage }) => {
  await expect(checkScaleViewPage.editButton).toBeVisible();
  // nr-cbr: no Back button; the breadcrumb is the way back.
  await expect(checkScaleViewPage.backButton).toHaveCount(0);
  await expect(checkScaleViewPage.previousCrumb).toBeVisible();
});

Then('the Edit Check Scale button should be enabled', async ({ checkScaleViewPage }) => {
  await expect(checkScaleViewPage.editButton).toBeEnabled();
});

Then('the Delete button should be hidden', async ({ checkScaleViewPage }) => {
  // Once the record has loaded (goto waits for it), so absence is not just "not rendered yet".
  await expect(checkScaleViewPage.checkScaleIdText).toBeVisible();
  await expect(checkScaleViewPage.deleteButton).toHaveCount(0);
});

Then('the check scale is marked as a legacy record', async ({ checkScaleViewPage }) => {
  await expect(checkScaleViewPage.legacyTag).toHaveText('Legacy record');
  await expect(checkScaleViewPage.legacyNotice).toContainText(
    "This check scale was imported from the previous system and can't be edited or deleted.",
  );
});

Then('the Delete button should be enabled', async ({ checkScaleViewPage }) => {
  await expect(checkScaleViewPage.deleteButton).toBeEnabled();
});

Then('every check scale record action is present, with no Add Check Scale', async ({ checkScaleViewPage }) => {
  // The mock user holds every permission, so every record action renders: the page actions beside the
  // title, Edit first. There is no Back button (the breadcrumb is the way back, as nr-cbr), and no Add
  // Check Scale (that is the Scaler's Check Scales tab's and the Create menu's). Not legacy: no tag.
  await expect(checkScaleViewPage.backButton).toHaveCount(0);
  await expect(checkScaleViewPage.editButton).toBeVisible();
  await expect(checkScaleViewPage.createLetterButton).toBeVisible();
  await expect(checkScaleViewPage.deleteButton).toBeVisible();
  await expect(checkScaleViewPage.addCheckScaleButton).toHaveCount(0);
  await expect(checkScaleViewPage.legacyTag).toHaveCount(0);
});

Then('I should be on scaler {string} record', async ({ page }, scalerLicenceNo) => {
  await expect(page).toHaveURL(new RegExp(`/scalers/view/${scalerLicenceNo}`));
});
