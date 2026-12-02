import { InlineNotification } from '@carbon/react';
import { useQueryClient } from '@tanstack/react-query';
import { type FC, type ReactNode, useState } from 'react';

import Button from '@/components/core/Button';
import CheckScaleForm, {
  type CheckScaleFormEditableField,
  type CheckScaleFormErrors,
  type CheckScaleFormValues,
} from '@/components/Form/CheckScaleForm';
import { buildFormValues } from '@/components/Form/CheckScaleForm/checkScaleViewModel';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { CheckScaleApiModel, CheckScaleUpdateRequest } from '@/services/checkScales.service';
import type { StaticLov } from '@/services/lov.service';
import { extractApiError } from '@/utils/extractApiError';
import { validateNetValue } from '@/utils/netValue';
import { scrollToError } from '@/utils/scrollToError';

interface Props {
  checkScaleId: string;
  /** The loaded record; the form is seeded from it each time the edit opens. */
  checkScale: CheckScaleApiModel;
  checkScaleTypeOptions: StaticLov[];
  checkScaleNumber?: ReactNode;
  /** The details card's header actions while editing (the "Who Did It" link). */
  cardAction?: ReactNode;
  /** Back to the record's values: after a save, or on Cancel (what was typed is dropped). */
  onDone: () => void;
}

/**
 * The check scale's edit in place (legacy updateCheckScale.jsp, P077), as nr-cbr edits a card: "Edit
 * Check Scale Details" turns the details and comparison cards into their inputs, one form since one PUT
 * saves them both, with Cancel / Save changes under the comparison table. The state, validation and
 * payload are the former Edit Check Scale page's.
 */
const CheckScaleEditForm: FC<Props> = ({
  checkScaleId,
  checkScale,
  checkScaleTypeOptions,
  checkScaleNumber,
  cardAction,
  onDone,
}) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [values, setValues] = useState<CheckScaleFormValues>(() => buildFormValues(checkScale, 2));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleFormChange = (field: CheckScaleFormEditableField, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value as CheckScaleFormValues[typeof field] }));
  };

  const validate = (): { ok: boolean; next: Record<string, string> } => {
    const next: Record<string, string> = {};
    if (!values.checkScaleType) {
      next.checkScaleType = 'Check Scale Type is required.';
    }
    if (values.followedGoodPractices !== 'Yes' && values.followedGoodPractices !== 'No') {
      next.followedGoodPractices = 'Followed Good Practices is required.';
    }
    if (values.originalWithinStandard !== 'Yes' && values.originalWithinStandard !== 'No') {
      next.originalWithinStandard = 'Original within Standard is required.';
    }
    const originalNetValueError = validateNetValue('Original Scale Net Value', values.originalNetValue);
    if (originalNetValueError) {
      next.originalNetValue = originalNetValueError;
    }
    const checkNetValueError = validateNetValue('Check Scale Net Value', values.checkNetValue);
    if (checkNetValueError) {
      next.checkNetValue = checkNetValueError;
    }
    return { ok: Object.keys(next).length === 0, next };
  };

  const onSave = () => {
    setSubmitAttempted(true);
    const result = validate();
    setFieldErrors(result.next);
    if (!result.ok || !checkScaleId) {
      scrollToError();
      return;
    }

    setServerError('');
    const payload: CheckScaleUpdateRequest = {
      checkScaleTypeCode: values.checkScaleType,
      followedGoodPracticeInd: values.followedGoodPractices === 'Yes' ? 'Y' : 'N',
      originalWithinStandardInd: values.originalWithinStandard === 'Yes' ? 'Y' : 'N',
      chkScalerCommentTxt: values.comment || undefined,
      originalScaleNetValue: parseFloat(values.originalNetValue),
      checkScaleNetValue: parseFloat(values.checkNetValue),
    };

    setIsSaving(true);
    (async () => {
      try {
        const token = await userToken();
        await API.checkScale.updateCheckScale(checkScaleId, payload, token);
        // Drop the cached tab lists so the scaler + scale site Check Scales tabs reflect the edit.
        queryClient.removeQueries({ queryKey: ['scaler-check-scales'] });
        queryClient.removeQueries({ queryKey: ['scale-site-check-scales'] });
        // The record is on screen: refetch it, so the card returns showing the saved values.
        await queryClient.invalidateQueries({ queryKey: ['checkScale', checkScaleId] });
        setIsSaving(false);
        onDone();
      } catch (err) {
        setServerError(extractApiError(err, 'Save failed'));
        setIsSaving(false);
      }
    })();
  };

  const formErrors: CheckScaleFormErrors = {
    checkScaleType: fieldErrors.checkScaleType,
    followedGoodPractices: fieldErrors.followedGoodPractices,
    originalWithinStandard: fieldErrors.originalWithinStandard,
    comment: fieldErrors.comment,
    originalNetValue: fieldErrors.originalNetValue,
    checkNetValue: fieldErrors.checkNetValue,
  };

  return (
    <>
      {submitAttempted && Object.keys(fieldErrors).length > 0 && (
        <InlineNotification
          kind="error"
          lowContrast
          title="Please fix the errors below."
          subtitle="All required fields must be filled."
        />
      )}

      {serverError && (
        <InlineNotification kind="error" lowContrast title="Save failed" subtitle={serverError} />
      )}

      <CheckScaleForm
        mode="edit"
        values={values}
        checkScaleTypeOptions={checkScaleTypeOptions}
        errors={formErrors}
        onChange={handleFormChange}
        checkScaleNumber={checkScaleNumber}
        cardAction={cardAction}
        editActions={
          <>
            <Button kind="tertiary" size="sm" type="button" noIcon onClick={onDone} disabled={isSaving}>
              Cancel
            </Button>
            <Button kind="primary" size="sm" type="button" noIcon onClick={onSave} disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      />
    </>
  );
};

export default CheckScaleEditForm;
