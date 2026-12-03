import { When } from '../../../fixtures';

/** SSC delete flow — the Authorization Clause's list-row Delete, then the shared ConfirmDeleteModal. */

When('I delete the authorization clause from its row and confirm', async ({ authorizationClausesPage, world }) => {
  if (!world.authClauseId) throw new Error('[step] no authorization clause id in world — seed one first');
  await authorizationClausesPage.openDeleteConfirmFromRow(world.authClauseId);
  await authorizationClausesPage.confirmDelete();
});

When('I delete the authorization clause from its row and cancel', async ({ authorizationClausesPage, world }) => {
  if (!world.authClauseId) throw new Error('[step] no authorization clause id in world — seed one first');
  await authorizationClausesPage.openDeleteConfirmFromRow(world.authClauseId);
  await authorizationClausesPage.cancelDelete();
});
