import { UserCertification } from '@carbon/icons-react';
import {
  InlineNotification,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@carbon/react';
import { type FC } from 'react';

import StatusTag from '@/components/core/StatusTag';
import PermissionLink from '@/components/core/PermissionLink';
import { seesScalerLicencesOnly } from '@/context/auth/authUtils';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import { useTrailNavigate } from '@/context/breadcrumbTrail';

import PermissionGate from '@/components/PermissionGate';
import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import SortableTableHeader from '@/components/core/SortableTableHeader';
import { StatusFilterSelect } from '@/components/Form/StatusFilterSelect';
import { useLazyTabQuery } from '@/hooks/useLazyTabQuery';
import { useSortableTable } from '@/hooks/useSortableTable';
import { useStatusFilter } from '@/hooks/useStatusFilter';
import API from '@/services/APIs';
import type { AuthorizedScalerSummary } from '@/services/scaleSiteAuthorizedScalers.service';
import { asText } from '@/utils/display';

interface Props {
  isActive: boolean;
  scaleSiteIdNmbr: string;
}

const AuthorizedScalersTab: FC<Props> = ({ isActive, scaleSiteIdNmbr }) => {
  // "Add Authorization" opens the Add Scaler Authorization page; its breadcrumbs (and Cancel) lead back
  // to this record and tab.
  const navigate = useTrailNavigate();
  // A Scale Site Owner sees the scalers at its site by licence # only: no Name column, and the API sends
  // no name (business decision, 2026-12-15).
  const { user } = useAuth();
  const showName = !seesScalerLicencesOnly(user);

  const normalizedScaleSiteIdNmbr = scaleSiteIdNmbr.trim();

  const listQueryKey = ['scale-site-authorized-scalers', normalizedScaleSiteIdNmbr];
  const authorizedScalersQuery = useLazyTabQuery<AuthorizedScalerSummary>(
    listQueryKey,
    (token) => API.scaleSiteAuthorizedScalers.getScaleSiteAuthorizedScalers(normalizedScaleSiteIdNmbr, token),
    isActive && normalizedScaleSiteIdNmbr.length > 0,
  );

  const authorizedScalers: AuthorizedScalerSummary[] = authorizedScalersQuery.rows;

  const { status, setStatus, filtered: filteredAuthorizedScalers } = useStatusFilter(authorizedScalers);

  const { sortedRows, sortKey, sortDirection, onSortChange } = useSortableTable(filteredAuthorizedScalers);

  // In the card's header, as nr-cbr's "Add …" buttons. Nothing is pre-filled: the page has no scale
  // site parameter (the site is added in its Scale Sites section), and the legacy link carried none.
  const addAction = (
    <PermissionGate permission={PERMISSIONS.SCALER_AUTHORIZATION_CREATE}>
      <Button kind="tertiary" type="button" size="sm" onClick={() => navigate('/scaler-authorizations/create')}>
        Add Authorization
      </Button>
    </PermissionGate>
  );

  if (normalizedScaleSiteIdNmbr.length === 0) {
    return (
      <div className="scs__tab-view__panel">
        <RecordCard title="Authorized Scalers" icon={UserCertification}>
          <p className="record-card__empty">No scale site number is available for this record.</p>
        </RecordCard>
      </div>
    );
  }

  return (
    <div className="scs__tab-view__panel">
      <RecordCard
        title="Authorized Scalers"
        icon={UserCertification}
        testId="scale-site-section-authorized-scalers"
        action={addAction}
      >
        {authorizedScalersQuery.isPending ? <SkeletonText paragraph lineCount={6} /> : null}

        {!authorizedScalersQuery.isPending && authorizedScalersQuery.isError ? (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load authorized scalers"
            subtitle={
              authorizedScalersQuery.error?.message ??
              'The authorized scalers for this scale site could not be retrieved.'
            }
          />
        ) : null}

        {!authorizedScalersQuery.isPending && !authorizedScalersQuery.isError ? (
          <>
            <div className="record-card__toolbar">
              <StatusFilterSelect
                id="scale-site-authorized-scalers-status-filter"
                value={status}
                onChange={setStatus}
              />
            </div>

            {filteredAuthorizedScalers.length === 0 ? (
              <p className="record-card__empty">
                This scale site does not have any authorized scalers for the selected status.
              </p>
            ) : (
              <div className="record-card__table-scroll">
                <Table size="md" useZebraStyles aria-label="Authorized scalers">
                  <TableHead>
                    <TableRow>
                      <SortableTableHeader label="Authorization #" sortKeyName="scalerAuthorizationId" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                      <SortableTableHeader label="Licence #" sortKeyName="scalerLicenceNo" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                      {showName ? (
                        <SortableTableHeader label="Name" sortKeyName="clientName" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                      ) : null}
                      <SortableTableHeader label="Status" sortKeyName="status" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                      <SortableTableHeader label="Appointment" sortKeyName="scalerAppointmentTypes" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                      <SortableTableHeader label="Effective Date" sortKeyName="authorizationEffectiveDate" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                      <SortableTableHeader label="Expiry Date" sortKeyName="authorizationExpiryDate" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                      <SortableTableHeader label="District Wide?" sortKeyName="districtWideInd" activeSortKey={sortKey} sortDirection={sortDirection} onSort={onSortChange} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {sortedRows.map((scaler) => {
                      const authorizationId = scaler.scalerAuthorizationId;
                      const licenceNo = scaler.scalerLicenceNo;
                      return (
                        <TableRow key={String(authorizationId ?? `${licenceNo}-${scaler.authorizationEffectiveDate}`)}>
                          <TableCell>
                            {authorizationId != null ? (
                              <PermissionLink permission={PERMISSIONS.SCALER_AUTHORIZATION_READ} to={`/scaler-authorizations/view/${encodeURIComponent(String(authorizationId))}`}>
                                {authorizationId}
                              </PermissionLink>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell>
                            {/* Plain text for an owner, who opens no other scaler's record. */}
                            {licenceNo && showName ? (
                              <PermissionLink permission={PERMISSIONS.SCALER_READ} to={`/scalers/view/${encodeURIComponent(licenceNo)}`}>
                                {licenceNo}
                              </PermissionLink>
                            ) : (
                              licenceNo || '—'
                            )}
                          </TableCell>
                          {showName ? <TableCell>{asText(scaler.clientName)}</TableCell> : null}
                          <TableCell>{scaler.status ? <StatusTag status={scaler.status} /> : '—'}</TableCell>
                          <TableCell>{asText(scaler.scalerAppointmentTypes)}</TableCell>
                          <TableCell className="record-card__nowrap">{asText(scaler.authorizationEffectiveDate)}</TableCell>
                          <TableCell className="record-card__nowrap">{asText(scaler.authorizationExpiryDate)}</TableCell>
                          <TableCell>{asText(scaler.districtWideInd)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        ) : null}
      </RecordCard>
    </div>
  );
};

export default AuthorizedScalersTab;
