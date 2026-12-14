import { Save as SaveIcon } from '@carbon/icons-react';
import { Column, Grid } from '@carbon/react';
import { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import { holdFocus } from '@/hooks/useFieldErrors';
import { useCreatePageExit } from '@/pages/authorizations/useCreatePageExit';

import ScaleSiteAuthorizationCreateForm from './ScaleSiteAuthorizationCreateForm';
import { useScaleSiteAuthorizationCreate } from './useScaleSiteAuthorizationCreate';

/**
 * Add Scale Site Authorization: the Create menu's page, and where the Scale Site record's "Add
 * Authorization" goes (with `?scaleSiteIdNmbr=` pre-filled). One step: the authorization and its
 * conditions are on the page together, and Save validates and saves the lot.
 */
const ScaleSiteAuthorizationCreatePage: FC = () => {
  const [searchParams] = useSearchParams();
  const { onCancel, goToCreated } = useCreatePageExit();

  const form = useScaleSiteAuthorizationCreate({
    initialScaleSiteIdNmbr: searchParams.get('scaleSiteIdNmbr') ?? '',
    onCreated: (id) => goToCreated(`/scale-site-authorizations/view/${id}`),
  });
  const { isSubmitting, onSaveRecord } = form;

  return (
    // Laid out as nr-cbr's Add Site: the title with Cancel and Save beside it, the form's sections as
    // cards on a grey pane.
    <Grid fullWidth className="default-grid scale-site-authorization-create">
      <PageTitle title="Add Scale Site Authorization">
        {/* Outside the form's fieldset, so each carries the fieldset's disabled-while-saving. */}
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
        <ScaleSiteAuthorizationCreateForm form={form} />
      </Column>
    </Grid>
  );
};

export default ScaleSiteAuthorizationCreatePage;
