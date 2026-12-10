import { ChartColumn, TrashCan } from '@carbon/icons-react';
import { Button as CarbonButton, InlineNotification, SkeletonText } from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ComponentProps, type FC, type ReactNode, useState } from 'react';
import { useLocation } from 'react-router-dom';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import RecordCard from '@/components/core/RecordCard';
import SummaryCheckScaleListTable from '@/components/core/SummaryCheckScaleListTable';
import { useAuth } from '@/context/auth/useAuth';
import { useCheckScaleTypeLov } from '@/hooks/useCheckScaleTypeLov';
import API from '@/services/APIs';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import type { SummaryCheckScaleRow } from '@/services/summaryCheckScales.service';
import { extractApiError } from '@/utils/extractApiError';

interface Props {
  isActive: boolean;
  scalerLicenceNo: string;
}

/**
 * Scaler view "Summary Check Scales" tab (legacy P132, summaryCheckScaleList.jsp). The summary
 * sibling of {@link CheckScalesTab}: a list of the scaler's summary check scales with an Add entry
 * point — but no statistics block and no filter (legacy summary list has neither). The Add button
 * and the Check Scale # drilldown carry { backTo, scalerName } route state so the existing
 * create/update pages' context-sensitive Back button returns to this tab.
 *
 * Each row carries Delete, which confirms and deletes the whole record here. There is no row Edit: the
 * Check Scale # opens the record, whose title bar has Edit. The licence # columns open the scaler in a
 * new tab.
 */
type SummaryCheckScalesBodyProps = {
  hasLicence: boolean;
  isPending: boolean;
  isError: boolean;
  errorMessage?: string;
  rows: SummaryCheckScaleRow[];
  typeDescriptions: ComponentProps<typeof SummaryCheckScaleListTable>['checkScaleTypeDescriptions'];
  navState: ComponentProps<typeof SummaryCheckScaleListTable>['drilldownState'];
  renderRowActions?: (row: SummaryCheckScaleRow) => ReactNode;
};

/** The card's content: a sentence without a licence, a skeleton, the load error, or the list. */
const SummaryCheckScalesBody: FC<SummaryCheckScalesBodyProps> = ({
  hasLicence,
  isPending,
  isError,
  errorMessage,
  rows,
  typeDescriptions,
  navState,
  renderRowActions,
}) => {
  if (!hasLicence) {
    return <p className="record-card__empty">No scaler licence number is available for this record.</p>;
  }
  if (isPending) {
    return <SkeletonText paragraph lineCount={6} />;
  }
  if (isError) {
    return (
      <InlineNotification
        kind="error"
        lowContrast
        hideCloseButton
        title="Could not load summary check scales"
        subtitle={errorMessage ?? 'The summary check scales for this scaler could not be retrieved.'}
      />
    );
  }
  if (rows.length === 0) {
    return <p className="record-card__empty">This scaler has no summary check scales.</p>;
  }
  return (
    <div className="record-card__table-scroll">
      <SummaryCheckScaleListTable
        rows={rows}
        checkScaleTypeDescriptions={typeDescriptions}
        drilldownState={navState}
        renderRowActions={renderRowActions}
      />
    </div>
  );
};

const SummaryCheckScalesTab: FC<Props> = ({ isActive, scalerLicenceNo }) => {
  const { userToken } = useAuth();
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const navigate = useTrailNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { canAny } = usePermissions();

  /**
   * Whether the Actions column exists at all: a role without delete would otherwise get a column of
   * empty cells. Same treatment as the Performance Remarks tab.
   */
  const showRowActions = canAny([PERMISSIONS.SUMMARY_CHECK_SCALE_DELETE]);

  const [deleteCandidate, setDeleteCandidate] = useState<SummaryCheckScaleRow | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const normalizedScalerLicenceNo = scalerLicenceNo.trim();

  const tabQuery = useQuery({
    queryKey: ['scaler-summary-check-scales', normalizedScalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.summaryCheckScale.getScalerSummaryCheckScales(normalizedScalerLicenceNo, token);
    },
    enabled: isActive && normalizedScalerLicenceNo.length > 0,
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (deleteCandidate?.checkScaleId == null) {
        throw new Error('No summary check scale selected for delete.');
      }
      const token = await userToken();
      await API.summaryCheckScale.deleteSummaryCheckScale(deleteCandidate.checkScaleId, token);
      return deleteCandidate.checkScaleId;
    },
    onSuccess: async (checkScaleId) => {
      setDeleteError(null);
      setDeleteCandidate(null);
      // The record is gone: drop its cached update-page copy, then reload this list.
      queryClient.removeQueries({ queryKey: ['summaryCheckScale', String(checkScaleId)] });
      await queryClient.invalidateQueries({ queryKey: ['scaler-summary-check-scales'] });
    },
    onError: (error: unknown) => {
      setDeleteError(extractApiError(error, 'Could not delete the summary check scale.'));
      setDeleteCandidate(null);
    },
  });

  const { descriptions: typeDescriptions } = useCheckScaleTypeLov(isActive);

  // Seeds the create/update pages: Back target + Back-button gate, and the create licence pre-fill.
  const navState = {
    backTo: `${location.pathname}${location.search}`,
    scalerName: normalizedScalerLicenceNo,
    originalScalerLicenceNo: normalizedScalerLicenceNo,
  };

  // In the card's header, as nr-cbr's "Add …" buttons.
  const addAction = (
    <PermissionGate permission={PERMISSIONS.SUMMARY_CHECK_SCALE_CREATE}>
      <Button
        kind="tertiary"
        type="button"
        size="sm"
        onClick={() => navigate('/summary-check-scales/create', { state: navState })}
      >
        Add Summary Check Scale
      </Button>
    </PermissionGate>
  );

  const renderRowActions = (row: SummaryCheckScaleRow) =>
    row.checkScaleId != null ? (
      <div className="record-card__row-actions">
        <PermissionGate permission={PERMISSIONS.SUMMARY_CHECK_SCALE_DELETE}>
          <Button
            kind="danger--ghost"
            size="sm"
            type="button"
            renderIcon={TrashCan}
            onClick={() => {
              setDeleteError(null);
              setDeleteCandidate(row);
            }}
          >
            Delete
          </Button>
        </PermissionGate>
      </div>
    ) : null;

  const summaryCheckScales = tabQuery.data?.summaryCheckScales ?? [];
  const hasLicence = normalizedScalerLicenceNo.length > 0;

  return (
    <div className="scs__tab-view__panel">
      {deleteError ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Could not delete the summary check scale."
          subtitle={deleteError}
          onCloseButtonClick={() => setDeleteError(null)}
          className="view-scaler__notification"
        />
      ) : null}

      <RecordCard
        title="Summary Check Scales"
        icon={ChartColumn}
        testId="scaler-section-summary-check-scales"
        action={hasLicence ? addAction : undefined}
      >
        <SummaryCheckScalesBody
          hasLicence={hasLicence}
          isPending={tabQuery.isPending}
          isError={tabQuery.isError}
          errorMessage={tabQuery.error?.message}
          rows={summaryCheckScales}
          typeDescriptions={typeDescriptions}
          navState={navState}
          renderRowActions={showRowActions ? renderRowActions : undefined}
        />
      </RecordCard>

      {deleteCandidate ? (
        <Dialog
          open
          onRequestClose={() => setDeleteCandidate(null)}
          heading="Delete Summary Check Scale"
          variant="confirm"
          data-testid="summary-check-scale-delete-dialog"
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton kind="tertiary" size="md" type="button" onClick={() => setDeleteCandidate(null)}>
              Cancel
            </CarbonButton>
            <CarbonButton
              kind="danger"
              size="md"
              type="button"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              Delete
            </CarbonButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </div>
  );
};

export default SummaryCheckScalesTab;
