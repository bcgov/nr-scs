import { TaskView } from '@carbon/icons-react';
import {
  InlineNotification,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@carbon/react';
import type { FC } from 'react';

import PermissionLink from '@/components/core/PermissionLink';
import { PERMISSIONS } from '@/context/auth/permissions';

import PermissionGate from '@/components/PermissionGate';
import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import SortableTableHeader from '@/components/core/SortableTableHeader';
import { useLazyTabQuery } from '@/hooks/useLazyTabQuery';
import { useSortableTable } from '@/hooks/useSortableTable';
import API from '@/services/APIs';
import type { ScaleSiteInspectionSummary } from '@/services/scaleSiteInspections.service';

import { asText } from '../../utils';
import { useTrailNavigate } from '@/context/breadcrumbTrail';

interface Props {
  isActive: boolean;
  scaleSiteIdNmbr: string;
}

const buildInspectionDetailPath = (inspectionId: number, scaleSiteIdNmbr: string): string => {
  return `/scale-sites/${encodeURIComponent(scaleSiteIdNmbr)}/inspections/view/${encodeURIComponent(String(inspectionId))}`;
};

const buildInspectionCreatePath = (scaleSiteIdNmbr: string): string => {
  return `/scale-sites/${encodeURIComponent(scaleSiteIdNmbr)}/inspections/create`;
};

const InspectionsTab: FC<Props> = ({ isActive, scaleSiteIdNmbr }) => {
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const navigate = useTrailNavigate();
  const normalizedScaleSiteIdNmbr = scaleSiteIdNmbr.trim();
  // In the card's header, as nr-cbr's "Add …" buttons.
  const addInspectionAction = (
    <PermissionGate permission={PERMISSIONS.SCALE_SITE_INSPECTION_CREATE}>
      <Button
        kind="tertiary"
        type="button"
        size="sm"
        onClick={() => navigate(buildInspectionCreatePath(normalizedScaleSiteIdNmbr))}
      >
        Add Inspection
      </Button>
    </PermissionGate>
  );

  const {
    rows: inspections,
    isPending,
    isError,
    error,
  } = useLazyTabQuery<ScaleSiteInspectionSummary>(
    ['scale-site-inspections', normalizedScaleSiteIdNmbr],
    (token) => API.scaleSiteInspections.getScaleSiteInspectionSummaries(normalizedScaleSiteIdNmbr, token),
    isActive && normalizedScaleSiteIdNmbr.length > 0,
  );

  const { sortedRows, sortKey, sortDirection, onSortChange } = useSortableTable(inspections);

  if (normalizedScaleSiteIdNmbr.length === 0) {
    // The Add button is omitted too: the inspection create route needs the site number.
    return (
      <div className="scs__tab-view__panel">
        <RecordCard title="Inspections" icon={TaskView}>
          <p className="record-card__empty">No scale site number is available for this record.</p>
        </RecordCard>
      </div>
    );
  }

  return (
    <div className="scs__tab-view__panel">
      <RecordCard
        title="Inspections"
        icon={TaskView}
        testId="scale-site-section-inspections"
        action={addInspectionAction}
      >
        {isPending ? <SkeletonText paragraph lineCount={6} /> : null}

        {!isPending && isError ? (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load inspections"
            subtitle={error?.message ?? 'The inspections for this scale site could not be retrieved.'}
          />
        ) : null}

        {!isPending && !isError && inspections.length === 0 ? (
          <p className="record-card__empty">This scale site does not have any recorded inspections.</p>
        ) : null}

        {!isPending && !isError && inspections.length > 0 ? (
          <div className="record-card__table-scroll">
            <Table size="md" useZebraStyles aria-label="Scale site inspections">
              <TableHead>
                <TableRow>
                  <SortableTableHeader label="Inspection #" sortKeyName="inspectionId" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                  <SortableTableHeader label="Inspection Type" sortKeyName="inspectionTypeDescription" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                  <SortableTableHeader label="Site Type" sortKeyName="siteTypeDisplay" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                  <SortableTableHeader label="Inspection Date" sortKeyName="inspectionDate" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                  <SortableTableHeader label="Inspector #" sortKeyName="inspector" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                  <SortableTableHeader label="Follow up Inspection?" sortKeyName="followUpInspectionIndicator" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedRows.map((inspection, index) => {
                  const inspectionKey = inspection.inspectionId ?? `inspection-${index}`;

                  return (
                    <TableRow key={inspectionKey}>
                      <TableCell>
                        {inspection.inspectionId != null ? (
                          <PermissionLink
                            permission={PERMISSIONS.SCALE_SITE_INSPECTION_READ}
                            className="view-scale-site__table-link"
                            to={buildInspectionDetailPath(inspection.inspectionId, normalizedScaleSiteIdNmbr)}
                          >
                            {inspection.inspectionId}
                          </PermissionLink>
                        ) : (
                          asText(inspection.inspectionId)
                        )}
                      </TableCell>
                      <TableCell>{asText(inspection.inspectionTypeDescription)}</TableCell>
                      <TableCell>{asText(inspection.siteTypeDisplay)}</TableCell>
                      <TableCell className="record-card__nowrap">{asText(inspection.inspectionDate)}</TableCell>
                      <TableCell>{asText(inspection.inspector)}</TableCell>
                      <TableCell>{asText(inspection.followUpInspectionIndicator)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </RecordCard>
    </div>
  );
};

export default InspectionsTab;

