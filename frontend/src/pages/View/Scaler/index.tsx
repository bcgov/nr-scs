import { TrashCan } from '@carbon/icons-react';
import { Button as CarbonButton, Column, Grid, InlineNotification, SkeletonText } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import PageTitle from '@/components/core/PageTitle';
import PermissionGate from '@/components/PermissionGate';
import { useAuth } from '@/context/auth/useAuth';
import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import { useTabRouting } from '@/hooks/useTabRouting';
import API from '@/services/APIs';
import { extractApiError, isForbiddenError } from '@/utils/extractApiError';
import type { ScalerSummary } from '@/services/scalers.service';
import type { ScalerTombstone } from '@/services/scalersTombstone.types';

import ScalerTabs from './components/ScalerTabs';
import { SCALER_TABS } from './components/scalerTabDefinitions';
import { useScalerDelete } from './useScalerDelete';
import './index.scss';

const ScalerViewPage: React.FC = () => {
  const { scalerLicenceNo } = useParams<{ scalerLicenceNo: string }>();
  const navigate = useNavigate();
  const { userToken } = useAuth();
  const { can } = usePermissions();

  // Only the sections this user may see. Their slugs drive useTabRouting, so tab index and `?tab=`
  // stay aligned once a section is hidden — and a deep link to a hidden section (e.g. an Industry
  // Scaler opening ?tab=risk-rating) resolves to the first visible tab instead of a blank panel.
  const visibleTabs = React.useMemo(
    () => SCALER_TABS.filter((tab) => can(tab.permission)),
    [can],
  );
  const tabSlugs = React.useMemo(() => visibleTabs.map((tab) => tab.slug), [visibleTabs]);
  const { activeTabIndex, onTabChange } = useTabRouting(tabSlugs);

  // As nr-cbr's Structure page: the section, then the search that leads here. A role without the
  // scaler search reaches the record from elsewhere, so it gets no trail to a page it cannot open.
  const breadCrumbs = can(PERMISSIONS.SCALER_QUERY)
    ? [
        { name: 'Queries', path: '/client' },
        { name: 'Scaler Search', path: '/scalers' },
      ]
    : undefined;
  const title = scalerLicenceNo ? `Scaler ${scalerLicenceNo}` : 'Scaler';

  const summaryQuery = useQuery<ScalerSummary, Error>({
    queryKey: ['scaler-summary', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      if (!scalerLicenceNo) {
        throw new Error('Scaler licence number is not provided');
      }
      return API.scalers.getScalerSummary(scalerLicenceNo, token);
    },
    enabled: Boolean(scalerLicenceNo),
  });

  const tombstoneQuery = useQuery<ScalerTombstone | null, Error>({
    queryKey: ['scaler-tombstone', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      if (!scalerLicenceNo) {
        throw new Error('Scaler licence number is not provided');
      }
      return API.scalers.getScalerTombstone(scalerLicenceNo, token);
    },
    enabled: Boolean(scalerLicenceNo),
  });

  const loading = summaryQuery.isLoading || tombstoneQuery.isLoading;
  const failed = !loading && (summaryQuery.isError || !summaryQuery.data || !scalerLicenceNo);
  const denied = isForbiddenError(summaryQuery.error);
  const recordLoaded = !loading && !failed && Boolean(summaryQuery.data) && Boolean(scalerLicenceNo);

  const scalerDelete = useScalerDelete(scalerLicenceNo);

  return (
    // Laid out as nr-cbr's Structure page: title over icon tabs, the tabs over a grey pane that runs
    // to the page's edges, each section a white card on it.
    <Grid fullWidth className="default-grid view-scaler">
      <PageTitle title={title} breadCrumbs={breadCrumbs}>
        {recordLoaded ? (
          <div className="page-title-actions">
            {/* nr-cbr's title actions: Delete last, as danger--tertiary. It left the Summary card's edit:
                §C's "Summary – Edit" is RU for the scaling managers and RUD only for the administrator,
                so it is gated on its own verb, not on the edit. */}
            <PermissionGate permission={PERMISSIONS.SCALER_DELETE}>
              <CarbonButton
                kind="danger--tertiary"
                size="md"
                renderIcon={TrashCan}
                onClick={scalerDelete.requestDelete}
                disabled={scalerDelete.isDeleting}
              >
                Delete
              </CarbonButton>
            </PermissionGate>
          </div>
        ) : null}
      </PageTitle>

      {loading && (
        <Column sm={4} md={8} lg={16}>
          <div data-testid="scaler-view-loading">
            <SkeletonText paragraph lineCount={10} />
          </div>
        </Column>
      )}

      {failed && (
        <Column sm={4} md={8} lg={16}>
          <InlineNotification
            kind={denied ? 'warning' : 'error'}
            lowContrast
            hideCloseButton
            title="Could not load scaler"
            subtitle={
              denied
                ? 'You do not have access to this record.'
                : extractApiError(summaryQuery.error, 'Could not retrieve scaler data.')
            }
            data-testid="scaler-view-error"
          />
          <Button kind="secondary" type="button" className="view-scaler__error-back" onClick={() => navigate(-1)}>
            Back
          </Button>
        </Column>
      )}

      {!loading && !failed && summaryQuery.data && scalerLicenceNo && (
        <Column sm={4} md={8} lg={16}>
          {scalerDelete.deleteError ? (
            <InlineNotification
              kind="error"
              lowContrast
              title="Could not delete the scaler."
              subtitle={scalerDelete.deleteError}
              onCloseButtonClick={scalerDelete.clearDeleteError}
              className="view-scaler__notification"
              data-testid="scaler-delete-error"
            />
          ) : null}
          <ScalerTabs
            activeTabIndex={activeTabIndex}
            onTabChange={onTabChange}
            scalerLicenceNo={scalerLicenceNo}
            summary={summaryQuery.data}
            tombstone={tombstoneQuery.data}
            tabs={visibleTabs}
          />
        </Column>
      )}

      {scalerDelete.confirmOpen ? (
        <Dialog
          open
          heading="Delete Scaler Record"
          variant="confirm"
          data-testid="scaler-delete-dialog"
          onRequestClose={scalerDelete.cancelDelete}
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton kind="tertiary" size="md" type="button" onClick={scalerDelete.cancelDelete}>
              Cancel
            </CarbonButton>
            <CarbonButton
              kind="danger"
              size="md"
              type="button"
              onClick={scalerDelete.confirmDelete}
              disabled={scalerDelete.isDeleting}
            >
              Delete
            </CarbonButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </Grid>
  );
};

export default ScalerViewPage;
