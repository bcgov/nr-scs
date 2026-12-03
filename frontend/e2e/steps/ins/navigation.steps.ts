import { Given, When, Then } from '../fixtures';

/**
 * Steps for the Site Inspection create NAVIGATION + workflow slices (UC-INS-001 S02/S04/S10).
 * S03 (Reset) has no counterpart any more: the create screen's actions are Cancel + Next / Save.
 * Reuses the create-screen / choose-type steps from create.steps.ts (global step registry).
 */

// ---- S04: inspections tab entry ----
Given(
  'I am viewing the inspections tab for scale site {string}',
  async ({ inspectionsTabPage }, scaleSiteIdNmbr) => {
    await inspectionsTabPage.open(scaleSiteIdNmbr);
  },
);

Then('the inspections list is empty', async ({ inspectionsTabPage }) => {
  await inspectionsTabPage.expectEmptyList();
});

Then('the Add Inspection button is available', async ({ inspectionsTabPage }) => {
  await inspectionsTabPage.expectAddInspectionVisible();
});

When('I click Add Inspection', async ({ inspectionsTabPage }) => {
  await inspectionsTabPage.clickAddInspection();
});

Then('the inspection create screen opens', async ({ inspectionCreatePage }) => {
  await inspectionCreatePage.expectStageOne();
});

// ---- S02: Cancel leaves the create screen (re-grounded from legacy's Back) ----
When('I change the inspection details', async ({ inspectionCreatePage }) => {
  await inspectionCreatePage.setSiteOperatorPresent('Yes');
  await inspectionCreatePage.setComments('scratch value to be discarded');
});

When('I cancel the inspection create', async ({ inspectionCreatePage }) => {
  await inspectionCreatePage.clickCancel();
});

Then('the inspection parameters step is shown', async ({ inspectionCreatePage }) => {
  await inspectionCreatePage.expectStageOne();
});

Then(
  'I am returned to the inspections tab for scale site {string}',
  async ({ inspectionViewPage }, scaleSiteIdNmbr) => {
    // Opened by direct navigation (no caller `backTo`), Cancel lands on the site's Inspections tab.
    await inspectionViewPage.expectReturnedToInspectionsTab(scaleSiteIdNmbr);
  },
);

// ---- S10: Automated type forces Weight Scale only ----
When('I choose the {string} inspection type', async ({ inspectionCreatePage }, code) => {
  await inspectionCreatePage.selectInspectionType(code);
});

Then('the site type is forced to Weight Scale only', async ({ inspectionCreatePage }) => {
  await inspectionCreatePage.expectSiteTypeChecked('W');
  await inspectionCreatePage.expectSiteTypeDisabled('P');
  await inspectionCreatePage.expectSiteTypeDisabled('S');
});
