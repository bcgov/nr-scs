import { InlineNotification, SkeletonText } from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FC, useCallback, useEffect, useMemo, useState } from 'react';

import ScalerForm, { type ScalerFormValues } from '@/components/Form/ScalerForm';
import {
  buildUpdateRequest,
  createEmptyScalerFormValues,
  SCALER_SECTION_FIELDS,
  scalerErrorKey,
  toScalerFormValues,
  validateScalerForm,
} from '@/components/Form/ScalerForm/logic';
import {
  EDIT_VISIBLE_FIELD_KEYS,
  resolveServerErrors,
  useScalerFormLovOptions,
} from '@/components/Form/ScalerForm/support';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import type { ScalerDetail } from '@/services/scalers.service';
import { scrollToError } from '@/utils/scrollToError';

interface Props {
  /** Back to the card's values: after a save, or on Cancel (what was typed is dropped). */
  onDone: () => void;
  scalerLicenceNo: string;
  /**
   * The record's org unit name (the summary's `orgUnitName`). Shown as "{name} (no longer available)"
   * when the scaler is held against a retired org unit, which the current-districts list omits.
   */
  orgUnitName?: string | null;
}

/**
 * The Summary card's edit in place (legacy updateScaler.jsp, tile P009), as nr-cbr edits a card:
 * "Edit Summary" turns the card's values into the form, Cancel / Save changes turn it back. Fetches
 * the record when opened — the cached summary can't seed the form (the appointment/exam gate and raw
 * licence type codes only exist on the detail). Delete is not part of the edit: a scaler is deleted
 * from its Scaler Search result row (`pages/Queries/Scalers/useScalerDelete`).
 */
const ScalerEditForm: FC<Props> = ({ onDone, scalerLicenceNo, orgUnitName }) => {
  const open = true;
  const onClose = onDone;
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [values, setValues] = useState<ScalerFormValues>(createEmptyScalerFormValues);
  // A failed save (the banner) is kept apart from the form's own rules, which are worked out from the
  // values on every render and shown as nr-cbr shows them (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [isResetting, setIsResetting] = useState(false);

  const detailQuery = useQuery<ScalerDetail, Error>({
    queryKey: ['scaler-detail-edit', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.scalers.getScaler(scalerLicenceNo, token);
    },
    enabled: open && Boolean(scalerLicenceNo),
  });

  // Legacy gate (ScalerBo.appointmentOrExamExists): the appointment-XOR-exam rule applies only
  // when the scaler has no prior appointment or exam; otherwise both sections are optional.
  const enforceApptExamXor = useMemo(
    () => !detailQuery.data?.appointment && !detailQuery.data?.exam,
    [detailQuery.data],
  );


  const { appointmentOptions, trainingOptions, appointmentTypesError, trainingTypesError } =
    useScalerFormLovOptions();

  // A Reg / Dist no longer in the current list (e.g. an obsolete region) fails validation on save.
  const districts = useCurrentDistricts();
  const validationOptions = useMemo(
    () => ({
      enforceApptExamXor,
      currentDistricts: districts.ready ? districts.options : undefined,
      appointmentOptions,
    }),
    [enforceApptExamXor, districts.ready, districts.options, appointmentOptions],
  );

  // The form's own rules, applied to the values as they are now.
  const validation = useMemo(
    () => validateScalerForm(values, 'edit', validationOptions),
    [values, validationOptions],
  );
  const {
    shown,
    leave,
    change,
    submit,
    reset: resetFieldErrors,
    submitted,
    anyVisited,
  } = useFieldErrors<string>(validation.nextErrors, serverErrors);

  // Re-seeds on open and on every (re)fetch — Reset relies on this
  useEffect(() => {
    if (open && detailQuery.data) {
      setValues(toScalerFormValues(detailQuery.data));
      setFormError(null);
      setServerErrors({});
      resetFieldErrors();
    }
  }, [open, detailQuery.data, resetFieldErrors]);

  // The appointment-or-exam rule belongs to the section, not one field: shown after Save, or once the
  // user has left any field of the section.
  const sectionError =
    validation.formError && (submitted || anyVisited(SCALER_SECTION_FIELDS)) ? validation.formError : null;

  const handleFieldChange = useCallback(
    <K extends keyof ScalerFormValues>(field: K, value: ScalerFormValues[K]) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      change(scalerErrorKey(field));
    },
    [change],
  );

  const updateMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      return API.scalers.updateScaler(
        scalerLicenceNo,
        buildUpdateRequest(values, appointmentOptions),
        token,
      );
    },
    onSuccess: () => {
      // Close first — the write already succeeded; refetches shouldn't hold the modal open
      onClose();
      void queryClient.invalidateQueries({ queryKey: ['scaler-summary', scalerLicenceNo] });
      void queryClient.invalidateQueries({ queryKey: ['scaler-tombstone', scalerLicenceNo] });
      void queryClient.invalidateQueries({ queryKey: ['scaler-detail-edit', scalerLicenceNo] });
      void queryClient.invalidateQueries({ queryKey: ['scaler-detail-audit', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-exams', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-appointments', scalerLicenceNo] });
    },
    onError: (error: unknown) => {
      const resolved = resolveServerErrors(error, 'Could not update scaler.', EDIT_VISIBLE_FIELD_KEYS);
      setServerErrors(resolved.fieldErrors);
      setFormError(resolved.formError);
    },
  });

  // Legacy Reset is a DB reload (viewUpdate) — refetch, then re-seed
  const handleReset = () => {
    setFormError(null);
    setServerErrors({});
    resetFieldErrors();
    setIsResetting(true);
    void detailQuery
      .refetch()
      .then((result) => {
        if (result.data) {
          setValues(toScalerFormValues(result.data));
        }
      })
      .finally(() => setIsResetting(false));
  };

  const handleSave = () => {
    setFormError(null);
    const fieldsOk = submit();
    if (!fieldsOk || validation.formError) {
      scrollToError();
      return;
    }
    updateMutation.mutate();
  };

  if (detailQuery.isLoading) {
    return <SkeletonText paragraph lineCount={6} />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <InlineNotification
        kind="error"
        lowContrast
        title="Could not load the scaler record."
        subtitle={detailQuery.error?.message ?? 'Cancel and try again.'}
      />
    );
  }

  return (
    <ScalerForm
      mode="edit"
      layout="inline"
      values={values}
      onChange={handleFieldChange}
      fieldErrors={shown as Record<string, string>}
      onFieldBlur={leave}
      formError={formError}
      sectionError={sectionError}
      isSubmitting={updateMutation.isPending}
      appointmentOptions={appointmentOptions}
      trainingOptions={trainingOptions}
      appointmentTypesError={appointmentTypesError}
      trainingTypesError={trainingTypesError}
      onSave={handleSave}
      onReset={handleReset}
      isResetting={isResetting}
      scalerLicenceNo={scalerLicenceNo}
      onCancel={onDone}
      enforceApptExamXor={enforceApptExamXor}
      regDistRetiredText={orgUnitName}
    />
  );
};

export default ScalerEditForm;
