import { When } from '../../../fixtures';

/**
 * CCQ delete flow — the question's list-row Delete (Delete is not offered in the record's dialog), then
 * the shared ConfirmDeleteModal.
 */

When("I delete the question from its row and confirm", async ({ questionsPage, world }) => {
  if (!world.questionId) throw new Error('[step] no question id in world — seed one first');
  await questionsPage.openDeleteConfirmFromRow(world.questionId);
  await questionsPage.confirmDelete();
});

When("I delete the question from its row and cancel", async ({ questionsPage, world }) => {
  if (!world.questionId) throw new Error('[step] no question id in world — seed one first');
  await questionsPage.openDeleteConfirmFromRow(world.questionId);
  await questionsPage.cancelDelete();
});
