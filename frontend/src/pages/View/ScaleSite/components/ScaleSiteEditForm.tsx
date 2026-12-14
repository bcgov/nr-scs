import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FC, useCallback, useEffect, useMemo, useState } from 'react';

import ScaleSiteForm, {
  type ScaleSiteFormErrors,
  type ScaleSiteFormValues,
  type ScaleSiteSiteTypeOption,
} from '@/components/Form/ScaleSiteForm';
import {
  buildUpdateRequest,
  resolveScaleSiteServerErrors,
  toSiteTypeSelectOptions,
  createEmptyScaleSiteFormValues,
  scaleSiteErrorKey,
  toScaleSiteFormValues,
  validateScaleSiteForm,
} from '@/components/Form/ScaleSiteForm/logic';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { useLovOptions } from '@/hooks/useLovOptions';
import API from '@/services/APIs';
import type { ScaleMethodTypeLov } from '@/services/lov.service';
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

  const loadScaleMethodTypes = useCallback(async () => {
    const token = await userToken();
    return API.lov.getScaleMethodTypeLov(undefined, token);
  }, [userToken]);

  const {
    data: scaleMethodTypes,
    isLoading: isLoadingScaleMethodTypes,
    error: scaleMethodTypesError,
  } = useLovOptions<ScaleMethodTypeLov>(loadScaleMethodTypes, {
    cacheKey: 'scale-method-type-lov',
    errorMessage: 'Could not load site type options.',
  });

  const siteTypeOptions: ScaleSiteSiteTypeOption[] = useMemo(
    () =>
      (scaleMethodTypes ?? [])
        .filter((m): m is { code: string; description: string } => Boolean(m.code && m.description))
        .map((m) => ({ code: m.code, description: m.description })),
    [scaleMethodTypes],
  );

  // Save refuses a Reg / Dist or site type no longer offered; each check waits for its list to load.
  const districts = useCurrentDistricts();
  const siteTypesReady = !isLoadingScaleMethodTypes && !scaleMethodTypesError;
  const validationOptions = useMemo(
    () => ({
      currentDistricts: districts.ready ? districts.options : undefined,
      currentSiteTypes: siteTypesReady ? toSiteTypeSelectOptions(siteTypeOptions) : undefined,
    }),
    [districts.ready, districts.options, siteTypesReady, siteTypeOptions],
  );

  // The form's own rules, applied to the values as they are now.
  const validation = useMemo(() => validateScaleSiteForm(values, validationOptions), [values, validationOptions]);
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
      loadError={scaleMethodTypesError}
      onSave={handleSave}
      onReset={handleReset}
      onCancel={onDone}
      siteTypeOptions={siteTypeOptions}
      isLoadingSiteTypes={isLoadingScaleMethodTypes}
      regDistRetiredText={summary.regDistDisplay}
    />
  );
};

export default ScaleSiteEditForm;
