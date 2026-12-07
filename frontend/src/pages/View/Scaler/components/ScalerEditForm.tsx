import { InlineNotification, SkeletonText } from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FC, useCallback, useEffect, useMemo, useState } from 'react';

import ScalerForm, { type ScalerFormValues } from '@/components/Form/ScalerForm';
import { buildUpdateRequest, createEmptyScalerFormValues, toScalerFormValues, validateScalerForm } from '@/components/Form/ScalerForm/logic';
import {
  EDIT_VISIBLE_FIELD_KEYS,
  resolveServerErrors,
  useScalerFormLovOptions,
} from '@/components/Form/ScalerForm/support';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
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
 * licence type codes only exist on the detail). Delete is not part of the edit: it is the record's
 * title-bar action (`useScalerDelete`).
 */
const ScalerEditForm: FC<Props> = ({ onDone, scalerLicenceNo, orgUnitName }) => {
  const open = true;
  const onClose = onDone;
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [values, setValues] = useState<ScalerFormValues>(createEmptyScalerFormValues);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  // A failed save (the banner) and the appointment-or-exam rule (shown in its section) are kept apart.
  const [formError, setFormError] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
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

  // Re-seeds on open and on every (re)fetch — Reset relies on this
  useEffect(() => {
    if (open && detailQuery.data) {
      setValues(toScalerFormValues(detailQuery.data));
      setSubmitAttempted(false);
      setFormError(null);
      setSectionError(null);
      setFieldErrors({});
    }
  }, [open, detailQuery.data]);

  const { appointmentOptions, trainingOptions, appointmentTypesError, trainingTypesError } =
    useScalerFormLovOptions();

  // A Reg / Dist no longer in the current list (e.g. an obsolete region) fails validation on save.
  const districts = useCurrentDistricts();
  const validationOptions = useMemo(
    () => ({ enforceApptExamXor, currentDistricts: districts.ready ? districts.options : undefined }),
    [enforceApptExamXor, districts.ready, districts.options],
  );

  const handleFieldChange = useCallback(
    <K extends keyof ScalerFormValues>(field: K, value: ScalerFormValues[K]) => {
      setValues((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  useEffect(() => {
    if (!submitAttempted) {
      return;
    }

    const result = validateScalerForm(values, 'edit', validationOptions);
    setFieldErrors(result.nextErrors);
    setSectionError(result.formError);
    setFormError(null);
  }, [submitAttempted, values, validationOptions]);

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
      setFieldErrors((prev) => ({ ...prev, ...resolved.fieldErrors }));
      setFormError(resolved.formError);
    },
  });

  // Legacy Reset is a DB reload (viewUpdate) — refetch, then re-seed
  const handleReset = () => {
    setSubmitAttempted(false);
    setFormError(null);
    setSectionError(null);
    setFieldErrors({});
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
    setSubmitAttempted(true);
    const result = validateScalerForm(values, 'edit', validationOptions);
    setFieldErrors(result.nextErrors);
    setSectionError(result.formError);
    setFormError(null);
    if (!result.ok) {
      scrollToError();
      return;
    }
    updateMutation.mutate();
  };

  return (
    <>
      {detailQuery.isLoading ? (
        <SkeletonText paragraph lineCount={6} />
      ) : detailQuery.isError || !detailQuery.data ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Could not load the scaler record."
          subtitle={detailQuery.error?.message ?? 'Cancel and try again.'}
        />
      ) : (
        <ScalerForm
          mode="edit"
          layout="inline"
          values={values}
          onChange={handleFieldChange}
          fieldErrors={fieldErrors}
          formError={formError}
          sectionError={sectionError}
          submitAttempted={submitAttempted}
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
      )}
    </>
  );
};

export default ScalerEditForm;
