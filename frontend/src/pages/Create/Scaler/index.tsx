import { Column, Grid } from '@carbon/react';
import { Save as SaveIcon } from '@carbon/icons-react';
import { useQuery } from '@tanstack/react-query';
import { type FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import ScalerForm, { type ScalerFormValues } from '@/components/Form/ScalerForm';
import {
  buildCreateRequest,
  createEmptyScalerFormValues,
  SCALER_SECTION_FIELDS,
  scalerErrorKey,
  validateScalerForm,
} from '@/components/Form/ScalerForm/logic';
import { resolveServerErrors, useScalerFormLovOptions } from '@/components/Form/ScalerForm/support';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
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
  // A failed save (the banner) is kept apart from the form's own rules, which are worked out from the
  // values on every render and shown as nr-cbr shows them (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { appointmentOptions, trainingOptions, appointmentTypesError, trainingTypesError } =
    useScalerFormLovOptions();

  const districts = useCurrentDistricts();
  const validationOptions = useMemo(
    () => ({ currentDistricts: districts.ready ? districts.options : undefined, appointmentOptions }),
    [districts.ready, districts.options, appointmentOptions],
  );

  // A client can hold only one scaler (the database's SCLR_UK): look the chosen client up as soon as
  // it is picked or typed in full, so the user hears it then rather than on Save. The server still
  // refuses a duplicate (ScalerService.createScaler) — this is the early warning.
  const clientNumber = values.client.trim();
  const checkClient = /^\d{1,8}$/.test(clientNumber);
  const existingScalerQuery = useQuery({
    queryKey: ['scaler-for-client', clientNumber],
    queryFn: async () => {
      const token = await userToken();
      const page = await API.scalers.searchScalers({ clientNumber }, { pageNumber: 0, pageSize: 1 }, token);
      return page.content?.[0]?.scalerLicenceNo ?? null;
    },
    enabled: checkClient,
    staleTime: 60_000,
    retry: false,
  });
  const existingLicence = checkClient ? (existingScalerQuery.data ?? null) : null;

  // The form's own rules, applied to the values as they are now — plus the client's existing scaler.
  const validation = useMemo(() => {
    const result = validateScalerForm(values, 'create', validationOptions);
    if (!existingLicence || result.nextErrors.client) {
      return result;
    }
    return {
      ...result,
      ok: false,
      nextErrors: {
        ...result.nextErrors,
        client: `A scaler already exists for this client (licence ${existingLicence}).`,
      },
    };
  }, [values, validationOptions, existingLicence]);
  const { shown, leave, change, submit, submitted, anyVisited } = useFieldErrors<string>(
    validation.nextErrors,
    serverErrors,
  );
  // Shown as soon as the lookup finds one, without waiting for the user to leave the field.
  useEffect(() => {
    if (existingLicence) {
      leave('client');
    }
  }, [existingLicence, leave]);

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

  const onSaveRecord = async () => {
    setFormError(null);
    const fieldsOk = submit();
    if (!fieldsOk || validation.formError) {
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
      setServerErrors(resolved.fieldErrors);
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
          <Button kind="secondary" onMouseDown={holdFocus} onClick={onCancel} disabled={isSubmitting} noIcon>
            Cancel
          </Button>
          <Button
            kind="primary"
            onMouseDown={holdFocus}
            onClick={onSaveRecord}
            renderIcon={SaveIcon}
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        <ScalerForm
          mode="create"
          values={values}
          onChange={handleFieldChange}
          fieldErrors={shown as Record<string, string>}
          onFieldBlur={leave}
          formError={formError}
          sectionError={sectionError}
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
