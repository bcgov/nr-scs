import { Column, Grid } from '@carbon/react';
import { Save as SaveIcon } from '@carbon/icons-react';
import { type FC, useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import ScaleSiteForm, {
  type ScaleSiteFormErrors,
  type ScaleSiteFormValues,
} from '@/components/Form/ScaleSiteForm';
import {
  buildCreateRequest,
  resolveScaleSiteServerErrors,
  createEmptyScaleSiteFormValues,
  scaleSiteErrorKey,
} from '@/components/Form/ScaleSiteForm/logic';
import { useScaleSiteValidation } from '@/components/Form/ScaleSiteForm/useScaleSiteValidation';
import { useAuth } from '@/context/auth/useAuth';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import { detached } from '@/utils/detached';
import { scrollToError } from '@/utils/scrollToError';

import './index.scss';

const ScaleSiteCreatePage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const backTo = (location.state as { backTo?: string } | null)?.backTo;
  const { userToken } = useAuth();

  const [values, setValues] = useState<ScaleSiteFormValues>(createEmptyScaleSiteFormValues);
  // A failed save (the banner, and what the server refused per field) is kept apart from the form's own
  // rules, which are worked out from the values on every render and shown as nr-cbr shows them
  // (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<ScaleSiteFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The site type list and the form's own rules, applied to the values as they are now.
  const { siteTypeOptions, isLoadingSiteTypes, siteTypesError, validation } = useScaleSiteValidation(values);
  const { shown, leave, change, submit } = useFieldErrors<string>(validation.errors, serverErrors);

  const handleFieldChange = useCallback(
    <K extends keyof ScaleSiteFormValues>(field: K, value: ScaleSiteFormValues[K]) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      change(scaleSiteErrorKey(field));
    },
    [change],
  );

  // Cancel leaves the page the way the user came: to the caller's `backTo`, else back.
  const handleCancel = () => {
    if (backTo) {
      detached(navigate(backTo));
    } else {
      detached(navigate(-1));
    }
  };

  const handleSave = async () => {
    setFormError(null);
    if (!submit()) {
      scrollToError();
      return;
    }

    try {
      setIsSubmitting(true);
      const token = await userToken();
      const created = await API.scaleSites.createScaleSite(buildCreateRequest(values), token);
      const newId = created.scaleSiteIdNmbr;
      if (newId) {
        navigate(`/scale-sites/view/${encodeURIComponent(newId)}`);
        return;
      }
      setFormError('Scale site was created, but no scale site number was returned.');
    } catch (error) {
      const mapped = resolveScaleSiteServerErrors(error, 'Could not create scale site.');
      setServerErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveLabel = isSubmitting ? 'Saving…' : 'Save';

  return (
    // Laid out as nr-cbr's Add Site: the title with Cancel / Save beside it, the form's sections
    // as white cards on a grey pane (styles/_cbr-layout.scss).
    <Grid fullWidth className="default-grid create-scale-site">
      <PageTitle title="Scale Site - Create">
        <div className="page-title-actions">
          <Button
            kind="secondary"
            type="button"
            onMouseDown={holdFocus}
            onClick={handleCancel}
            disabled={isSubmitting}
            noIcon
          >
            Cancel
          </Button>
          <Button
            kind="primary"
            type="button"
            onMouseDown={holdFocus}
            onClick={handleSave}
            renderIcon={SaveIcon}
            disabled={isSubmitting}
            data-testid="scale-site-create-save"
          >
            {saveLabel}
          </Button>
        </div>
      </PageTitle>

      <Column sm={4} md={8} lg={16}>
        <div className="record-page__pane">
          <ScaleSiteForm
            card
            mode="create"
            values={values}
            onChange={handleFieldChange}
            errors={shown as ScaleSiteFormErrors}
            onFieldBlur={leave}
            isSubmitting={isSubmitting}
            formError={formError}
            loadError={siteTypesError}
            onSave={handleSave}
            siteTypeOptions={siteTypeOptions}
            isLoadingSiteTypes={isLoadingSiteTypes}
          />
        </div>
      </Column>
    </Grid>
  );
};

export default ScaleSiteCreatePage;
