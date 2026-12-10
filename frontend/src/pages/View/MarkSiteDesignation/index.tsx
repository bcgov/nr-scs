import { Document, Edit, Location, Rule, RuleCancelled, Tag, TrashCan, Tree } from '@carbon/icons-react';
import { Button as CarbonButton, Column, Grid, InlineNotification, SkeletonText } from '@carbon/react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import TableResource from '@/components/Form/TableResource';
import type { PageableResponse, TableHeaderType } from '@/components/Form/TableResource/types';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import ScaleSiteLink from '@/components/core/ScaleSiteLink';
import PageTitle from '@/components/core/PageTitle';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import StatusTag from '@/components/core/StatusTag';
import AuditFields from '@/components/core/AuditFields';
import PageEditActions from '@/components/core/PageEditActions';
import { usePageEdit } from '@/components/core/PageEditActions/usePageEdit';
import { useReportDownload } from '@/components/core/ReportPage/useReportDownload';
import { useSortableTable, type UseSortableTableResult } from '@/hooks/useSortableTable';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type {
  MarkSiteDesignationCondition,
  MarkSiteDesignationDetail,
  MarkSiteDesignationScaleSite,
  MarkSiteDesignationSpeciesContent,
} from '@/services/markSiteDesignation.service';
import type { StaticLov } from '@/services/lov.service';
import { detached } from '@/utils/detached';
import { extractApiError } from '@/utils/extractApiError';

import MarkSiteDesignationEditForm from './components/MarkSiteDesignationEditForm';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { closePendingTab, openPendingTab, showPdfInTab } from '@/utils/openPdfInTab';

type ScaleSiteRow = MarkSiteDesignationScaleSite & { id: string };
type SpeciesContentRow = MarkSiteDesignationSpeciesContent & { id: string };
type ConditionRow = MarkSiteDesignationCondition & { id: string };
type ExceptionRow = { id: string; code: string };

const tableContent = <T,>(rows: Array<T & { id: string }>): PageableResponse<T & { id: string }> => ({
  content: rows,
  page: {
    size: Math.max(1, rows.length),
    number: 0,
    totalElements: rows.length,
    totalPages: 1,
  },
});

/**
 * One read-only value of the designation. The value carries the field's id (`msd-number`, …), which the
 * tests and the E2E page object read it by; a wide field (free text) takes the card's full width.
 */
const field = (id: string, label: string, value: string, wide = false) => {
  const content = (
    <ReadOnlyField
      label={label}
      value={
        <span id={id} className={wide ? 'record-card__comment' : undefined}>
          {value || '—'}
        </span>
      }
    />
  );
  return wide ? (
    <div key={id} className="record-card__field--wide">
      {content}
    </div>
  ) : (
    <div key={id}>{content}</div>
  );
};

const scaleSiteHeaders: TableHeaderType<ScaleSiteRow>[] = [
  {
    key: 'scaleSiteIdNmbr',
    header: 'Site #',
    selected: true,
    // Legacy parity: viewMarkSite.jsp links each site number to scaleSiteView.do.
    renderAs: (value) => <ScaleSiteLink scaleSiteIdNmbr={value as string} />,
  },
  { key: 'siteName', header: 'Site Name', selected: true },
];

const conditionHeaders: TableHeaderType<ConditionRow>[] = [
  { key: 'scaleAuthConditionId', header: 'Condition #', selected: true, sortable: true },
  { key: 'scaleAuthConditionTitle', header: 'Title', selected: true, sortable: true },
  {
    key: 'ministryStandardInd',
    header: 'Mandatory?',
    selected: true,
    sortable: true,
    renderAs: (value) => {
      const normalized = String(value ?? '').trim().toUpperCase();
      if (normalized === 'Y') {
        return 'Yes';
      }
      if (normalized === 'N') {
        return 'No';
      }
      return '';
    },
  },
  { key: 'scaleAuthConditionDesc', header: 'Description', selected: true, sortable: true },
];

const exceptionHeaders = (exemptionLabelByCode: Map<string, string>): TableHeaderType<ExceptionRow>[] => [
  {
    key: 'code',
    header: 'Exemption',
    selected: true,
    renderAs: (value: unknown) => {
      const code = value == null ? '' : String(value);
      return exemptionLabelByCode.get(code) ?? code;
    },
  },
];

const speciesContentHeaders = (speciesLabelByCode: Map<string, string>): TableHeaderType<SpeciesContentRow>[] => [
  {
    key: 'scaleSpeciesCode',
    header: 'Species',
    selected: true,
    renderAs: (value: unknown) => {
      const code = value == null ? '' : String(value);
      return speciesLabelByCode.get(code) ?? code;
    },
  },
  {
    key: 'contentPercent',
    header: 'Content',
    selected: true,
    renderAs: (value) => {
      if (value === null || value === undefined || value === '') {
        return '';
      }
      return `${value}%`;
    },
  },
];

const textValue = (value?: string | number | null) => {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value);
};

// A table of a designation's rows, or a sentence when it has none.
const sectionTable = <T,>(
  rows: Array<T & { id: string }>,
  empty: string,
  label: string,
  table: (content: PageableResponse<T & { id: string }>) => React.ReactNode,
) =>
  rows.length > 0 ? (
    <div className="record-card__table-scroll" aria-label={label}>
      {table(tableContent(rows))}
    </div>
  ) : (
    <p className="record-card__empty">{empty}</p>
  );

type MsdTitleActionsProps = {
  letterExists: boolean;
  editing: boolean;
  pageEdit: ReturnType<typeof usePageEdit>;
  isDeleting: boolean;
  isGeneratingReport: boolean;
  onCancelEdit: () => void;
  onEdit: () => void;
  onLetterClick: () => void;
  onDelete: () => void;
};

/** The title bar's record actions, or Cancel / Save changes while the page is being edited. */
const MsdTitleActions: React.FC<MsdTitleActionsProps> = ({
  letterExists,
  editing,
  pageEdit,
  isDeleting,
  isGeneratingReport,
  onCancelEdit,
  onEdit,
  onLetterClick,
  onDelete,
}) => {
  if (editing) {
    return (
      <div className="page-title-actions">
        <PageEditActions
          onCancel={onCancelEdit}
          onSave={pageEdit.save}
          saving={pageEdit.saving}
          canSave={pageEdit.canSave}
        />
      </div>
    );
  }
  return (
    <div className="page-title-actions">
      {/* nr-cbr's title actions: Edit (it edits the whole page), the tertiary record actions,
          then Delete last as danger--tertiary. */}
      <PermissionGate permission={PERMISSIONS.MSD_UPDATE}>
        <CarbonButton kind="tertiary" size="md" type="button" renderIcon={Edit} onClick={onEdit}>
          Edit Mark Site Designation
        </CarbonButton>
      </PermissionGate>
      {/* Gated on whichever verb the click would use — see View/ScalerAuthorization. */}
      <PermissionGate permission={letterExists ? PERMISSIONS.MSD_LETTER_VIEW : PERMISSIONS.MSD_LETTER_CREATE}>
        <CarbonButton
          kind="tertiary"
          size="md"
          type="button"
          renderIcon={Document}
          onClick={onLetterClick}
          disabled={isGeneratingReport}
        >
          {letterExists ? 'View Letter' : 'Create Letter'}
        </CarbonButton>
      </PermissionGate>
      <PermissionGate permission={PERMISSIONS.WORKBENCH_UPDATE}>
        <CarbonButton
          kind="danger--tertiary"
          size="md"
          type="button"
          renderIcon={TrashCan}
          disabled={isDeleting || isGeneratingReport}
          onClick={onDelete}
        >
          {isDeleting ? 'Deleting...' : 'Delete'}
        </CarbonButton>
      </PermissionGate>
    </div>
  );
};

/** The pane's error and letter-download banners. */
const MsdPaneNotifications: React.FC<{ error: string | null; statusMessage: string | null }> = ({
  error,
  statusMessage,
}) => (
  <>
    {error ? <InlineNotification kind="error" title="Error" subtitle={error} /> : null}

    {statusMessage ? (
      <InlineNotification kind="info" title="Downloading letter" subtitle={statusMessage} />
    ) : null}
  </>
);

type MsdRecordCardsProps = {
  record: MarkSiteDesignationDetail;
  markHolderClientLoc: string;
  scaleSiteRows: ScaleSiteRow[];
  speciesContentRows: SpeciesContentRow[];
  exceptionRows: ExceptionRow[];
  conditionRows: ConditionRow[];
  speciesLabelByCode: Map<string, string>;
  exemptionLabelByCode: Map<string, string>;
  conditionSort: Pick<UseSortableTableResult<ConditionRow>, 'sortKey' | 'sortDirection' | 'onSortChange'>;
};

/** The designation's read-only cards. */
const MsdRecordCards: React.FC<MsdRecordCardsProps> = ({
  record,
  markHolderClientLoc,
  scaleSiteRows,
  speciesContentRows,
  exceptionRows,
  conditionRows,
  speciesLabelByCode,
  exemptionLabelByCode,
  conditionSort,
}) => (
  <>
    <RecordCard
      title="MSD Authorization"
      icon={Tag}
      testId="msd-authorization"
    >
      <div className="record-card__fields">
        {field('msd-number', 'MSD #', textValue(record.haulingMarkAuthorizationId))}
        {field('timber-mark', 'Timber Mark', textValue(record.timberMark))}
        {field('mark-holder-client-loc', 'Mark Holder (Client / Loc)', markHolderClientLoc)}
        {field('mark-holder-name', 'Mark Holder Name', textValue(record.markHolderName))}
        <ReadOnlyField
          label="Mark Status"
          value={
            <span id="mark-status">
              {record.markStatus ? <StatusTag status={record.markStatus} /> : '—'}
            </span>
          }
        />
        {field('population', 'Population', textValue(record.population))}
        {field('effective-date', 'Effective Date', textValue(record.effectiveDate))}
        {field('expiry-date', 'Expiry Date', textValue(record.expiryDate))}
        {field('estimated-volume', 'Est. Volume', textValue(record.estimatedVolume))}
        {field('estimated-truck-loads', 'Est. Truck Loads', textValue(record.estimatedTruckLoads))}
        <AuditFields audit={record} />
        {field('geographic-location', 'Geographic Location', textValue(record.geographicLocation), true)}
        {field('timber-description', 'Timber Description', textValue(record.timberDescription), true)}
        {field('transportation-date-desc', 'Transportation Date Desc', textValue(record.transportationDateDesc), true)}
        {field('other-requirements', 'Other Requirements', textValue(record.otherRequirements), true)}
      </div>
    </RecordCard>

    <RecordCard title="Scale Sites" icon={Location} testId="msd-scale-sites">
      {sectionTable(scaleSiteRows, 'No scale sites recorded.', 'Scale sites', (content) => (
        <TableResource headers={scaleSiteHeaders} content={content} loading={false} error={false} />
      ))}
    </RecordCard>

    <RecordCard title="Species Content" icon={Tree} testId="msd-species-content">
      {sectionTable(speciesContentRows, 'No species content recorded.', 'Species content', (content) => (
        <TableResource
          headers={speciesContentHeaders(speciesLabelByCode)}
          content={content}
          loading={false}
          error={false}
        />
      ))}
    </RecordCard>

    <RecordCard title="Exemptions" icon={RuleCancelled} testId="msd-exemptions">
      {sectionTable(exceptionRows, 'No exemptions recorded.', 'Exemptions', (content) => (
        <TableResource
          headers={exceptionHeaders(exemptionLabelByCode)}
          content={content}
          loading={false}
          error={false}
        />
      ))}
    </RecordCard>

    <RecordCard title="Conditions" icon={Rule} testId="msd-conditions">
      {sectionTable(conditionRows, 'No conditions recorded.', 'Conditions', (content) => (
        <TableResource
          headers={conditionHeaders}
          content={content}
          loading={false}
          error={false}
          sortKey={conditionSort.sortKey}
          sortDirection={conditionSort.sortDirection}
          onSortChange={conditionSort.onSortChange}
        />
      ))}
    </RecordCard>
  </>
);

type Props = {
  /** The record's id when it comes from the route (`/mark-site-designations/edit/:authorizationId`). */
  authorizationId?: string;
  /** Open with the record's editor already open: the old edit route. */
  initialEditing?: boolean;
};

const MarkSiteDesignationViewPage: React.FC<Props> = ({ authorizationId, initialEditing = false }) => {
  const navigate = useNavigate();
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const trailNavigate = useTrailNavigate();
  const { userToken } = useAuth();
  const [searchParams] = useSearchParams();
  const haulingMarkAuthorizationId = authorizationId ?? searchParams.get('haulingMarkAuthorizationId') ?? '';
  const resolvedAuthorizationId = Number(haulingMarkAuthorizationId);
  const viewPath = `/mark-site-designations/view?haulingMarkAuthorizationId=${encodeURIComponent(haulingMarkAuthorizationId)}`;

  const [record, setRecord] = useState<MarkSiteDesignationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const isGeneratingReport = statusMessage !== null;
  const downloadLetter = useReportDownload('PDF', `mark-site-designation-letter-${resolvedAuthorizationId}`);
  const [speciesOptions, setSpeciesOptions] = useState<StaticLov[]>([]);
  const [exemptionOptions, setExemptionOptions] = useState<StaticLov[]>([]);
  // nr-cbr's edit in place: "Edit Mark Site Designation" turns the record's cards into the form. It edits
  // the whole page, so Edit — and, while editing, Cancel / Save changes in place of the record actions —
  // sit in the title bar.
  const [editing, setEditing] = useState(initialEditing);
  const pageEdit = usePageEdit();
  // Bumped after a save made in place, so the record is read again and shows what was saved.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      setRecord(null);

      try {
        if (!Number.isFinite(resolvedAuthorizationId) || resolvedAuthorizationId <= 0) {
          setError('A valid mark site designation id was not provided.');
          return;
        }

        const token = await userToken();
        const [detail, speciesLov, exemptionsLov] = await Promise.all([
          API.markSiteDesignation.getMarkSiteDesignation(resolvedAuthorizationId, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_SPECIES_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'EXEMPT_MARK_METHOD_CODE' }, token),
        ]);
        if (!mounted) {
          return;
        }
        setRecord(detail ?? null);
        setSpeciesOptions(speciesLov ?? []);
        setExemptionOptions(exemptionsLov ?? []);
      } catch (e) {
        if (!mounted) {
          return;
        }
        setError(extractApiError(e, 'Could not load mark site designation.'));
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    detached(load());
    return () => {
      mounted = false;
    };
  }, [resolvedAuthorizationId, userToken, reloadKey]);

  const scaleSiteRows = useMemo<ScaleSiteRow[]>(
    () => (record?.scaleSites ?? []).map((site, index) => ({
      ...site,
      id: `${site.scaleSiteIdNmbr ?? 'site'}-${index}`,
    })),
    [record?.scaleSites],
  );

  const conditionRows = useMemo<ConditionRow[]>(
    () => (record?.conditions ?? []).map((condition, index) => ({
      ...condition,
      id: `${condition.scaleAuthConditionId ?? 'condition'}-${index}`,
    })),
    [record?.conditions],
  );

  // Client-side, tri-state column sort for the read-only Conditions table (no default sort).
  const {
    sortedRows: sortedConditionRows,
    sortKey: conditionSortKey,
    sortDirection: conditionSortDirection,
    onSortChange: onConditionSortChange,
  } = useSortableTable(conditionRows);

  const speciesContentRows = useMemo<SpeciesContentRow[]>(
    () => (record?.speciesContent ?? []).map((species, index) => ({
      ...species,
      id: `${species.scaleSpeciesCode ?? 'species'}-${index}`,
    })),
    [record?.speciesContent],
  );

  const speciesLabelByCode = useMemo(
    () => new Map(speciesOptions.map((o) => [String(o.code ?? ''), String(o.description ?? o.code ?? '')])),
    [speciesOptions],
  );

  const exceptionRows = useMemo<ExceptionRow[]>(
    () => (record?.exceptions ?? []).map((code, index) => ({
      id: `${code ?? 'exception'}-${index}`,
      code: String(code ?? ''),
    })),
    [record?.exceptions],
  );

  const exemptionLabelByCode = useMemo(
    () => new Map(exemptionOptions.map((o) => [String(o.code ?? ''), String(o.description ?? o.code ?? '')])),
    [exemptionOptions],
  );

  const markHolderClientLoc = useMemo(() => {
    const client = String(record?.markHolderClient ?? '').trim();
    const loc = String(record?.markHolderLoc ?? '').trim();
    if (!client && !loc) {
      return '';
    }
    return `${client}/${loc}`;
  }, [record?.markHolderClient, record?.markHolderLoc]);

  // Delete asks first, in a dialog (it was a browser confirm).
  const handleDelete = async () => {
    if (!record?.haulingMarkAuthorizationId || isDeleting) {
      return;
    }

    try {
      setIsDeleting(true);
      const token = await userToken();
      await API.markSiteDesignation.removeMarkSiteDesignationFromWorkbench(record.haulingMarkAuthorizationId, token);
      detached(navigate('/dashboard'));
    } catch (deleteError) {
      setConfirmDeleteOpen(false);
      setError(extractApiError(deleteError, 'Could not delete mark site designation.'));
    } finally {
      setIsDeleting(false);
    }
  };

  // Opened from the old edit route, the editor leaves for the record's own address, as that screen did;
  // opened here, it closes in place.
  const handleCancelEdit = () => {
    if (initialEditing) {
      detached(navigate(viewPath, { replace: true }));
      return;
    }
    setEditing(false);
  };

  const handleSaved = () => {
    if (initialEditing) {
      detached(navigate(viewPath));
      return;
    }
    setEditing(false);
    setReloadKey((key) => key + 1);
  };

  const handleLetterClick = useCallback(async () => {
    if (!record?.haulingMarkAuthorizationId) {
      return;
    }
    if (!record.letterExists) {
      trailNavigate(`/mark-site-designations/${record.haulingMarkAuthorizationId}/letter`);
      return;
    }

    setError(null);
    setStatusMessage('Please wait while the letter opens.');
    // Opened now, inside the click, so a popup blocker allows it (see utils/openPdfInTab).
    const tab = openPendingTab();

    try {
      const token = await userToken();
      const { blob, filename } = await API.markSiteDesignation.getMarkSiteDesignationLetter(record.haulingMarkAuthorizationId, token);
      showPdfInTab(tab, blob, () => downloadLetter(blob, filename));
    } catch (e) {
      closePendingTab(tab);
      setError(extractApiError(e, 'Could not open the letter.'));
    } finally {
      setStatusMessage(null);
    }
  }, [downloadLetter, navigate, record?.letterExists, record?.haulingMarkAuthorizationId, userToken]);

  // The record: its edit form while editing, else its cards.
  let recordView: React.ReactNode = null;
  if (record) {
    recordView = editing ? (
      <MarkSiteDesignationEditForm
        record={record}
        speciesOptions={speciesOptions}
        exemptionOptions={exemptionOptions}
        pageEdit={pageEdit.binding}
        onSaved={handleSaved}
      />
    ) : (
      <MsdRecordCards
        record={record}
        markHolderClientLoc={markHolderClientLoc}
        scaleSiteRows={scaleSiteRows}
        speciesContentRows={speciesContentRows}
        exceptionRows={exceptionRows}
        conditionRows={sortedConditionRows}
        speciesLabelByCode={speciesLabelByCode}
        exemptionLabelByCode={exemptionLabelByCode}
        conditionSort={{
          sortKey: conditionSortKey,
          sortDirection: conditionSortDirection,
          onSortChange: onConditionSortChange,
        }}
      />
    );
  }

  const title = haulingMarkAuthorizationId
    ? `Mark Site Designation ${haulingMarkAuthorizationId}`
    : 'Mark Site Designation';

  return (
    // Laid out as nr-cbr's record pages: the title and the record's actions, then its sections as
    // white cards on a grey pane.
    <Grid fullWidth className="default-grid view-mark-site-designation">
      <PageTitle
        title={title}
        breadCrumbs={[
          { name: 'Queries' },
          { name: 'Mark Site Designations', path: '/mark-site-designations' },
        ]}
      >
        {record && !loading ? (
          <MsdTitleActions
            letterExists={Boolean(record.letterExists)}
            editing={editing}
            pageEdit={pageEdit}
            isDeleting={isDeleting}
            isGeneratingReport={isGeneratingReport}
            onCancelEdit={handleCancelEdit}
            onEdit={() => setEditing(true)}
            onLetterClick={handleLetterClick}
            onDelete={() => setConfirmDeleteOpen(true)}
          />
        ) : null}
      </PageTitle>

      {loading ? (
        <Column sm={4} md={8} lg={16}>
          <SkeletonText paragraph lineCount={10} />
        </Column>
      ) : null}

      {!loading && (error || statusMessage || record) ? (
        <Column sm={4} md={8} lg={16}>
          <div className="record-page__pane">
            <MsdPaneNotifications error={error} statusMessage={statusMessage} />
            {recordView}
          </div>
        </Column>
      ) : null}

      {confirmDeleteOpen ? (
        <Dialog
          open
          onRequestClose={() => setConfirmDeleteOpen(false)}
          heading="Delete Mark Site Designation"
          variant="confirm"
          data-testid="mark-site-designation-delete-dialog"
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton
              kind="tertiary"
              size="md"
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </CarbonButton>
            <CarbonButton kind="danger" size="md" type="button" onClick={handleDelete} disabled={isDeleting}>
              Delete
            </CarbonButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </Grid>
  );
};

export default MarkSiteDesignationViewPage;
