import { Given, When, Then, expect } from '../fixtures';

import { INDUSTRY_SCALER_ROLE } from '../../fixtures/security/industry-scaler-test-data';
import {
  SCALE_SITE_OWNER_ROLE,
  SYS_ADMIN_ROLE,
  apiAuthorizedScaleSiteId,
  apiBridgeSeedScaleSiteId,
  authorizedScaleSiteId,
  bridgeSeedScaleSiteId,
  bridgedScalerLicenceNo,
  expectedNavLinks,
  hiddenNavGroups,
  hiddenNavLinks,
  ownClientNumber,
  ownScaleSiteId,
  ownScalerLicenceNo,
  ownedScaleSiteIds,
  permissionProbeScalerLicenceNo,
  permissionProbeSeedScaleSiteId,
  otherClientNumber,
  otherScalerLicenceNo,
  otherSiteOwnerClientNumber,
  readableScaleSiteTabs,
  readableScalerTabs,
  unentitledScaleSiteId,
  withheldScaleSiteTab,
  withheldScalerTabs,
} from '../../fixtures/security/scale-site-owner-test-data';

/**
 * All three levels for `SCS_OWNER`, plus its client-scoping axis, in one file.
 *
 * **Why a separate file rather than parameterising the industry-scaler steps.** Every step there that
 * touches data imports *that* role's anchors — `the client filter should be locked to my own client`
 * asserts the value `00048273`. Reusing those phrases for this role would assert the wrong client while
 * still passing on the generic ones, which is the worst kind of green. So this file redefines any step
 * that reads fixture data, and the genuinely role-agnostic steps are reused untouched:
 * `I browse directly to {string}`, `I should stay on {string}`,
 * `I should be refused with the unauthorized page`, `the API should allow it / refuse it / refuse it with
 * 403`, `the same call should succeed for a system administrator`, `the {string} menu should be offered`,
 * `the {string} control should (not) be offered`, `I open the side navigation`, `I open the Scalers query
 * page`, `the record should load`, and `I should be told I have no access to that record`.
 *
 * Visibility, not presence, is asserted throughout — Carbon mounts modal contents (Save Record, Confirm
 * Delete) into the DOM while hidden, so a presence check reports write controls this role is correctly
 * never shown. See the industry-scaler `defects.md` V1.
 */

// =============================================================================== GUI level

When('I open my own scale site record', async ({ roleSession }) => {
  await roleSession.visit(`/scale-sites/view/${ownScaleSiteId}`);
});

When('I open my own scale site record on the {string} tab', async ({ roleSession }, tab) => {
  await roleSession.visit(`/scale-sites/view/${ownScaleSiteId}?tab=${tab}`);
});

Then('the Queries menu should offer exactly the scale site owner screens', async ({ roleSession }) => {
  await roleSession.openNavGroup('Queries');
  for (const link of expectedNavLinks) {
    await expect(
      roleSession.navLink(link),
      `Queries should offer "${link}" — roles-permissions.md §3 grants it to OWN`,
    ).toBeVisible();
  }
  for (const link of hiddenNavLinks) {
    await expect(
      roleSession.navLink(link),
      `Queries must NOT offer "${link}" — the OWN column is "-" for it. (Mark Site Designations is the ` +
        `one to watch: §3.D grants the MSD *tab* on a site record, §3.F withholds the standalone screen.)`,
    ).toBeHidden();
  }
});

Then('no restricted menu should be offered to a scale site owner', async ({ roleSession }) => {
  for (const group of hiddenNavGroups) {
    await expect(
      roleSession.navGroup(group),
      `the "${group}" menu must not render — every screen under it is "-" for OWN`,
    ).toBeHidden();
  }
});

Then('the scale site record should offer every readable tab', async ({ roleSession }) => {
  for (const tab of readableScaleSiteTabs) {
    await expect(
      roleSession.tab(tab),
      `the "${tab}" tab is "R (ltd)" for OWN in §3.D and must be readable`,
    ).toBeVisible();
  }
});

Then('the scale site record should not offer the Risk Rating tab', async ({ roleSession }) => {
  await expect(
    roleSession.tab(withheldScaleSiteTab),
    '"Scale Site Record – Risk Rating Criteria" is "-" for OWN (granted only to DSM/RSM/ADM as CR)',
  ).toBeHidden();
});

Then('the scale site record should offer the Risk Rating tab', async ({ roleSession }) => {
  await expect(roleSession.tab(withheldScaleSiteTab)).toBeVisible();
});

// --- the owner's own scaler record (decided 2026-12-15) ---

When('I open my own scaler record as a scale site owner', async ({ roleSession }) => {
  await roleSession.visit(`/scalers/view/${ownScalerLicenceNo}`);
});

Then('my own scaler record should offer only its Summary and Exams tabs', async ({ roleSession }) => {
  for (const tab of readableScalerTabs) {
    await expect(
      roleSession.tab(tab),
      `the owner reads its own scaler's "${tab}" tab — RolePermissions.scaleSiteOwner() decision 1`,
    ).toBeVisible({ timeout: 30_000 });
  }
  for (const tab of withheldScalerTabs) {
    await expect(
      roleSession.tab(tab),
      `the scaler's "${tab}" tab is withheld from OWN, even on its own scaler record`,
    ).toBeHidden();
  }
});

// --- the Authorized Scalers tab: licence numbers only (business decision, 2026-12-15) ---

When('I open the Authorized Scalers tab of the site that scaler is authorized at', async ({ roleSession }) => {
  await roleSession.visit(`/scale-sites/view/${permissionProbeSeedScaleSiteId}?tab=authorized-scalers`);
});

/**
 * The owner sees the scalers at its site as licence numbers only: no Name column (the API sends no name
 * either), and the licence # as plain text, since the owner opens no scaler record.
 */
Then('the authorized scaler should be listed by licence number only', async ({ roleSession }) => {
  const table = roleSession.page.getByRole('table', { name: 'Authorized scalers' });
  await expect(
    table.getByRole('cell', { name: permissionProbeScalerLicenceNo, exact: true }),
    `scaler ${permissionProbeScalerLicenceNo} is authorized at site ${permissionProbeSeedScaleSiteId}, so its ` +
      'licence # must be listed — an empty tab would make the checks below pass for the wrong reason',
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    table.getByRole('link', { name: permissionProbeScalerLicenceNo, exact: true }),
    'the licence # must not link to the scaler record, which an owner may not open',
  ).toHaveCount(0);
  await expect(
    table.getByRole('columnheader', { name: 'Name' }),
    "an owner must not be shown the scalers' names",
  ).toHaveCount(0);
});

Then('the authorized scaler should be listed with its name and record link', async ({ roleSession }) => {
  const table = roleSession.page.getByRole('table', { name: 'Authorized scalers' });
  await expect(
    table.getByRole('link', { name: permissionProbeScalerLicenceNo, exact: true }),
    "the licence # links to the record for an administrator — otherwise the owner's unlinked cell proves nothing",
  ).toBeVisible({ timeout: 30_000 });
  await expect(table.getByRole('columnheader', { name: 'Name' })).toBeVisible();
});

// --- the Contacts tab: the column-removal case ---

/**
 * `ContactsTab` renders the Primary and Additional sections as two tables sharing one `aria-label`, so
 * every assertion here counts rather than matching one element. Site `019V` has one contact of each kind,
 * which is why it is the anchor: it exercises both sections at once.
 */
Then("the contacts table should list my site's contacts", async ({ scaleSiteContactsTab }) => {
  await expect(
    scaleSiteContactsTab.contactNameLink('IB SMITH'),
    `site ${ownScaleSiteId} must still show its contacts — gating hides controls, never the data. An ` +
      `empty tab would make the row-action denial below pass for the wrong reason`,
  ).toBeVisible({ timeout: 30_000 });
  expect(
    await scaleSiteContactsTab.tables.count(),
    'both the Primary and Additional contact sections must render for this anchor — it has one contact ' +
      'of each kind. Exact, not >0: if the Additional section stopped rendering, the row-action denials ' +
      'below would pass without ever seeing the table that could carry a leaked Edit button',
  ).toBe(2);
});

Then('the contacts table should offer no row actions', async ({ scaleSiteContactsTab }) => {
  await expect(
    scaleSiteContactsTab.actionsColumnHeaders,
    'the Actions column must be dropped entirely for a read-only role — header included, not rendered ' +
      'as a headed column of empty cells',
  ).toHaveCount(0);
  await expect(scaleSiteContactsTab.editRowButtons).toHaveCount(0);
  await expect(scaleSiteContactsTab.deleteRowButtons).toHaveCount(0);
});

Then('the contacts table should offer row actions', async ({ scaleSiteContactsTab }) => {
  // Waits rather than asserting a snapshot count: the tab loads its contacts lazily.
  await expect(
    scaleSiteContactsTab.contactNameLink('IB SMITH'),
    'the contacts must load before the Actions column can be asserted',
  ).toBeVisible({ timeout: 30_000 });
  expect(
    await scaleSiteContactsTab.actionsColumnHeaders.count(),
    'the Actions column must exist for a role holding the contact write permissions — otherwise the ' +
      "owner's deny assertion proves nothing",
  ).toBeGreaterThan(0);
  expect(await scaleSiteContactsTab.editRowButtons.count()).toBeGreaterThan(0);
});

// =============================================================================== client scoping — GUI

/**
 * Navigation is role-aware (so `roleSession`, not the page object's `goto()`, which logs in as the default
 * administrator) but every SELECTOR is the existing `ScaleSiteSearchPage`'s. That object already scopes
 * the owner-client field to its own container, which is what keeps it unambiguous when the embedded
 * client-picker modal portals a second copy of the same id to `document.body`.
 */
When('I open the Scale Sites query page', async ({ roleSession, scaleSiteSearchPage }) => {
  await roleSession.visit('/scale-sites');
  await expect(scaleSiteSearchPage.siteIdInput).toBeVisible({ timeout: 30_000 });
});

Then('the owner client filter should be locked to my own client', async ({ scaleSiteSearchPage }) => {
  // Read-only text ("<client #> · <name>", LockedClientField), not an input: nothing to widen it with.
  await expect(scaleSiteSearchPage.clientInput).toContainText(ownClientNumber);
  await expect(
    scaleSiteSearchPage.page.locator('.scale-site-search__client-loc input'),
    'a client-restricted owner must not be able to widen the search beyond their own client',
  ).toHaveCount(0);
});

Then('the owner client filter should be free to edit', async ({ scaleSiteSearchPage }) => {
  await expect(scaleSiteSearchPage.clientInput).toBeEditable();
});

When('I search my own scale sites', async ({ roleSession, scaleSiteSearchPage }) => {
  await roleSession.visit('/scale-sites');
  await expect(scaleSiteSearchPage.siteIdInput).toBeVisible({ timeout: 30_000 });
  await scaleSiteSearchPage.clickSearch();
});

When('I search all scale sites as an administrator', async ({ roleSession, scaleSiteSearchPage }) => {
  await roleSession.visit('/scale-sites');
  await expect(scaleSiteSearchPage.siteIdInput).toBeVisible({ timeout: 30_000 });
  await scaleSiteSearchPage.clickSearch();
});

/**
 * Exact, not a containment check: the request carried no owner filter, so every row present is one the
 * service bound on the caller's behalf. A site owned by another client appearing here would be the leak.
 */
Then('only my own scale sites should be listed', async ({ scaleSiteSearchPage }) => {
  for (const id of ownedScaleSiteIds) {
    await expect(
      scaleSiteSearchPage.scaleSiteLink(id),
      `site ${id} is owned by ${ownClientNumber} and must be listed`,
    ).toBeVisible({ timeout: 30_000 });
  }
  await expect(
    scaleSiteSearchPage.scaleSiteLink(unentitledScaleSiteId),
    `site ${unentitledScaleSiteId} is owned by another client and must never appear`,
  ).toBeHidden();
});

/**
 * The ALWAYS-SEEDED anchor, for the role-gating suites (`gui-access`, `api-access`), which need a scaler
 * the owner can simply read. Deliberately a different scaler from the bridge anchor: those scenarios
 * assert theirs is refused before seeding it, so a seed from here landing inside that window would make
 * the refusal flap under `fullyParallel` (`defects.md` V2).
 *
 * It also keeps those suites' *refusal* rows honest. `ClientScopeInterceptor` runs before method
 * security, so probing an unreadable scaler would answer 403 on scope and the row would stop proving
 * anything about the permission it names.
 */
Given('a scaler is authorized to scale at a site I own', async ({ seedOwnerScalerBridge, world }) => {
  world.entitlementAuthId =
    await seedOwnerScalerBridge(permissionProbeScalerLicenceNo, permissionProbeSeedScaleSiteId);
});

When('I open the record of the scaler authorized at my site', async ({ roleSession }) => {
  await roleSession.visit(`/scalers/view/${permissionProbeScalerLicenceNo}`);
});

/** An owner's list is fixed, so the page loads it straight away: no criteria and no Search. */
When('I open the Scalers query page as a scale site owner', async ({ roleSession, scalerSearchPage }) => {
  await roleSession.visit('/scalers');
  await expect(scalerSearchPage.results).toBeVisible({ timeout: 30_000 });
});

Then('the Scalers page should offer no search form', async ({ scalerSearchPage }) => {
  await expect(
    scalerSearchPage.licenceInput,
    'an owner is listed its scalers straight away — there is nothing to search by',
  ).toHaveCount(0);
  await expect(scalerSearchPage.searchButton).toHaveCount(0);
  await expect(scalerSearchPage.page.locator('.scaler-search__client-loc')).toHaveCount(0);
  for (const label of ['Last Name', 'First Name', 'Licence Type', 'Appointment Type', 'Exam / Upgrade']) {
    await expect(
      scalerSearchPage.page.getByLabel(label, { exact: true }),
      `"${label}" must not be offered: searching by it would tell an owner whose licence is whose`,
    ).toHaveCount(0);
  }
});

/** Licence numbers only: listed, unlinked, with "—" in every other column. */
Then('the scaler authorized at my site should be listed by licence number only', async ({ scalerSearchPage }) => {
  await expect(
    scalerSearchPage.results.getByRole('cell', { name: permissionProbeScalerLicenceNo, exact: true }),
    `scaler ${permissionProbeScalerLicenceNo} is authorized at site ${permissionProbeSeedScaleSiteId}, which ` +
      `${ownClientNumber} owns, so its licence # must be listed`,
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    scalerSearchPage.licenceLink(permissionProbeScalerLicenceNo),
    'the licence # must not link to the scaler record, which an owner may not open',
  ).toHaveCount(0);
  // Every column is there, but another person's scaler is a licence number: the rest of its row is "—".
  const row = scalerSearchPage.results.getByRole('row').filter({
    has: scalerSearchPage.page.getByRole('cell', { name: permissionProbeScalerLicenceNo, exact: true }),
  });
  await expect(
    row.getByRole('cell', { name: '—', exact: true }),
    "an owner sees nothing of another person's scaler but its licence # — every other cell reads \"—\"",
  ).toHaveCount(6);
});

/** The owner's own client's scaler is listed in full and links to its record (decided 2026-12-15). */
Then("my own client's scaler should be listed with a link to its record", async ({ scalerSearchPage }) => {
  await expect(
    scalerSearchPage.licenceLink(ownScalerLicenceNo),
    `scaler ${ownScalerLicenceNo} is filed under ${ownClientNumber}: the owner's own, so listed and linked`,
  ).toBeVisible({ timeout: 30_000 });
});

Then("another client's scaler should not be listed", async ({ scalerSearchPage }) => {
  await expect(
    scalerSearchPage.results.getByRole('cell', { name: otherScalerLicenceNo, exact: true }),
    `scaler ${otherScalerLicenceNo} belongs to ${otherClientNumber} and holds no in-force authorization at a ` +
      `site ${ownClientNumber} owns, so it must not appear`,
  ).toHaveCount(0);
});

// =============================================================================== client scoping — URL

/**
 * The URL-level and API-level seeds deliberately target DIFFERENT sites. Two scenarios seeding the same
 * site overlap under `fullyParallel` — one's seed is live inside the other's "refused before seeding"
 * window — so the refusal half fails intermittently. Asserting both directions inside one scenario fixes
 * the race within a scenario, not between two of them; a separate anchor each is what actually fixes it.
 */
Given("my own scaler has been authorized to scale at another company's site", async ({ seedOwnerSiteEntitlement, world }) => {
  world.entitlementAuthId = await seedOwnerSiteEntitlement(authorizedScaleSiteId);
});

Given('my own scaler has been authorized at the site I query by API', async ({ seedOwnerSiteEntitlement, world }) => {
  world.entitlementAuthId = await seedOwnerSiteEntitlement(apiAuthorizedScaleSiteId);
});

When('I browse directly to my own scale site record', async ({ roleSession }) => {
  await roleSession.visit(`/scale-sites/view/${ownScaleSiteId}`);
});

When('I browse directly to a scale site owned by another client', async ({ roleSession }) => {
  await roleSession.visit(`/scale-sites/view/${unentitledScaleSiteId}`);
});

When('I browse directly to a scaler record of my own client', async ({ roleSession }) => {
  await roleSession.visit(`/scalers/view/${ownScalerLicenceNo}`);
});

When('I browse directly to a scaler of another client', async ({ roleSession }) => {
  await roleSession.visit(`/scalers/view/${otherScalerLicenceNo}`);
});

When('I browse directly to the site I am authorized at', async ({ roleSession }) => {
  await roleSession.visit(`/scale-sites/view/${authorizedScaleSiteId}`);
});

// --------------------------------------------------------- the scaler bridge (§4's first bullet)

Given("another client's scaler has been authorized to scale at a site I own", async ({ seedOwnerScalerBridge, world }) => {
  world.entitlementAuthId = await seedOwnerScalerBridge(bridgedScalerLicenceNo, bridgeSeedScaleSiteId);
});

Given("another client's scaler has been authorized at a site I own for the API query", async ({ seedOwnerScalerBridge, world }) => {
  world.entitlementAuthId = await seedOwnerScalerBridge(bridgedScalerLicenceNo, apiBridgeSeedScaleSiteId);
});

When('I browse directly to the scaler authorized at my site', async ({ roleSession }) => {
  await roleSession.visit(`/scalers/view/${bridgedScalerLicenceNo}`);
});

// =============================================================================== API level

When('I call {string} {string} as a scale site owner', async ({ apiAs, world }, method, path) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status(method, path);
});

When('I call {string} {string} as a scale site owner with no forest client', async ({ apiAs, world }, method, path) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], []);
  world.apiStatus = await probe.status(method, path);
});

/**
 * The write contrast. A mutating call must be REFUSED for the owner and must REACH THE HANDLER for an
 * administrator — asserted as "not 403" rather than "200", because these probes deliberately name
 * nonexistent child ids so nothing is destroyed if authorization were broken. An administrator therefore
 * gets 404 (or 400), which is itself the proof that method security let them through and the handler ran.
 */
Then('the same call should not be refused for a system administrator', async ({ world }) => {
  expect(
    world.baselineApiStatus,
    'the administrator must reach the handler (404/400 for a nonexistent id), not be refused — ' +
      "otherwise the owner's 403 says nothing about the role",
  ).not.toBe(403);
});

Then('the scaler of my own client should still exist', async ({ request }) => {
  const response = await request.get(`/api/scalers/${ownScalerLicenceNo}`);
  expect(
    response.status(),
    `scaler ${ownScalerLicenceNo} must survive the refused DELETE — if this fails the seeded DB has lost ` +
      `a pinned anchor and needs reloading (e2e/README.md step 1)`,
  ).toBe(200);
});

When('I request my own scale site from the API', async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status('GET', `/api/scale-sites/${ownScaleSiteId}/tombstone`);
});

When('I request a scale site owned by another client from the API', async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status('GET', `/api/scale-sites/${unentitledScaleSiteId}/tombstone`);
});

When('I request a scaler of my own client from the API', async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status('GET', `/api/scalers/${ownScalerLicenceNo}`);
});

When('I request a scaler of another client from the API', async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status('GET', `/api/scalers/${otherScalerLicenceNo}`);
});

When('I request the site I am authorized at from the API', async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status(
    'GET',
    `/api/scale-sites/${apiAuthorizedScaleSiteId}/tombstone`,
  );
});

/**
 * The same site, the same live authorization, the same forest client — only the role differs. It proves
 * two things at once that the owner's 403 alone cannot: that site scope really is resolved per role, and
 * that the seeded authorization is genuinely in force (so the refusal is not a mis-seeded row).
 */
When('I request that same site as an industry scaler of my own client', async ({ apiAs, world }) => {
  const probe = await apiAs([INDUSTRY_SCALER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status(
    'GET',
    `/api/scale-sites/${apiAuthorizedScaleSiteId}/tombstone`,
  );
});

/** The scaler detail read: refused to an owner, even for a scaler authorized at its own site. */
When('I request the scaler authorized at my site from the API', async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status('GET', `/api/scalers/${bridgedScalerLicenceNo}`);
});

/** The address and exams of the same scaler, which an owner read from 2026-08-18 until 2026-12-15. */
When("I request that scaler's address and exam history from the API", async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status('GET', `/api/scalers/${bridgedScalerLicenceNo}/address`);
  world.baselineApiStatus = await probe.status('GET', `/api/scalers/${bridgedScalerLicenceNo}/exams`);
});

Then('the API should refuse both of them', async ({ world }) => {
  expect(world.apiStatus, "an owner may not read a scaler's address").toBe(403);
  expect(world.baselineApiStatus, "an owner may not read a scaler's exam / upgrade history").toBe(403);
});

/**
 * THE SERVER-SIDE OVERRIDE, which the status code cannot show.
 *
 * `ScaleSiteService.searchScaleSites` discards whatever owner client the request names and binds the
 * caller's own ("override if user messed with the form", legacy `ScaleSiteSearchAction`). Every other
 * scoping assertion in this suite sends the owner's *own* client, so all of them would still pass if that
 * override were deleted — the rows are the only evidence. So: ask for a different client's sites and
 * assert the ones that come back are mine.
 */
When("I search the API for another client's scale sites", async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.scopedSiteIds = (
    await probe.json<{ content: { scaleSiteIdNmbr?: string }[] }>(
      // One page (`{ content, … }`); 200 is the API's largest, well above the owner's few sites.
      `/api/scale-sites/search?ownerClientNumber=${otherSiteOwnerClientNumber}&pageSize=200`,
    )
  ).content.map((row) => String(row.scaleSiteIdNmbr));
});

Then('the API should return only my own scale sites', async ({ world }) => {
  const returned = world.scopedSiteIds ?? [];
  expect(
    returned.length,
    'the search must still return rows — an empty result would satisfy the "no foreign sites" check ' +
      'below for the wrong reason',
  ).toBeGreaterThan(0);
  expect(
    [...returned].sort(),
    `the request asked for client ${otherSiteOwnerClientNumber}'s sites; the server must have discarded ` +
      `that and bound ${ownClientNumber}. Foreign rows here mean the override is gone`,
  ).toEqual([...ownedScaleSiteIds].sort());
});

/**
 * The scaler equivalent, which goes further: an owner's search ignores every criterion but the licence #
 * and answers with the licence numbers authorized at its sites, nothing else (business decision,
 * 2026-12-15). So ask for another client AND a name, and check what comes back.
 */
When("I search the API for another client's scalers", async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  const rows = (
    await probe.json<{ content: Record<string, unknown>[] }>(
      `/api/scalers/search?clientNumber=${otherClientNumber}&clientName=A&pageSize=200`,
    )
  ).content;
  world.scopedScalerLicences = rows.map((row) => String(row.scalerLicenceNo));
  // Any field but the licence # that carries a value, on a row that is not the owner's own: there must
  // be none. The owner's own scaler comes back in full.
  world.scopedScalerExtraFields = rows
    .filter((row) => row.scalerLicenceNo !== ownScalerLicenceNo)
    .flatMap((row) =>
      Object.entries(row)
        .filter(([key, value]) => key !== 'scalerLicenceNo' && value !== null && value !== undefined)
        .map(([key]) => key),
    );
});

Then('the API should return the licence numbers authorized at my sites, and my own scaler in full', async ({ world }) => {
  const returned = world.scopedScalerLicences ?? [];
  expect(
    returned,
    `scaler ${permissionProbeScalerLicenceNo} is authorized at a site ${ownClientNumber} owns and must be ` +
      'returned, whatever client and name the request asked for',
  ).toContain(permissionProbeScalerLicenceNo);
  expect(
    returned,
    `scaler ${ownScalerLicenceNo} is filed under ${ownClientNumber}: the owner's own, so it is returned`,
  ).toContain(ownScalerLicenceNo);
  expect(
    returned,
    `the request asked for client ${otherClientNumber}; scaler ${otherScalerLicenceNo} appearing here means ` +
      "the request widened the owner's search",
  ).not.toContain(otherScalerLicenceNo);
  expect(
    world.scopedScalerExtraFields ?? [],
    "an owner sees other people's scalers as licence numbers only — no name, district, licence type or client",
  ).toEqual([]);
});


/**
 * 403-before-404: the interceptor resolves the record before the handler runs, so a scoped caller asking
 * for an id that does not exist is refused rather than told it is missing. Deliberate — it removes an
 * existence oracle over the whole site keyspace.
 */
const NONEXISTENT_SCALE_SITE_ID = 'ZZZZ';

When('I request a scale site that does not exist from the API', async ({ apiAs, world }) => {
  const probe = await apiAs([SCALE_SITE_OWNER_ROLE], [ownClientNumber]);
  world.apiStatus = await probe.status('GET', `/api/scale-sites/${NONEXISTENT_SCALE_SITE_ID}/tombstone`);
});

When('I request a scale site that does not exist as a system administrator', async ({ apiAs, world }) => {
  const probe = await apiAs([SYS_ADMIN_ROLE], []);
  world.baselineApiStatus = await probe.status(
    'GET',
    `/api/scale-sites/${NONEXISTENT_SCALE_SITE_ID}/tombstone`,
  );
});

Then('the API should report it as not found for a system administrator', async ({ world }) => {
  expect(
    world.baselineApiStatus,
    'an internal user still gets 404 — that contrast is what shows the owner\'s 403 is the scope guard ' +
      'collapsing missing-vs-forbidden, not the endpoint being broken',
  ).toBe(404);
});
