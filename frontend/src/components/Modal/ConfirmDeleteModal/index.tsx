import { Button } from '@carbon/react';

import Dialog, { DialogActions } from '@/components/core/Dialog';

import type { ScaleAuthConditionDetail } from '@/services/conditions.service';

type Props = {
  open: boolean;
  isSubmitting: boolean;
  condition: ScaleAuthConditionDetail | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * The maintenance screens' delete confirmation, drawn as nr-cbr's `DestructiveModal`: a small dialog
 * with the sentence, then Cancel (tertiary) and Delete (danger) bottom-right.
 */
const ConfirmDeleteModal: React.FC<Props> = ({ open, isSubmitting, onConfirm, onCancel }) => (
  <Dialog
    open={open}
    variant="confirm"
    heading="Delete record"
    data-testid="confirm-delete-dialog"
    onRequestClose={onCancel}
  >
    <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
    <DialogActions>
      <Button kind="tertiary" size="md" type="button" disabled={isSubmitting} onClick={onCancel}>
        Cancel
      </Button>
      <Button kind="danger" size="md" type="button" disabled={isSubmitting} onClick={onConfirm}>
        Delete
      </Button>
    </DialogActions>
  </Dialog>
);

export default ConfirmDeleteModal;
