import { Column, Grid } from '@carbon/react';
import { Save as SaveIcon } from '@carbon/icons-react';
import { type FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import ScalerForm, { type ScalerFormValues } from '@/components/Form/ScalerForm';
import { buildCreateRequest, createEmptyScalerFormValues, validateScalerForm } from '@/components/Form/ScalerForm/logic';
import { resolveServerErrors, useScalerFormLovOptions } from '@/components/Form/ScalerForm/support';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import API from '@/services/APIs';
import { detached } from '@/utils/detached';
import { scrollToError } from '@/utils/scrollToError';

import './index.scss';

const ScalerCreatePage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const backTo = (location.state as { backTo?: string } | null)?.backTo;
  const { userToken } = useAuth();

  const [values, setValues] = useState<ScalerFormValues>(createEmptyScalerFormValues);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  // A failed save (the banner) and the appointment-or-exam rule (shown in its section) are kept apart.
  const [formError, setFormError] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { appointmentOptions, trainingOptions, appointmentTypesError, trainingTypesError } =
    useScalerFormLovOptions();

  const districts = useCurrentDistricts();
  const validationOptions = useMemo(
    () => ({ currentDistricts: districts.ready ? districts.options : undefined }),
    [districts.ready, districts.options],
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

    const result = validateScalerForm(values, 'create', validationOptions);
    setFieldErrors(result.nextErrors);
    setSectionError(result.formError);
    setFormError(null);
  }, [submitAttempted, values, validationOptions]);

  const onSaveRecord = async () => {
    setSubmitAttempted(true);
    const result = validateScalerForm(values, 'create', validationOptions);
    setFieldErrors(result.nextErrors);
    setSectionError(result.formError);
    setFormError(null);
    if (!result.ok) {
      scrollToError();
      return;
    }

    try {
      setIsSubmitting(true);
      const token = await userToken();
      const created = await API.scalers.createScaler(buildCreateRequest(values, appointmentOptions), token);
      const licenceNo = created.scalerLicenceNo;
      if (licenceNo) {
        navigate(`/scalers/view/${licenceNo}`);
        return;
      }
      setFormError('Scaler was created, but no licence number was returned.');
    } catch (error) {
      const resolved = resolveServerErrors(error, 'Could not create scaler.');
      setFieldErrors((prev) => ({ ...prev, ...resolved.fieldErrors }));
      setFormError(resolved.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cancel leaves the page the way the user came: to the caller's `backTo`, else back.
  const onCancel = () => {
    if (backTo) {
      detached(navigate(backTo));
    } else {
      detached(navigate(-1));
    }
  };

  return (
    // Laid out as nr-cbr's Add Site: the title with the page's two actions beside it, then the form's
    // sections as cards on a grey pane (the form draws them in create mode).
    <Grid fullWidth className="default-grid scaler-create">
      <PageTitle title="Scaler - Create">
        <div className="page-title-actions">
          <Button kind="secondary" onClick={onCancel} disabled={isSubmitting} noIcon>
            Cancel
          </Button>
          <Button kind="primary" onClick={onSaveRecord} renderIcon={SaveIcon} disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        <ScalerForm
          mode="create"
          values={values}
          onChange={handleFieldChange}
          fieldErrors={fieldErrors}
          formError={formError}
          sectionError={sectionError}
          submitAttempted={submitAttempted}
          isSubmitting={isSubmitting}
          appointmentOptions={appointmentOptions}
          trainingOptions={trainingOptions}
          appointmentTypesError={appointmentTypesError}
          trainingTypesError={trainingTypesError}
          onSave={onSaveRecord}
        />
      </Column>
    </Grid>
  );
};

export default ScalerCreatePage;
