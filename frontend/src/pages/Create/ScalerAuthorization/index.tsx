import { Save as SaveIcon } from '@carbon/icons-react';
import { Column, Grid } from '@carbon/react';
import { type FC } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';

import ScalerAuthorizationCreateForm from './ScalerAuthorizationCreateForm';
import { useScalerAuthorizationCreate } from './useScalerAuthorizationCreate';

/**
 * The Create menu's Scaler Authorization page. The record tabs open the same form in the Add Scaler
 * Authorization dialog (AddScalerAuthorizationDialog); both run on useScalerAuthorizationCreate.
 */
const ScalerAuthorizationCreatePage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const backTo = (location.state as { backTo?: string } | null)?.backTo;

  const form = useScalerAuthorizationCreate({
    initialScalerLicenceNo: searchParams.get('scalerLicenceNo') ?? '',
    onCreated: (id) => navigate(`/scaler-authorizations/view/${id}`),
  });
  const { showConditions, isSubmitting, onAddConditions, onSaveRecord } = form;

  // Cancel returns the way the user came: to the caller's `backTo`, else back; the dashboard only
  // when there is no history to go back to (the page was opened directly).
  const onCancel = () => {
    if (backTo) {
      navigate(backTo);
    } else if (globalThis.history.length <= 1) {
      navigate('/dashboard');
    } else {
      navigate(-1);
    }
  };

  return (
    // Laid out as nr-cbr's Add Site: the title with Cancel and the current step's action beside it
    // ("Add Conditions", then "Save"), the form's sections as cards on a grey pane.
    <Grid fullWidth className="default-grid scaler-authorization-create">
      <PageTitle title="Scaler Authorization - Create">
        <div className="page-title-actions">
          <Button kind="secondary" onClick={onCancel} disabled={isSubmitting} noIcon>
            Cancel
          </Button>
          {showConditions ? (
            <Button kind="primary" onClick={onSaveRecord} renderIcon={SaveIcon} disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          ) : (
            <Button kind="primary" onClick={onAddConditions} disabled={isSubmitting}>
              Add Conditions
            </Button>
          )}
        </div>
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        <ScalerAuthorizationCreateForm form={form} layout="page" />
      </Column>
    </Grid>
  );
};

export default ScalerAuthorizationCreatePage;
