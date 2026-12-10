import { Given, When, Then, expect } from '../fixtures';
import { MarkSiteDesignationSearchPage } from '../../pages/qry/MarkSiteDesignationSearchPage';
import {
  searchTimberMarkWithResults,
  noMatchTimberMark,
  searchResultColumns,
  searchRequiredMessage,
  percentWildcardMessage,
  underscoreWildcardMessage,
} from '../../fixtures/qry/qry-mark-site-designation-test-data';

/**
 * Steps for UC-QRY-005 Search Mark Site Designations (route /mark-site-designations, page
 * pages/Queries/MarkSiteDesignations). Read-only timber-mark search: the form and a `?timberMark=` link
 * (the Scale Site MSD tab) take the identical param-driven path. Selectors live in
 * pages/qry/MarkSiteDesignationSearchPage. Client-side guards (required / % / _ wildcard) are proven to
 * dispatch NO search request via `searchMsdCalls` (the MSD-domain GET /mark-site-designations/search spy).
 * The MSD-view landing assertion checks the URL + the view screen's heading directly (same convention as
 * the scale-site → inspection-view and scaler → check-scale branches: don't couple the QRY page object to
 * the MSD view page object).
 */

Given('I am on the Mark Site Designation Search page', async ({ markSiteDesignationSearchPage }) => {
  await markSiteDesignationSearchPage.goto();
});

Given('I open the Mark Site Designation Search page with timber mark {string} in the URL', async ({ markSiteDesignationSearchPage }, mark) => {
  await markSiteDesignationSearchPage.gotoWithTimberMark(mark);
});

// The Scale Site MSD tab links here with the marks-present fixture mark, so the auto-search path uses it.
Given('I arrive at the Mark Site Designation Search with a designated timber mark in the URL', async ({ markSiteDesignationSearchPage }) => {
  await markSiteDesignationSearchPage.gotoWithTimberMark(searchTimberMarkWithResults);
});

When('I search mark site designations by the timber mark with results', async ({ markSiteDesignationSearchPage }) => {
  await markSiteDesignationSearchPage.search(searchTimberMarkWithResults);
});

When('I search mark site designations by timber mark {string}', async ({ markSiteDesignationSearchPage }, mark) => {
  await markSiteDesignationSearchPage.search(mark);
});

When('I search mark site designations for a mark that matches nothing', async ({ markSiteDesignationSearchPage }) => {
  await markSiteDesignationSearchPage.search(noMatchTimberMark);
});

When('I submit the mark site designation search with no timber mark', async ({ markSiteDesignationSearchPage }) => {
  await markSiteDesignationSearchPage.clickSearch();
});

When('I reset the mark site designation search', async ({ markSiteDesignationSearchPage }) => {
  await markSiteDesignationSearchPage.clickReset();
});

Then('the mark site designation results list the searched timber mark', async ({ markSiteDesignationSearchPage }) => {
  await expect(
    markSiteDesignationSearchPage.timberMarkCell(searchTimberMarkWithResults).first(),
  ).toBeVisible({ timeout: 30000 });
});

Then('the mark site designation results table shows the expected columns', async ({ markSiteDesignationSearchPage }) => {
  for (const col of searchResultColumns) {
    await expect(markSiteDesignationSearchPage.columnHeader(col)).toBeVisible({ timeout: 30000 });
  }
});

Then('each MSD # is a link to its mark site designation view', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.firstMsdLink()).toHaveAttribute(
    'href',
    /\/mark-site-designations\/view\?haulingMarkAuthorizationId=\d+/,
    { timeout: 30000 },
  );
});

Then('the Create MSD button is available', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.createMsdButton).toBeVisible({ timeout: 30000 });
});

When('I open the first mark site designation from the results', async ({ markSiteDesignationSearchPage }) => {
  await markSiteDesignationSearchPage.firstMsdLink().click();
});

Then('I land on the mark site designation view screen', async ({ page }) => {
  await expect(page).toHaveURL(/\/mark-site-designations\/view\?haulingMarkAuthorizationId=\d+/, { timeout: 30000 });
  // The view's title names the record ("Mark Site Designation 2681").
  await expect(page.getByRole('heading', { level: 1, name: /^Mark Site Designation \d+$/ })).toBeVisible({ timeout: 30000 });
});

Then('the mark site designation search shows the No-results empty state', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.noResults).toBeVisible({ timeout: 30000 });
});

Then('the mark site designation search shows the required-timber-mark error', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.errorMessage(searchRequiredMessage)).toBeVisible({ timeout: 30000 });
});

Then('the mark site designation search rejects the percent wildcard', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.errorMessage(percentWildcardMessage)).toBeVisible({ timeout: 30000 });
});

Then('the mark site designation search rejects the underscore wildcard', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.errorMessage(underscoreWildcardMessage)).toBeVisible({ timeout: 30000 });
});

Then('no mark site designation search request should be sent', async ({ searchMsdCalls }) => {
  expect(searchMsdCalls()).toBe(0);
});

Then('the mark site designation results should be cleared', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.initialEmptyState).toHaveCount(0, { timeout: 30000 });
});

// ---- header sort (server-side, several columns at once) ----

When('I click the mark site designation results header {string}', async ({ markSiteDesignationSearchPage, world }, label) => {
  // A click adds the column ascending, turns it descending, then takes it out (nr-cbr; as Scale Site Search).
  // Each click is a new search: the sort is done in the database.
  world.msdSearchUrl = (await markSiteDesignationSearchPage.clickSortHeader(label)).toString();
});

When('I clear the mark site designation results sort', async ({ markSiteDesignationSearchPage, world }) => {
  world.msdSearchUrl = (await markSiteDesignationSearchPage.clickClearSort()).toString();
});

/** "EXPIRY_DATE DESC" or "EXPIRY_DATE ASC, MSD_NUMBER DESC" → [column, descending] pairs. */
const parseSort = (spec: string): [string, boolean][] =>
  spec === 'none'
    ? []
    : spec.split(',').map((part) => {
        const [column, direction = 'ASC'] = part.trim().split(/\s+/);
        return [MarkSiteDesignationSearchPage.sortColumn(column), direction.toUpperCase() === 'DESC'];
      });

/**
 * "EXPIRY_DATE DESC" or "EXPIRY_DATE ASC, MSD_NUMBER DESC" — the columns, most significant first, as the
 * repeated `sortBy` / `sortDirection` pairs the request carried; "none" for the default order (no sort
 * params at all, so the server orders by timber mark, then MSD #).
 */
Then('the mark site designation search should have been sorted by {string}', async ({ world }, expected) => {
  expect(world.msdSearchUrl, 'no mark site designation search was captured').toBeDefined();
  const params = new URL(world.msdSearchUrl!).searchParams;
  const sortBy = params.getAll('sortBy');
  const sortDirection = params.getAll('sortDirection');
  const actual = sortBy.map((column, at) => `${column} ${sortDirection[at] ?? 'ASC'}`).join(', ') || 'none';
  expect(actual).toBe(expected);
  // Every sort change starts again at the first page.
  expect(params.get('pageNumber')).toBe('0');
});

Then(
  'the mark site designation results header {string} should be sorted {string}',
  async ({ markSiteDesignationSearchPage }, label, direction) => {
    await expect(markSiteDesignationSearchPage.sortHeaderCell(label)).toHaveAttribute('aria-sort', direction);
  },
);

/**
 * The rows on screen are in this order — "EXPIRY_DATE DESC, MSD_NUMBER ASC", each column breaking the ties
 * of the one before. Checked as an ordering over whatever rows the mark has rather than as pinned MSD #s,
 * which differ between the seeded database and DEV. Dates are ISO text, which sorts in date order; MSD #s
 * are compared as numbers; other text by code point, as the database's binary collation.
 */
Then(
  'the mark site designation results should be in {string} order',
  async ({ markSiteDesignationSearchPage }, spec) => {
    const order = parseSort(spec);
    // Text as Oracle's default binary collation orders it (code points), not the browser's locale.
    const compare = (column: string, a: string, b: string): number => {
      if (column === 'MSD_NUMBER') return Number(a) - Number(b);
      return a < b ? -1 : Number(a > b);
    };
    /** The first pair of rows out of order, or null. Re-read until it holds: a re-sort re-renders. */
    const firstDisorder = async (): Promise<string | null> => {
      const ids = await markSiteDesignationSearchPage.cells('MSD_NUMBER').allTextContents();
      if (ids.length < 2) return `only ${ids.length} row(s) on screen; the ordering check needs two`;
      const columns = await Promise.all(
        order.map(([column]) => markSiteDesignationSearchPage.cells(column).allTextContents()),
      );
      for (let row = 1; row < ids.length; row += 1) {
        for (let at = 0; at < order.length; at += 1) {
          const [column, descending] = order[at];
          const cmp = compare(column, (columns[at][row - 1] ?? '').trim(), (columns[at][row] ?? '').trim());
          if (cmp === 0) continue;
          if (descending ? cmp < 0 : cmp > 0) {
            return `MSD ${ids[row - 1]} and MSD ${ids[row]} are out of "${spec}" order on ${column}`;
          }
          break;
        }
      }
      return null;
    };
    await expect.poll(firstDisorder, { timeout: 30000 }).toBeNull();
  },
);

Then('the mark site designation results offer no Clear sort', async ({ markSiteDesignationSearchPage }) => {
  await expect(markSiteDesignationSearchPage.clearSortButton).toHaveCount(0);
});
