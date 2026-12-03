import { When } from '../../../fixtures';

/** MNT delete flow — the Signatory's list-row Delete, then the shared ConfirmDeleteModal. */

When('I delete the signatory from its row and confirm', async ({ signatureBlocksPage, world }) => {
  if (!world.signatoryId) throw new Error('[step] no signatory id in world — seed one first');
  await signatureBlocksPage.openDeleteConfirmFromRow(world.signatoryId);
  await signatureBlocksPage.confirmDelete();
});

When('I delete the signatory from its row and cancel', async ({ signatureBlocksPage, world }) => {
  if (!world.signatoryId) throw new Error('[step] no signatory id in world — seed one first');
  await signatureBlocksPage.openDeleteConfirmFromRow(world.signatoryId);
  await signatureBlocksPage.cancelDelete();
});
