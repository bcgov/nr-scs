import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import type { FC } from 'react';

import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { isAnotherDialogOpen, STACKED_DIALOG_SELECTORS } from '@/pages/authorizations/authorizationDialog';

import ScaleSiteAuthorizationCreateForm from './ScaleSiteAuthorizationCreateForm';
import { useScaleSiteAuthorizationCreate } from './useScaleSiteAuthorizationCreate';

type Props = {
  open: boolean;
  onClose: () => void;
  /** The scale site the dialog was opened from, pre-filled as the create page's `?scaleSiteIdNmbr=` was. */
  scaleSiteIdNmbr?: string;
  /** The opening tab's list, refetched once the authorization is saved. */
  listQueryKey: QueryKey;
};

/**
 * "Add Scale Site Authorization" on the record tabs: the create page's form in a dialog. Cancel closes it
 * with nothing saved; a validation or save error shows in it and it stays open; a save goes on to the
 * new authorization's record, as the create page does, carrying the breadcrumb trail.
 */
const AddScaleSiteAuthorizationDialog: FC<Props> = ({ open, ...rest }) =>
  // Mounted only while open, so every opening starts from an empty form.
  open ? <AddScaleSiteAuthorizationDialogBody {...rest} /> : null;

const AddScaleSiteAuthorizationDialogBody: FC<Omit<Props, 'open'>> = ({
  onClose,
  scaleSiteIdNmbr = '',
  listQueryKey,
}) => {
  const navigate = useTrailNavigate();
  const queryClient = useQueryClient();

  const form = useScaleSiteAuthorizationCreate({
    initialScaleSiteIdNmbr: scaleSiteIdNmbr,
    onCreated: (id) => {
      void queryClient.invalidateQueries({ queryKey: listQueryKey });
      onClose();
      navigate(`/scale-site-authorizations/view/${id}`);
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
        heading="Add Scale Site Authorization"
        variant="wide"
        data-testid="add-scale-site-authorization-dialog"
        className="authorization-create-dialog"
        onRequestClose={requestClose}
        selectorsFloatingMenus={STACKED_DIALOG_SELECTORS}
        selectorPrimaryFocus={scaleSiteIdNmbr.trim() ? '#effective-date' : '#scale-site-number'}
      >
        <ScaleSiteAuthorizationCreateForm form={form} layout="dialog" />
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

export default AddScaleSiteAuthorizationDialog;
