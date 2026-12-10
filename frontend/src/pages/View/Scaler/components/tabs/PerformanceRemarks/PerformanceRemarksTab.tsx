import { Chat, Edit as EditIcon, Misuse, Save as SaveIcon, TrashCan } from '@carbon/icons-react';
import { Button as CarbonButton, InlineNotification, SkeletonText } from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FC, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import PermissionLink from '@/components/core/PermissionLink';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import Button from '@/components/core/Button';
import DateInput from '@/components/core/DateInput';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import TableResource from '@/components/Form/TableResource';
import { toPageableContent, useClientTableSort } from '@/components/Form/TableResource/clientTable';
import type { TableHeaderType } from '@/components/Form/TableResource/types';
import { useAuth } from '@/context/auth/useAuth';
import { asText } from '@/pages/View/Scaler/utils';
import API from '@/services/APIs';
import { extractApiError } from '@/utils/extractApiError';

import type { ScalerPerformanceRemarkDetail } from '@/services/scalerPerformanceRemarks.types';
import type { ScalerSummary } from '@/services/scalers.service';
import PerformanceRemarkDetailView from './PerformanceRemarkDetailView';
import PerformanceRemarksAction from './PerformanceRemarksAction';
import { checkScaleViewPath, issueTypeLabel } from './performanceRemarkDisplay';

interface Props {
  isActive: boolean;
  scalerLicenceNo: string;
  summary: ScalerSummary;
}

type RemarkRow = ScalerPerformanceRemarkDetail & {
  issueType: string | null;
  actions: null;
};

const NUMERIC_SORT_KEYS = new Set<keyof RemarkRow>([
  'scalerPerformanceRemarkId',
  'checkScaleId',
]);

/** The Issue # cell: a button opening the remark's card, or plain text with no id. */
const issueNumberCell = (row: RemarkRow | undefined, onOpen: (remark: RemarkRow) => void) =>
  row?.scalerPerformanceRemarkId != null ? (
    <button
      type="button"
      className="scs__tab-view__table-link scs__tab-view__table-link--button"
      onClick={() => onOpen(row)}
    >
      {asText(row.scalerPerformanceRemarkId)}
    </button>
  ) : (
    asText(row?.scalerPerformanceRemarkId)
  );

/** The Associated Check Scale # cell: a link to the check scale, or plain text with none. */
const checkScaleCell = (row: RemarkRow | undefined) =>
  row?.checkScaleId != null ? (
    <PermissionLink
      className="scs__tab-view__table-link"
      permission={PERMISSIONS.CHECK_SCALE_QUERY}
      to={checkScaleViewPath(row.checkScaleId)}
    >
      {asText(row.checkScaleId)}
    </PermissionLink>
  ) : (
    asText(row?.checkScaleId)
  );

interface LicenceCancellationCardProps {
  canCancelLicence: boolean;
  cancelledDate: string;
  cancelError: string | null;
  saved: boolean;
  saving: boolean;
  onDateChange: (value: string) => void;
  onSave: () => void;
}

/** The licence cancelled date: editable with the cancellation permission, otherwise a read-only value. */
const LicenceCancellationCard: FC<LicenceCancellationCardProps> = ({
  canCancelLicence,
  cancelledDate,
  cancelError,
  saved,
  saving,
  onDateChange,
  onSave,
}) => (
  <RecordCard title="Licence Cancellation" icon={Misuse} testId="scaler-section-licence-cancellation">
    {cancelError ? (
      <InlineNotification
        kind="error"
        lowContrast
        title="Could not save the licence cancelled date."
        subtitle={cancelError}
        className="view-scaler__notification"
      />
    ) : null}

    {saved && !cancelError ? (
      <InlineNotification
        kind="success"
        lowContrast
        title="Licence cancelled date saved."
        className="view-scaler__notification"
      />
    ) : null}

    {/* A role without the cancellation permission reads the date (part of their record) as a
        value, not as a read-only input. */}
    {!canCancelLicence ? (
      <div className="record-card__fields">
        <ReadOnlyField
          label="Licence Cancelled Date"
          valueId="scaler-licence-cancelled-date"
          value={cancelledDate}
        />
      </div>
    ) : (
      <div className="record-card__toolbar">
        <DateInput
          id="scaler-licence-cancelled-date"
          labelText="Licence Cancelled Date"
          hideLabel={false}
          value={cancelledDate}
          onChange={onDateChange}
        />

        <PermissionGate permission={PERMISSIONS.SCALER_LICENCE_CANCEL}>
          <Button
            kind="primary"
            size="md"
            type="button"
            onClick={onSave}
            renderIcon={SaveIcon}
            disabled={saving}
          >
            Save Record
          </Button>
        </PermissionGate>
      </div>
    )}
  </RecordCard>
);

type RemarksListBodyProps = {
  loading: boolean;
  loadError: string | null;
  isEmpty: boolean;
  children: ReactNode;
};

/** The list card's body: a skeleton while loading, nothing on a load error (the banner says why), the
 *  empty sentence, or the table. */
const RemarksListBody: FC<RemarksListBodyProps> = ({ loading, loadError, isEmpty, children }) => {
  if (loading) {
    return <SkeletonText paragraph lineCount={6} />;
  }
  if (loadError) {
    return null;
  }
  if (isEmpty) {
    return <p className="record-card__empty">No performance remarks found for this scaler.</p>;
  }
  return <div className="record-card__table-scroll">{children}</div>;
};

const PerformanceRemarksTab: FC<Props> = ({
  isActive,
  scalerLicenceNo,
  summary,
}) => {
  const { userToken } = useAuth();
  const { can, canAny } = usePermissions();
  const queryClient = useQueryClient();

  // Gates the licence-cancelled-date editor below (the field stays visible, but read-only).
  const canCancelLicence = can(PERMISSIONS.SCALER_LICENCE_CANCEL);
  /**
   * Whether the Actions column exists at all. Both its buttons are permission-gated individually, but
   * a role holding neither — every read-only column in the matrix — would otherwise be left with a
   * headed column of empty cells. Same treatment as the Contacts tab's row actions.
   */
  const showRowActions = canAny([
    PERMISSIONS.SCALER_PERFORMANCE_REMARK_UPDATE,
    PERMISSIONS.SCALER_PERFORMANCE_REMARK_DELETE,
  ]);

  // 'detail' is one remark's card, edited in place while `editingDetail` (nr-cbr's pattern).
  const [formState, setFormState] = useState<'view' | 'detail'>('view');
  // The list's Add and row Edit: a dialog over the list. `null` remark → add.
  const [dialogRemark, setDialogRemark] = useState<ScalerPerformanceRemarkDetail | null | undefined>(undefined);
  const dialogOpen = dialogRemark !== undefined;
  const [selectedRemark, setSelectedRemark] = useState<ScalerPerformanceRemarkDetail | null>(null);
  const [editingDetail, setEditingDetail] = useState(false);
  const [deleteCandidate, setDeleteCandidate] =
    useState<ScalerPerformanceRemarkDetail | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [cancelledDate, setCancelledDate] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const seededForRef = useRef<string | null>(null);

  const remarksQuery = useQuery({
    queryKey: ['scaler-performance-remarks', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.scalerPerformanceRemarks.getScalerPerformanceRemarks(
        scalerLicenceNo,
        token,
      );
    },
    enabled: isActive && Boolean(scalerLicenceNo),
  });

  useEffect(() => {
    if (seededForRef.current !== scalerLicenceNo) {
      setCancelledDate(summary.licenceCancelledDate ?? '');
      seededForRef.current = scalerLicenceNo;
    }
  }, [summary, scalerLicenceNo]);

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      return API.scalers.updateLicenceCancelledDate(
        scalerLicenceNo,
        cancelledDate.trim() === '' ? null : cancelledDate,
        token,
      );
    },
    onSuccess: async () => {
      setCancelError(null);
      // Refresh the header/Summary data the parent page renders (licence status and the cancelled
      // date reflect this change), so it's visible without a reload.
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['scaler-summary', scalerLicenceNo],
        }),
        queryClient.invalidateQueries({
          queryKey: ['scaler-tombstone', scalerLicenceNo],
        }),
      ]);
    },
    onError: (error: unknown) => {
      setCancelError(
        extractApiError(error, 'Could not update the licence cancelled date.'),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (deleteCandidate?.scalerPerformanceRemarkId == null) {
        throw new Error('No performance remark selected for delete.');
      }
      const token = await userToken();
      await API.scalerPerformanceRemarks.deleteScalerPerformanceRemark(
        scalerLicenceNo,
        deleteCandidate.scalerPerformanceRemarkId,
        token,
      );
    },
    onSuccess: async () => {
      setDeleteError(null);
      setDeleteCandidate(null);
      await queryClient.invalidateQueries({
        queryKey: ['scaler-performance-remarks', scalerLicenceNo],
      });
    },
    onError: (error: unknown) => {
      setDeleteError(extractApiError(error, 'Could not delete the performance remark.'));
      setDeleteCandidate(null);
    },
  });

  const remarks: ScalerPerformanceRemarkDetail[] = remarksQuery.data ?? [];
  const loading = remarksQuery.isLoading && !remarksQuery.data;
  const loadError = remarksQuery.error?.message ?? null;

  const rows: RemarkRow[] = useMemo(
    () =>
      remarks.map((remark) => ({
        ...remark,
        issueType: issueTypeLabel(remark) || null,
        actions: null,
      })),
    [remarks],
  );

  const { sortedRows, sortKey, sortDirection, onSortChange } = useClientTableSort(
    rows,
    NUMERIC_SORT_KEYS,
  );

  const actionsHeader: TableHeaderType<RemarkRow> = {
    key: 'actions',
    header: 'Actions',
    selected: true,
    sortable: false,
    renderAs: (_value, row) =>
      row ? (
        <div className="record-card__row-actions">
          <PermissionGate permission={PERMISSIONS.SCALER_PERFORMANCE_REMARK_UPDATE}>
            <Button
              kind="ghost"
              size="sm"
              type="button"
              renderIcon={EditIcon}
              onClick={() => setDialogRemark(row)}
            >
              Edit
            </Button>
          </PermissionGate>
          <PermissionGate permission={PERMISSIONS.SCALER_PERFORMANCE_REMARK_DELETE}>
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
      ) : null,
  };

  const headers: TableHeaderType<RemarkRow>[] = [
    {
      key: 'scalerPerformanceRemarkId',
      header: 'Issue #',
      selected: true,
      sortable: true,
      renderAs: (_value, row) =>
        issueNumberCell(row, (remark) => {
          setSelectedRemark(remark);
          setEditingDetail(false);
          setFormState('detail');
        }),
    },
    {
      key: 'loggedTimestamp',
      header: 'Date Of Incident',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => asText(row?.loggedTimestamp),
    },
    {
      key: 'issueType',
      header: 'Issue Type',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => asText(row?.issueType),
    },
    {
      key: 'suspendStartDate',
      header: 'Suspension Start Date',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => asText(row?.suspendStartDate),
    },
    {
      key: 'suspendEndDate',
      header: 'Suspension End Date',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => asText(row?.suspendEndDate),
    },
    {
      key: 'checkScaleId',
      header: 'Associated Check Scale #',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => checkScaleCell(row),
    },
    {
      key: 'performanceRemarkDesc',
      header: 'Description',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => asText(row?.performanceRemarkDesc),
    },
    // Dropped entirely, not left empty, for a role holding neither row verb — see showRowActions.
    ...(showRowActions ? [actionsHeader] : []),
  ];

  const content = toPageableContent(
    sortedRows,
    (row, index) => row.scalerPerformanceRemarkId ?? `remark-${index}`,
  );

  if (formState === 'detail' && selectedRemark) {
    // The list is refetched before a save returns, so the card shows the saved remark.
    const freshRemark =
      remarks.find((remark) => remark.scalerPerformanceRemarkId === selectedRemark.scalerPerformanceRemarkId) ??
      selectedRemark;
    return (
      <PerformanceRemarkDetailView
        scalerLicenceNo={scalerLicenceNo}
        remark={freshRemark}
        editing={editingDetail}
        onEditingChange={setEditingDetail}
        onBack={() => {
          setSelectedRemark(null);
          setEditingDetail(false);
          setFormState('view');
        }}
      />
    );
  }

  return (
    <div className="scs__tab-view__panel record-card-stack">
      {loadError ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Performance remarks unavailable."
          subtitle={loadError}
          className="view-scaler__notification"
        />
      ) : null}

      {deleteError ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Could not delete the performance remark."
          subtitle={deleteError}
          className="view-scaler__notification"
        />
      ) : null}

      <RecordCard
        title="Performance Remarks"
        icon={Chat}
        testId="scaler-section-performance-remarks"
        action={
          <PermissionGate permission={PERMISSIONS.SCALER_PERFORMANCE_REMARK_CREATE}>
            <Button kind="tertiary" size="sm" type="button" onClick={() => setDialogRemark(null)}>
              Add Performance Remark
            </Button>
          </PermissionGate>
        }
      >
        <RemarksListBody loading={loading} loadError={loadError} isEmpty={remarks.length === 0}>
          <TableResource
            headers={headers}
            content={content}
            loading={false}
            error={false}
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSortChange={onSortChange}
          />
        </RemarksListBody>
      </RecordCard>

      <LicenceCancellationCard
        canCancelLicence={canCancelLicence}
        cancelledDate={cancelledDate}
        cancelError={cancelError}
        saved={cancelMutation.isSuccess}
        saving={cancelMutation.isPending}
        onDateChange={(value) => {
          setCancelledDate(value);
          setCancelError(null);
          if (cancelMutation.isSuccess || cancelMutation.isError) {
            cancelMutation.reset();
          }
        }}
        onSave={() => cancelMutation.mutate()}
      />

      {dialogOpen ? (
        <Dialog
          open
          onRequestClose={() => setDialogRemark(undefined)}
          heading={dialogRemark ? 'Edit Performance Remark' : 'Add Performance Remark'}
          variant="form"
          data-testid="performance-remark-dialog"
        >
          <PerformanceRemarksAction
            inDialog
            scalerLicenceNo={scalerLicenceNo}
            remark={dialogRemark}
            onCancel={() => setDialogRemark(undefined)}
            onSaved={() => setDialogRemark(undefined)}
          />
        </Dialog>
      ) : null}

      {deleteCandidate ? (
        <Dialog
          open
          onRequestClose={() => setDeleteCandidate(null)}
          heading="Delete Performance Remark"
          variant="confirm"
          data-testid="performance-remark-delete-dialog"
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

export default PerformanceRemarksTab;
