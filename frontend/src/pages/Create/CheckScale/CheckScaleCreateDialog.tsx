import { Form } from '@carbon/react';
import { type FC, useState } from 'react';

import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import SpeciesProductGradeSummary from '@/components/core/SpeciesProductGradeSummary';
import CheckScaleForm from '@/components/Form/CheckScaleForm';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { holdFocus } from '@/hooks/useFieldErrors';

import { CheckScaleCreateNotices, CheckScaleReturnFields } from './CheckScaleCreateParts';
import { useCheckScaleCreate } from './useCheckScaleCreate';

type DialogProps = {
  /** Closes the dialog with nothing saved (Cancel, the close button, Escape). */
  onClose: () => void;
};

/**
 * "Add Check Scale" in a dialog (nr-cbr's form dialog), opened from the Scaler and Scale Site Check
 * Scales tabs and the Check Scale page: the Create page's two steps ({@link useCheckScaleCreate}) —
 * the Return Type and DDN/DDV pairs, "Next", then the outcome fields and "Add". On a create it opens
 * the new check scale, carrying the breadcrumb trail, as the Create page does.
 *
 * <p>Mounted only while open, so every opening starts from step 1.
 */
export const CheckScaleCreateDialog: FC<DialogProps> = ({ onClose }) => {
  const trailNavigate = useTrailNavigate();
  const flow = useCheckScaleCreate({
    onCreated: (checkScaleId) => {
      onClose();
      trailNavigate(`/check-scales/view/${encodeURIComponent(checkScaleId)}`);
    },
  });
  const { isSaving, isValidating } = flow;

  return (
    <Dialog
      heading="Add Check Scale"
      open
      onRequestClose={onClose}
      variant="wide"
      data-testid="add-check-scale-dialog"
    >
      <CheckScaleCreateNotices flow={flow} />

      {flow.onStepTwo ? (
        <>
          <CheckScaleForm
            mode="create"
            layout="dialog"
            values={flow.values}
            checkScaleTypeOptions={flow.checkScaleTypeOptions}
            errors={flow.formErrors}
            onChange={flow.handleFormChange}
            onFieldBlur={flow.leaveFormField}
            checkScaleNumber={flow.checkScaleNumber}
          />

          <section className="scs-dialog__section" data-testid="check-scale-species">
            <h3 className="scs-dialog__subtitle">Species Product Grade Summary</h3>
            <div className="record-card__table-scroll">
              <SpeciesProductGradeSummary rows={flow.speciesRows} isSortable size="md" />
            </div>
          </section>

          <DialogActions>
            <Button
              kind="tertiary"
              size="md"
              noIcon
              onMouseDown={holdFocus}
              onClick={onClose}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              kind="secondary"
              size="md"
              noIcon
              onMouseDown={holdFocus}
              onClick={flow.onBack}
              disabled={isSaving}
            >
              Back
            </Button>
            <Button
              kind="primary"
              size="md"
              noIcon
              onMouseDown={holdFocus}
              onClick={flow.onCreate}
              disabled={isSaving}
            >
              {isSaving ? 'Saving…' : 'Add'}
            </Button>
          </DialogActions>
        </>
      ) : (
        <Form onSubmit={(e) => e.preventDefault()} className="check-scale-create-form">
          <CheckScaleReturnFields flow={flow} inDialog />

          <DialogActions>
            <Button
              kind="tertiary"
              size="md"
              noIcon
              onMouseDown={holdFocus}
              onClick={onClose}
              disabled={isValidating}
            >
              Cancel
            </Button>
            <Button
              kind="primary"
              size="md"
              noIcon
              onMouseDown={holdFocus}
              onClick={flow.onNext}
              disabled={isValidating}
            >
              {isValidating ? 'Validating…' : 'Next'}
            </Button>
          </DialogActions>
        </Form>
      )}
    </Dialog>
  );
};

type ButtonProps = {
  /** The record page's button size: `sm` in a card header, the default beside a page title. */
  size?: 'sm' | 'md';
};

/**
 * The record pages' "Add Check Scale" button and the dialog it opens. The caller gates it on
 * CHECK_SCALE_CREATE.
 */
const AddCheckScaleButton: FC<ButtonProps> = ({ size }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="tertiary" type="button" size={size} onClick={() => setOpen(true)}>
        Add Check Scale
      </Button>
      {open ? <CheckScaleCreateDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
};

export default AddCheckScaleButton;
