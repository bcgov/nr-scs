import { Button } from '@carbon/react';
import type { FC } from 'react';

import Dialog, { DialogActions } from '@/components/core/Dialog';

type DeleteBlockedDialogProps = {
  open: boolean;
  /** Why the record cannot be deleted (e.g. it is still in use). */
  message: string;
  onClose: () => void;
};

/**
 * Shown in place of the delete confirmation when a row's Delete finds the record cannot be deleted —
 * the dependents check runs on the click (it needs the record's detail), so the reason is only known
 * then. A small nr-cbr confirm dialog with the reason and a Close.
 */
const DeleteBlockedDialog: FC<DeleteBlockedDialogProps> = ({ open, message, onClose }) => (
  <Dialog
    open={open}
    variant="confirm"
    heading="Cannot delete"
    data-testid="delete-blocked-dialog"
    onRequestClose={onClose}
  >
    <p className="scs-dialog__message">{message}</p>
    <DialogActions>
      <Button kind="primary" size="md" type="button" onClick={onClose}>
        Close
      </Button>
    </DialogActions>
  </Dialog>
);

export default DeleteBlockedDialog;
