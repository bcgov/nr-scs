import { Application } from '@carbon/icons-react';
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

import RecordCard from '@/components/core/RecordCard';
import { useLazyTabQuery } from '@/hooks/useLazyTabQuery';
import API from '@/services/APIs';
import { asText } from '@/utils/display';
import type { ScaleSiteSoftwareSummary } from '@/services/scaleSiteSoftware.service';

interface Props {
  isActive: boolean;
  scaleSiteIdNmbr: string;
}

const SoftwareTab: FC<Props> = ({ isActive, scaleSiteIdNmbr }) => {
  const normalizedScaleSiteIdNmbr = scaleSiteIdNmbr.trim();

  const softwareQuery = useLazyTabQuery<ScaleSiteSoftwareSummary>(
    ['scale-site-software', normalizedScaleSiteIdNmbr],
    (token) => API.scaleSiteSoftware.getScaleSiteSoftware(normalizedScaleSiteIdNmbr, token),
    isActive && normalizedScaleSiteIdNmbr.length > 0,
  );

  const software: ScaleSiteSoftwareSummary[] = softwareQuery.rows;

  if (normalizedScaleSiteIdNmbr.length === 0) {
    return (
      <div className="scs__tab-view__panel">
        <RecordCard title="Software" icon={Application}>
          <p className="record-card__empty">No scale site number is available for this record.</p>
        </RecordCard>
      </div>
    );
  }

  return (
    <div className="scs__tab-view__panel">
      <RecordCard title="Software" icon={Application} testId="scale-site-section-software">
        {softwareQuery.isPending ? <SkeletonText paragraph lineCount={6} /> : null}

        {!softwareQuery.isPending && softwareQuery.isError ? (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load software"
            subtitle={
              softwareQuery.error?.message ??
              'The software for this scale site could not be retrieved.'
            }
          />
        ) : null}

        {!softwareQuery.isPending && !softwareQuery.isError && software.length === 0 ? (
          <p className="record-card__empty">This scale site does not have any software history.</p>
        ) : null}

        {!softwareQuery.isPending && !softwareQuery.isError && software.length > 0 ? (
          <div className="record-card__table-scroll">
            <Table size="md" useZebraStyles aria-label="Scale site software">
              <TableHead>
                <TableRow>
                  <TableHeader>Scaling Program</TableHeader>
                  <TableHeader>Version</TableHeader>
                  <TableHeader>Revision</TableHeader>
                  <TableHeader>Return Type</TableHeader>
                  <TableHeader>Return Count</TableHeader>
                  <TableHeader>Last Used Date</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {software.map((row, index) => (
                  <TableRow key={`${row.scalingProgram ?? 'software'}-${row.version ?? ''}-${index}`}>
                    <TableCell>{asText(row.scalingProgram)}</TableCell>
                    <TableCell>{asText(row.version)}</TableCell>
                    <TableCell>{asText(row.revision)}</TableCell>
                    <TableCell>{asText(row.returnType)}</TableCell>
                    <TableCell>{asText(row.returnCount)}</TableCell>
                    <TableCell className="record-card__nowrap">{asText(row.lastUsedDate)}</TableCell>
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

export default SoftwareTab;
