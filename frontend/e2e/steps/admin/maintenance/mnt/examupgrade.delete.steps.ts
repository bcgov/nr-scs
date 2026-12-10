import { When } from '../../../fixtures';

/** MNT delete flow — the Exam/Upgrade's list-row Delete, then the shared ConfirmDeleteModal. */

When('I delete the exam upgrade from its row and confirm', async ({ examUpgradesPage, world }) => {
  if (!world.examUpgradeTypeId) throw new Error('[step] no exam/upgrade typeId in world — seed one first');
  await examUpgradesPage.openDeleteConfirmFromRow(world.examUpgradeTypeId);
  await examUpgradesPage.confirmDelete();
});

When('I delete the exam upgrade from its row and cancel', async ({ examUpgradesPage, world }) => {
  if (!world.examUpgradeTypeId) throw new Error('[step] no exam/upgrade typeId in world — seed one first');
  await examUpgradesPage.openDeleteConfirmFromRow(world.examUpgradeTypeId);
  await examUpgradesPage.cancelDelete();
});
