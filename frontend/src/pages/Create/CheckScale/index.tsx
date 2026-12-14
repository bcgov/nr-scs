import { Column, Form, Grid } from '@carbon/react';
import { Save as SaveIcon, Scales, Tree } from '@carbon/icons-react';
import type { FC } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import RecordCard from '@/components/core/RecordCard';
import SpeciesProductGradeSummary from '@/components/core/SpeciesProductGradeSummary';
import CheckScaleForm from '@/components/Form/CheckScaleForm';
import { holdFocus } from '@/hooks/useFieldErrors';
import { detached } from '@/utils/detached';

import { CheckScaleCreateNotices, CheckScaleReturnFields } from './CheckScaleCreateParts';
import { useCheckScaleCreate } from './useCheckScaleCreate';

/**
 * The Create menu's "Check Scale" page (`/check-scales/create`). The record pages' "Add Check Scale"
 * opens the same flow ({@link useCheckScaleCreate}) in a dialog instead — see CheckScaleCreateDialog.
 */
const CheckScaleCreatePage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const backTo = (location.state as { backTo?: string } | null)?.backTo;
  const flow = useCheckScaleCreate({
    onCreated: (checkScaleId) => navigate(`/check-scales/view/${encodeURIComponent(checkScaleId)}`),
  });
  const { values, isSaving, isValidating } = flow;
  const busy = isSaving || isValidating;

  // Cancel leaves the page the way the user came: to the caller's `backTo`, else back.
  const onCancel = () => {
    if (backTo) {
      detached(navigate(backTo));
    } else {
      detached(navigate(-1));
    }
  };

  return (
    // Laid out as nr-cbr's Add Site: the title with the step's two actions beside it (Cancel, then Next
    // on step 1 or Save on step 2), then the form's sections as cards on a grey pane.
    <Grid fullWidth className="default-grid create-check-scale">
      <PageTitle title="Check Scale - Create">
        <div className="page-title-actions">
          <Button kind="secondary" onMouseDown={holdFocus} onClick={onCancel} disabled={busy} noIcon>
            Cancel
          </Button>
          {flow.onStepTwo ? (
            <Button
              kind="primary"
              onMouseDown={holdFocus}
              onClick={flow.onCreate}
              renderIcon={SaveIcon}
              disabled={isSaving}
            >
              {isSaving ? 'Saving…' : 'Save'}
            </Button>
          ) : (
            <Button kind="primary" onMouseDown={holdFocus} onClick={flow.onNext} disabled={isValidating}>
              {isValidating ? 'Validating…' : 'Next'}
            </Button>
          )}
        </div>
      </PageTitle>

      <Column sm={4} md={8} lg={16}>
        <div className="record-page__pane">
          <CheckScaleCreateNotices flow={flow} />

          {flow.onStepTwo ? (
            <div className="check-scale-create-form record-card-stack">
              <CheckScaleForm
                mode="create"
                values={values}
                checkScaleTypeOptions={flow.checkScaleTypeOptions}
                errors={flow.formErrors}
                onChange={flow.handleFormChange}
                onFieldBlur={flow.leaveFormField}
                checkScaleNumber={flow.checkScaleNumber}
              />

              <RecordCard title="Species Product Grade Summary" icon={Tree} testId="check-scale-species">
                <div className="record-card__table-scroll">
                  <SpeciesProductGradeSummary rows={flow.speciesRows} isSortable size="md" />
                </div>
              </RecordCard>
            </div>
          ) : (
            <Form onSubmit={(e) => e.preventDefault()} className="check-scale-create-form">
              <RecordCard title="Check Scale" icon={Scales} testId="check-scale-create">
                <CheckScaleReturnFields flow={flow} />
              </RecordCard>
            </Form>
          )}
        </div>
      </Column>
    </Grid>
  );
};

export default CheckScaleCreatePage;
