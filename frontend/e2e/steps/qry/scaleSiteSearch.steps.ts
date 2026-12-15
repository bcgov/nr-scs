import { Given, When, Then, expect } from '../fixtures';
import { inspectionHappyPathSiteId } from '../../fixtures/qry/qry-scale-site-test-data';

/**
 * Steps for UC-QRY-004 Search Scale Sites (route /scale-sites). Read-only parameter search; the
 * "OR enter inspection #" branch either navigates to the inspection view (valid, CIMS-viewable id) or
 * surfaces an error notification (client-side rejection of a non-numeric id, or the backend not-found
 * message for an unknown id). Selectors live in pages/qry/ScaleSiteSearchPage. The inspection-view
 * landing assertion checks the URL + the target screen's heading directly (kept here rather than
 * coupling the QRY page object to the INS view page object — same convention as the scaler check-scale
 * branch).
 */

// ---- parameter search (the accordion's default "Choose your search parameters." mode) ----

Given('I am on the Scale Site Search page', async ({ scaleSiteSearchPage }) => {
  await scaleSiteSearchPage.goto();
});

When('I search scale sites by {string} of {string}', async ({ scaleSiteSearchPage }, fieldLabel, value) => {
  await scaleSiteSearchPage.fill(fieldLabel, value);
  await scaleSiteSearchPage.clickSearch();
});

When('I reset the scale site search', async ({ scaleSiteSearchPage }) => {
  await scaleSiteSearchPage.clickReset();
});

Then('the scale site results should show {int} records', async ({ scaleSiteSearchPage }, count) => {
  await expect(scaleSiteSearchPage.resultsTotal).toHaveText(`Scale Sites — ${count} match${count === 1 ? '' : 'es'}`, { timeout: 30000 });
});

Then('the scale site results should list scale site {string}', async ({ scaleSiteSearchPage }, id) => {
  await expect(scaleSiteSearchPage.scaleSiteLink(id)).toBeVisible({ timeout: 30000 });
});

Then('scale site {string} links to its scale site view', async ({ scaleSiteSearchPage }, id) => {
  await expect(scaleSiteSearchPage.scaleSiteLink(id)).toHaveAttribute('href', `/scale-sites/view/${id}`);
});

Then('the scale site results table shows the expected columns', async ({ scaleSiteSearchPage }) => {
  for (const col of [
    'Scale Site #',
    'Scale Site Name',
    'Region',
    'District',
    'Site Type',
    'Site Owner (Client / Loc)',
  ]) {
    await expect(scaleSiteSearchPage.columnHeader(col)).toBeVisible();
  }
});

Then(
  'the scale site row for {string} shows name {string}, region {string}, district {string}, site type {string} and owner {string}',
  async ({ scaleSiteSearchPage }, id, siteName, region, district, siteType, owner) => {
    await expect(scaleSiteSearchPage.scaleSiteLink(id)).toBeVisible({ timeout: 30000 });
    await expect(scaleSiteSearchPage.cell('Scale Site Name', siteName)).toBeVisible();
    await expect(scaleSiteSearchPage.cell('Region', region)).toBeVisible();
    await expect(scaleSiteSearchPage.cell('District', district)).toBeVisible();
    await expect(scaleSiteSearchPage.cell('Site Type', siteType)).toBeVisible();
    await expect(scaleSiteSearchPage.cell('Site Owner (Client / Loc)', owner)).toBeVisible();
  },
);

Then('the Create Scale Site button is available', async ({ scaleSiteSearchPage }) => {
  await expect(scaleSiteSearchPage.createScaleSiteButton).toBeVisible({ timeout: 30000 });
});

Then('the scale site owner {string} field allows entering a client number', async ({ scaleSiteSearchPage }, label) => {
  await scaleSiteSearchPage.expectClientLocFieldEditable(label);
});

Then('the scale site search should show no results', async ({ scaleSiteSearchPage }) => {
  await expect(scaleSiteSearchPage.noResults).toBeVisible({ timeout: 30000 });
});

Then('the scale site results should be empty', async ({ scaleSiteSearchPage }) => {
  await expect(scaleSiteSearchPage.resultsTotal).toHaveCount(0);
});

// ---- inspection-# branch (the "OR enter inspection #" accordion) ----

Given('a scale site inspection has been seeded', async ({ seedInspection, world }) => {
  // Seeds on the INS happy-path site (520) via the API and registers it for cleanup; its id resolves +
  // is CIMS-viewable via the inspection-# lookup, so the search navigates to the inspection view.
  world.inspectionId = await seedInspection();
});

When('I search scale sites by the seeded inspection number', async ({ scaleSiteSearchPage, world }) => {
  await scaleSiteSearchPage.enterInspectionMode();
  await scaleSiteSearchPage.fillInspection(world.inspectionId!);
  await scaleSiteSearchPage.clickSearch();
});

When('I search scale sites by inspection number {string}', async ({ scaleSiteSearchPage }, value) => {
  await scaleSiteSearchPage.enterInspectionMode();
  await scaleSiteSearchPage.fillInspection(value);
  await scaleSiteSearchPage.clickSearch();
});

Then('I should land on the scale site inspection view for the seeded inspection', async ({ page, world }) => {
  await expect(page).toHaveURL(
    new RegExp(`/scale-sites/${inspectionHappyPathSiteId}/inspections/view/${world.inspectionId}$`),
    { timeout: 30000 },
  );
  await expect(page.getByRole('heading', { name: 'Site Inspection', exact: true })).toBeVisible({ timeout: 30000 });
});

// The message may be the page's banner (a failed lookup) or an inline field error (an Inspection # that
// is not a positive whole number shows on that field, as the field-level validation does).
Then('the scale site search shows the error {string}', async ({ scaleSiteSearchPage }, message) => {
  await expect(scaleSiteSearchPage.page.getByText(message).first()).toBeVisible({ timeout: 30000 });
});

Then('no inspection lookup request should be sent', async ({ inspectionSearchCalls }) => {
  expect(inspectionSearchCalls()).toBe(0);
});

// ---- header sort (server-side, several columns at once) ----

When('I click the scale site results header {string}', async ({ scaleSiteSearchPage, world }, label) => {
  // A click adds the column ascending, turns it descending, then takes it out (nr-cbr; as Scaler Search).
  // Each click is a new search: the sort is done in the database.
  world.scaleSiteSearchUrl = (await scaleSiteSearchPage.clickSortHeader(label)).toString();
});

When('I clear the scale site results sort', async ({ scaleSiteSearchPage, world }) => {
  world.scaleSiteSearchUrl = (await scaleSiteSearchPage.clickClearSort()).toString();
});

/**
 * "SITE_NUMBER DESC" or "REGION ASC, SITE_NUMBER DESC" — the columns, most significant first, as the
 * repeated `sortBy` / `sortDirection` pairs the request carried; "none" for the default order (no sort
 * params at all, so the server orders by site #).
 */
Then('the scale site search should have been sorted by {string}', async ({ world }, expected) => {
  expect(world.scaleSiteSearchUrl, 'no scale site search was captured').toBeDefined();
  const params = new URL(world.scaleSiteSearchUrl!).searchParams;
  const sortBy = params.getAll('sortBy');
  const sortDirection = params.getAll('sortDirection');
  const actual = sortBy.map((column, at) => `${column} ${sortDirection[at] ?? 'ASC'}`).join(', ') || 'none';
  expect(actual).toBe(expected);
  // Every sort change starts again at the first page.
  expect(params.get('pageNumber')).toBe('0');
});

Then(
  'the scale site results header {string} should be sorted {string}',
  async ({ scaleSiteSearchPage }, label, direction) => {
    await expect(scaleSiteSearchPage.sortHeaderCell(label)).toHaveAttribute('aria-sort', direction);
  },
);

Then('the scale site results should list sites {string} in that order', async ({ scaleSiteSearchPage }, ids) => {
  const expected = String(ids).split(',').map((id: string) => id.trim());
  await expect(scaleSiteSearchPage.siteNumberCells()).toHaveText(expected, { timeout: 30000 });
});

Then('the scale site results offer no Clear sort', async ({ scaleSiteSearchPage }) => {
  await expect(scaleSiteSearchPage.clearSortButton).toHaveCount(0);
});
