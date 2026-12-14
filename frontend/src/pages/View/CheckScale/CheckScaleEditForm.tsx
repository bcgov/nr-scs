import { InlineNotification } from '@carbon/react';
import { useQueryClient } from '@tanstack/react-query';
import { type FC, type ReactNode, useMemo, useState } from 'react';

import { type PageEditBinding, usePageEditForm } from '@/components/core/PageEditActions/usePageEdit';
import CheckScaleForm, {
  type CheckScaleFormEditableField,
  type CheckScaleFormErrors,
  type CheckScaleFormValues,
} from '@/components/Form/CheckScaleForm';
import { buildFormValues, checkScaleTypeError } from '@/components/Form/CheckScaleForm/checkScaleViewModel';
import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import type { CheckScaleApiModel, CheckScaleUpdateRequest } from '@/services/checkScales.service';
import type { StaticLov } from '@/services/lov.service';
import { detached } from '@/utils/detached';
import { extractApiError, extractFieldErrors } from '@/utils/extractApiError';
import { validateNetValue } from '@/utils/netValue';
import { scrollToError } from '@/utils/scrollToError';

interface Props {
  checkScaleId: string;
  /** The loaded record; the form is seeded from it each time the edit opens. */
  checkScale: CheckScaleApiModel;
  checkScaleTypeOptions: StaticLov[];
  checkScaleNumber?: ReactNode;
  /** The details card's header actions while editing. */
  cardAction?: ReactNode;
  /** The page's title-bar Cancel / Save changes: Save changes runs this form's save. */
  pageEdit: PageEditBinding;
  /** Back to the record's values after a save. */
  onDone: () => void;
}

/**
 * The check scale's edit in place (legacy updateCheckScale.jsp, P077), as nr-cbr edits a card: "Edit
 * Check Scale Details" turns the details and comparison cards into their inputs, one form since one PUT
 * saves them both. Its Cancel / Save changes are the page's, in the title bar (`pageEdit`). The state,
 * validation and payload are the former Edit Check Scale page's.
 */
const CheckScaleEditForm: FC<Props> = ({
  checkScaleId,
  checkScale,
  checkScaleTypeOptions,
  checkScaleNumber,
  cardAction,
  pageEdit,
  onDone,
}) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [values, setValues] = useState<CheckScaleFormValues>(() => buildFormValues(checkScale, 2));
  // What the server refused (a type no longer in effect), apart from the form's own rules, which are
  // worked out from the values on every render and shown as nr-cbr shows them (useFieldErrors).
  const [serverErrors, setServerErrors] = useState<CheckScaleFormErrors>({});
  const [serverError, setServerError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // The form's own rules, applied to the values as they are now.
  const validation = useMemo(() => {
    const next: CheckScaleFormErrors = {};
    const typeError = checkScaleTypeError(values.checkScaleType, checkScaleTypeOptions);
    if (typeError) {
      next.checkScaleType = typeError;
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
    return next;
  }, [values, checkScaleTypeOptions]);
  const { shown, leave, change, submit } = useFieldErrors<CheckScaleFormEditableField>(
    validation,
    serverErrors,
  );

  const handleFormChange = (field: CheckScaleFormEditableField, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value as CheckScaleFormValues[typeof field] }));
    change(field);
  };

  const onSave = () => {
    const ok = submit();
    if (!ok || !checkScaleId) {
      scrollToError();
      return;
    }

    setServerError('');
    setServerErrors({});
    const payload: CheckScaleUpdateRequest = {
      checkScaleTypeCode: values.checkScaleType,
      followedGoodPracticeInd: values.followedGoodPractices === 'Yes' ? 'Y' : 'N',
      originalWithinStandardInd: values.originalWithinStandard === 'Yes' ? 'Y' : 'N',
      chkScalerCommentTxt: values.comment || undefined,
      originalScaleNetValue: Number.parseFloat(values.originalNetValue),
      checkScaleNetValue: Number.parseFloat(values.checkNetValue),
    };

    setIsSaving(true);
    const save = async () => {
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
        // A type no longer in effect (the server's ReferenceDataValidator) shows under its select.
        const typeFieldError = extractFieldErrors(err).find((fe) => fe.field === 'checkScaleTypeCode');
        if (typeFieldError) {
          setServerErrors({ checkScaleType: typeFieldError.message });
          scrollToError();
        } else {
          setServerError(extractApiError(err, 'Save failed'));
        }
        setIsSaving(false);
      }
    };
    detached(save());
  };

  usePageEditForm(pageEdit, onSave, isSaving);

  return (
    <>
      {/* A failed save only: client-side validation shows under the fields. */}
      {serverError && (
        <InlineNotification kind="error" lowContrast title="Save failed" subtitle={serverError} />
      )}

      <CheckScaleForm
        mode="edit"
        values={values}
        checkScaleTypeOptions={checkScaleTypeOptions}
        errors={shown}
        onChange={handleFormChange}
        onFieldBlur={leave}
        checkScaleNumber={checkScaleNumber}
        cardAction={cardAction}
      />
    </>
  );
};

export default CheckScaleEditForm;
