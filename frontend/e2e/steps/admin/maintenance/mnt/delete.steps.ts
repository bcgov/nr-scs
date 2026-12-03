import { When } from '../../../fixtures';

/** MNT delete flow — the appointment type's list-row Delete, then the in-page confirm modal. */

When('I delete the appointment type from its row and confirm', async ({ appointmentTypesPage, world }) => {
  if (!world.appointmentTypeCode) throw new Error('[step] no appointment type code in world — seed one first');
  await appointmentTypesPage.openDeleteConfirmFromRow(world.appointmentTypeCode);
  await appointmentTypesPage.confirmDelete();
});
