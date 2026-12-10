import { When } from '../../../fixtures';

/**
 * SSC delete flow — the condition's list-row Delete: the shared ConfirmDeleteModal (happy), or the
 * dependents-blocked "Cannot delete" dialog.
 */

When('I delete the condition from its row and confirm', async ({ conditionsPage, world }) => {
  if (!world.conditionClassCode || !world.conditionId) throw new Error('[step] no condition key in world — seed one first');
  await conditionsPage.openDeleteConfirmFromRow(world.conditionClassCode, world.conditionId);
  await conditionsPage.confirmDelete();
});

// Dependent record: the row's Delete runs checkDependents and, finding children, opens the "Cannot delete"
// dialog — no confirm dialog appears.
When('I attempt to delete the dependent condition from its row', async ({ conditionsPage, world }) => {
  if (!world.conditionClassCode || !world.conditionId) throw new Error('[step] no condition key in world — seed one first');
  await conditionsPage.clickRowDelete(world.conditionClassCode, world.conditionId);
});
