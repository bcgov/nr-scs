import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FC, useCallback, useEffect, useState } from 'react';

import ScaleSiteForm, {
  type ScaleSiteFormErrors,
  type ScaleSiteFormValues,
} from '@/components/Form/ScaleSiteForm';
import {
  buildUpdateRequest,
  resolveScaleSiteServerErrors,
  createEmptyScaleSiteFormValues,
  scaleSiteErrorKey,
  toScaleSiteFormValues,
} from '@/components/Form/ScaleSiteForm/logic';
import { useScaleSiteValidation } from '@/components/Form/ScaleSiteForm/useScaleSiteValidation';
import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import type { ScaleSiteSummary } from '@/services/scaleSites.service';
import { scrollToError } from '@/utils/scrollToError';

interface Props {
  /** Back to the card's values: after a save, or on Cancel (what was typed is dropped). */
  onDone: () => void;
  summary: ScaleSiteSummary;
}

/**
 * The Summary card's edit in place (nr-cbr's pattern): "Edit Summary" turns the card's values into
 * this form, Cancel / Save changes turn it back.
 */
const ScaleSiteEditForm: FC<Props> = ({ onDone, summary }) => {
  const open = true;
  const onClose = onDone;
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const scaleSiteIdNmbr = summary.scaleSiteIdNmbr?.trim() ?? '';

  const [values, setValues] = useState<ScaleSiteFormValues>(() => toScaleSiteFormValues(summary));
  // A failed save (the banner, and what the server refused per field) is kept apart from the form's own
  // rules, which are worked out from the values on every render and shown as nr-cbr shows them
  // (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<ScaleSiteFormErrors>({});

  // The site type list and the form's own rules, applied to the values as they are now.
  const { siteTypeOptions, isLoadingSiteTypes, siteTypesError, validation } = useScaleSiteValidation(values);
  const {
    shown,
    leave,
    change,
    submit,
    reset: resetFieldErrors,
  } = useFieldErrors<string>(validation.errors, serverErrors);

  // Re-seed values from the cached summary whenever the form opens. Reuse the
  // cached summary rather than refetching — invalidation after save keeps the
  // surrounding view in sync.
  useEffect(() => {
    if (open) {
      setValues(toScaleSiteFormValues(summary));
      setFormError(null);
      setServerErrors({});
      resetFieldErrors();
    }
  }, [open, summary, resetFieldErrors]);

  const handleFieldChange = useCallback(
    <K extends keyof ScaleSiteFormValues>(field: K, value: ScaleSiteFormValues[K]) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      change(scaleSiteErrorKey(field));
    },
    [change],
  );

  const updateMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      return API.scaleSites.updateScaleSite(scaleSiteIdNmbr, buildUpdateRequest(values), token);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scale-site-summary', scaleSiteIdNmbr] });
      onClose();
    },
    onError: (error: unknown) => {
      const mapped = resolveScaleSiteServerErrors(error, 'Could not update scale site.');
      setServerErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    },
  });

  const handleReset = () => {
    setValues(open ? toScaleSiteFormValues(summary) : createEmptyScaleSiteFormValues());
    setFormError(null);
    setServerErrors({});
    resetFieldErrors();
  };

  const handleSave = () => {
    setFormError(null);
    if (!submit()) {
      scrollToError();
      return;
    }
    updateMutation.mutate();
  };

  return (
    <ScaleSiteForm
      mode="edit"
      inline
      values={values}
      onChange={handleFieldChange}
      errors={shown as ScaleSiteFormErrors}
      onFieldBlur={leave}
      isSubmitting={updateMutation.isPending}
      formError={formError}
      loadError={siteTypesError}
      onSave={handleSave}
      onReset={handleReset}
      onCancel={onDone}
      siteTypeOptions={siteTypeOptions}
      isLoadingSiteTypes={isLoadingSiteTypes}
      regDistRetiredText={summary.regDistDisplay}
    />
  );
};

export default ScaleSiteEditForm;
