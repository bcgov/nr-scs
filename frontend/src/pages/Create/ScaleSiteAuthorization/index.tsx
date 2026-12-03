import { Save as SaveIcon } from '@carbon/icons-react';
import { Column, Grid } from '@carbon/react';
import { type FC } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';

import ScaleSiteAuthorizationCreateForm from './ScaleSiteAuthorizationCreateForm';
import { useScaleSiteAuthorizationCreate } from './useScaleSiteAuthorizationCreate';

/**
 * The Create menu's Scale Site Authorization page. The Scale Site record's Site Authorizations tab
 * opens the same form in the Add Scale Site Authorization dialog (AddScaleSiteAuthorizationDialog);
 * both run on useScaleSiteAuthorizationCreate.
 */
const ScaleSiteAuthorizationCreatePage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const backTo = (location.state as { backTo?: string } | null)?.backTo;

  const form = useScaleSiteAuthorizationCreate({
    initialScaleSiteIdNmbr: searchParams.get('scaleSiteIdNmbr') ?? '',
    onCreated: (id) => navigate(`/scale-site-authorizations/view/${id}`),
  });
  const { showConditions, isSubmitting, onAddConditions, onSaveRecord } = form;

  // Cancel returns the way the user came: to the caller's `backTo`, else back.
  const onCancel = () => {
    if (backTo) {
      navigate(backTo);
    } else {
      navigate(-1);
    }
  };

  return (
    // Laid out as nr-cbr's Add Site: the title with Cancel and the current step's action beside it
    // ("Add Conditions", then "Save"), the form's sections as cards on a grey pane.
    <Grid fullWidth className="default-grid scale-site-authorization-create">
      <PageTitle title="Scale Site Authorization - Create">
        {/* Outside the form's fieldset, so each carries the fieldset's disabled-while-saving. */}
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
        <ScaleSiteAuthorizationCreateForm form={form} layout="page" />
      </Column>
    </Grid>
  );
};

export default ScaleSiteAuthorizationCreatePage;
