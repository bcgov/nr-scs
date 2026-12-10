import { Edit, UserProfile } from '@carbon/icons-react';
import { useQuery } from '@tanstack/react-query';
import { type FC, useState } from 'react';

import PermissionGate from '@/components/PermissionGate';
import Button from '@/components/core/Button';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import StatusTag from '@/components/core/StatusTag';
import AuditFields from '@/components/core/AuditFields';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { ScalerDetail, ScalerSummary } from '@/services/scalers.service';
import type { ScalerTombstone } from '@/services/scalersTombstone.types';
import { formatClientLoc, formatLicenceTypes, ynToDisplay } from '@/pages/View/Scaler/utils';

import RecordCard from '@/components/core/RecordCard';
import ScalerEditForm from '../ScalerEditForm';

interface Props {
  summary: ScalerSummary;
  /** Name, region and district: legacy's header band above the tabs. */
  tombstone?: ScalerTombstone | null;
}

/**
 * The scaler's record: what legacy showed in the header band above its tabs (licence #, name, region,
 * district) and on its Summary tab, as one card of label-over-value fields in nr-cbr's four-column grid.
 */
const SummaryTab: FC<Props> = ({ summary, tombstone }) => {
  // nr-cbr's edit in place: "Edit Summary" turns this card's values into the form.
  const [editing, setEditing] = useState(false);
  const scalerLicenceNo = summary.scalerLicenceNo ?? '';

  // The audit fields (UC-SYS-005) are IDIR-only, so only fetch the full record (which carries the
  // audit fields the summary omits) for IDIR users.
  const { user, userToken } = useAuth();
  const isIdir = user?.idpProvider === 'IDIR';
  const auditQuery = useQuery<ScalerDetail, Error>({
    queryKey: ['scaler-detail-audit', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.scalers.getScaler(scalerLicenceNo, token);
    },
    enabled: Boolean(scalerLicenceNo) && isIdir,
  });

  const name = [tombstone?.clientName, tombstone?.legalFirstName].filter(Boolean).join(', ');
  const region = tombstone ? tombstone.regionName : undefined;
  const district = tombstone ? tombstone.districtName : summary.orgUnitName;

  return (
    <RecordCard
      title="Summary"
      icon={UserProfile}
      testId="scaler-summary"
      action={
        <>
          {/* Gone while the card is being edited: its own Cancel / Save changes end the edit. */}
          {!editing ? (
            <PermissionGate permission={PERMISSIONS.SCALER_UPDATE}>
              <Button kind="tertiary" size="sm" type="button" renderIcon={Edit} onClick={() => setEditing(true)}>
                Edit Summary
              </Button>
            </PermissionGate>
          ) : null}
        </>
      }
    >
      {editing ? (
        <ScalerEditForm
          onDone={() => setEditing(false)}
          scalerLicenceNo={scalerLicenceNo}
          orgUnitName={summary.orgUnitName}
        />
      ) : (
        <div className="record-card__fields">
          <ReadOnlyField label="Licence #" value={summary.scalerLicenceNo} />
          <ReadOnlyField label="Name" value={name} />
          <ReadOnlyField label="Scaler (Client / Loc)" value={formatClientLoc(summary.clientNumber)} />
          <ReadOnlyField
            label="Licence Status"
            value={
              summary.licenceStatus ? (
                <StatusTag status={summary.licenceStatus} data-testid="scaler-licence-status" />
              ) : null
            }
          />
          <ReadOnlyField label="Region" value={region} />
          <ReadOnlyField label="District" value={district} />
          <ReadOnlyField label="Licence Type(s)" value={formatLicenceTypes(summary.licenceTypes)} />
          <ReadOnlyField label="Scaler Oath Taken?" value={ynToDisplay(summary.oathTakenInd)} />
          <ReadOnlyField label="Effective Date" value={summary.issuedDate} />
          <ReadOnlyField label="Expiry Date" value={summary.expiryDate} />
          <AuditFields audit={auditQuery.data} loading={auditQuery.isLoading} />
        </div>
      )}
    </RecordCard>
  );
};

export default SummaryTab;
