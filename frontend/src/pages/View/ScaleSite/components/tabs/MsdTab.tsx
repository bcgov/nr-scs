import { Stamp } from '@carbon/icons-react';
import {
  InlineNotification,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { type FC } from 'react';

import PermissionLink from '@/components/core/PermissionLink';
import { PERMISSIONS } from '@/context/auth/permissions';

import PermissionGate from '@/components/PermissionGate';
import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import { useLazyTabQuery } from '@/hooks/useLazyTabQuery';
import API from '@/services/APIs';
import type { MarkSiteDesignationSummary } from '@/services/scaleSiteMarkSiteDesignations.service';
import { useTrailNavigate } from '@/context/breadcrumbTrail';

interface Props {
  isActive: boolean;
  scaleSiteIdNmbr: string;
}

const MsdTab: FC<Props> = ({ isActive, scaleSiteIdNmbr }) => {
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const navigate = useTrailNavigate();

  const normalizedScaleSiteIdNmbr = scaleSiteIdNmbr.trim();

  const msdQuery = useLazyTabQuery<MarkSiteDesignationSummary>(
    ['scale-site-mark-site-designations', normalizedScaleSiteIdNmbr],
    (token) => API.scaleSiteMarkSiteDesignations.getScaleSiteMarkSiteDesignations(normalizedScaleSiteIdNmbr, token),
    isActive && normalizedScaleSiteIdNmbr.length > 0,
  );

  const designations: MarkSiteDesignationSummary[] = msdQuery.rows;

  // In the card's header, as nr-cbr's "Add …" buttons.
  const addAction = (
    <PermissionGate permission={PERMISSIONS.MSD_CREATE}>
      <Button
        kind="tertiary"
        type="button"
        size="sm"
        onClick={() => navigate('/mark-site-designations/create')}
      >
        Add Mark Site Designation
      </Button>
    </PermissionGate>
  );

  if (normalizedScaleSiteIdNmbr.length === 0) {
    return (
      <div className="scs__tab-view__panel">
        <RecordCard title="MSD - Timber Marks" icon={Stamp}>
          <p className="record-card__empty">No scale site number is available for this record.</p>
        </RecordCard>
      </div>
    );
  }

  return (
    <div className="scs__tab-view__panel">
      <RecordCard
        title="MSD - Timber Marks"
        icon={Stamp}
        testId="scale-site-section-msd"
        action={addAction}
      >
        {msdQuery.isPending ? <SkeletonText paragraph lineCount={6} /> : null}

        {!msdQuery.isPending && msdQuery.isError ? (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load mark site designations"
            subtitle={
              msdQuery.error?.message ??
              'The mark site designations for this scale site could not be retrieved.'
            }
          />
        ) : null}

        {!msdQuery.isPending && !msdQuery.isError && designations.length === 0 ? (
          <p className="record-card__empty">This scale site does not have any mark site designations.</p>
        ) : null}

        {!msdQuery.isPending && !msdQuery.isError && designations.length > 0 ? (
          <div className="record-card__table-scroll">
            <Table size="md" useZebraStyles aria-label="Mark site designations">
              <TableHead>
                <TableRow>
                  <TableHeader>Timber Mark</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {designations.map((designation, index) => (
                  <TableRow key={`${designation.timberMark ?? 'mark'}-${index}`}>
                    <TableCell>
                      {designation.timberMark ? (
                        <PermissionLink permission={PERMISSIONS.MSD_QUERY} to={`/mark-site-designations?timberMark=${encodeURIComponent(designation.timberMark)}`}>
                          {designation.timberMark}
                        </PermissionLink>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </RecordCard>
    </div>
  );
};

export default MsdTab;
