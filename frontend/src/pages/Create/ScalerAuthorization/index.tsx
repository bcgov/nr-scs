import { Save as SaveIcon } from '@carbon/icons-react';
import { Column, Grid } from '@carbon/react';
import { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import { holdFocus } from '@/hooks/useFieldErrors';
import { useCreatePageExit } from '@/pages/authorizations/useCreatePageExit';

import ScalerAuthorizationCreateForm from './ScalerAuthorizationCreateForm';
import { useScalerAuthorizationCreate } from './useScalerAuthorizationCreate';

/**
 * Add Scaler Authorization: the Create menu's page, and where the Scaler and Scale Site records'
 * "Add Authorization" goes (the Scaler's with `?scalerLicenceNo=` pre-filled). One step: every section
 * is on the page, and Save validates and saves the lot.
 */
const ScalerAuthorizationCreatePage: FC = () => {
  const [searchParams] = useSearchParams();
  const { onCancel, goToCreated } = useCreatePageExit({ noHistoryFallback: '/dashboard' });

  const form = useScalerAuthorizationCreate({
    initialScalerLicenceNo: searchParams.get('scalerLicenceNo') ?? '',
    onCreated: (id) => goToCreated(`/scaler-authorizations/view/${id}`),
  });
  const { isSubmitting, onSaveRecord } = form;

  return (
    // Laid out as nr-cbr's Add Site: the title with Cancel and Save beside it, the form's sections as
    // cards on a grey pane.
    <Grid fullWidth className="default-grid scaler-authorization-create">
      <PageTitle title="Add Scaler Authorization">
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
        <ScalerAuthorizationCreateForm form={form} />
      </Column>
    </Grid>
  );
};

export default ScalerAuthorizationCreatePage;
