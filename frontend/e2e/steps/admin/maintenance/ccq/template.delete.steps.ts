import { When } from '../../../fixtures';

/** CCQ delete flow for Maintain Templates — the template's list-row Delete, then the shared ConfirmDeleteModal. */

When('I delete the template from its row and confirm', async ({ templatesPage, world }) => {
  if (!world.templateBody) throw new Error('[step] no template in world — seed one first');
  const { scaleConditionClassCode, scaleAuthTemplateName } = world.templateBody;
  await templatesPage.openDeleteConfirmFromRow(scaleConditionClassCode, scaleAuthTemplateName);
  await templatesPage.confirmDelete();
});

When('I delete the template from its row and cancel', async ({ templatesPage, world }) => {
  if (!world.templateBody) throw new Error('[step] no template in world — seed one first');
  const { scaleConditionClassCode, scaleAuthTemplateName } = world.templateBody;
  await templatesPage.openDeleteConfirmFromRow(scaleConditionClassCode, scaleAuthTemplateName);
  await templatesPage.cancelDelete();
});
