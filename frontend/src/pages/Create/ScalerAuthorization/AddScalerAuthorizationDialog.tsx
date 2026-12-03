import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import type { FC } from 'react';

import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { isAnotherDialogOpen, STACKED_DIALOG_SELECTORS } from '@/pages/authorizations/authorizationDialog';

import ScalerAuthorizationCreateForm from './ScalerAuthorizationCreateForm';
import { useScalerAuthorizationCreate } from './useScalerAuthorizationCreate';

type Props = {
  open: boolean;
  onClose: () => void;
  /** The scaler the dialog was opened from, pre-filled as the create page's `?scalerLicenceNo=` was. */
  scalerLicenceNo?: string;
  /** The opening tab's list, refetched once the authorization is saved. */
  listQueryKey: QueryKey;
};

/**
 * "Add Scaler Authorization" on the record tabs: the create page's form in a dialog. Cancel closes it
 * with nothing saved; a validation or save error shows in it and it stays open; a save goes on to the
 * new authorization's record, as the create page does, carrying the breadcrumb trail.
 */
const AddScalerAuthorizationDialog: FC<Props> = ({ open, ...rest }) =>
  // Mounted only while open, so every opening starts from an empty form.
  open ? <AddScalerAuthorizationDialogBody {...rest} /> : null;

const AddScalerAuthorizationDialogBody: FC<Omit<Props, 'open'>> = ({
  onClose,
  scalerLicenceNo = '',
  listQueryKey,
}) => {
  const navigate = useTrailNavigate();
  const queryClient = useQueryClient();

  const form = useScalerAuthorizationCreate({
    initialScalerLicenceNo: scalerLicenceNo,
    onCreated: (id) => {
      void queryClient.invalidateQueries({ queryKey: listQueryKey });
      onClose();
      navigate(`/scaler-authorizations/view/${id}`);
    },
  });
  const { showConditions, isSubmitting, onAddConditions, onSaveRecord } = form;

  const requestClose = () => {
    if (isSubmitting || isAnotherDialogOpen()) {
      return;
    }
    onClose();
  };

  return (
    <>
      <Dialog
        open
        heading="Add Scaler Authorization"
        variant="wide"
        data-testid="add-scaler-authorization-dialog"
        className="authorization-create-dialog"
        onRequestClose={requestClose}
        selectorsFloatingMenus={STACKED_DIALOG_SELECTORS}
        selectorPrimaryFocus={scalerLicenceNo.trim() ? '#effective-date' : '#authorized-scaler-licence'}
      >
        <ScalerAuthorizationCreateForm form={form} layout="dialog" />
        <DialogActions>
          <Button kind="tertiary" size="md" noIcon type="button" onClick={requestClose} disabled={isSubmitting}>
            Cancel
          </Button>
          {showConditions ? (
            <Button kind="primary" size="md" noIcon type="button" onClick={onSaveRecord} disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Add'}
            </Button>
          ) : (
            <Button kind="primary" size="md" noIcon type="button" onClick={onAddConditions} disabled={isSubmitting}>
              Add Conditions
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
};

export default AddScalerAuthorizationDialog;
