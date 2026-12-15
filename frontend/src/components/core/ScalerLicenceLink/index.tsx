import { type FC } from 'react';

import PermissionLink from '@/components/core/PermissionLink';
import { seesScalerLicencesOnly } from '@/context/auth/authUtils';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';

interface Props {
  licenceNo?: string | null;
  className?: string;
  /** Opens the scaler in a new tab, with the launch icon (as the check scale tables' licence columns do). */
  newTab?: boolean;
}

/**
 * A scaler licence number rendered as a link to that scaler's view page; em dash when blank.
 *
 * Degrades to plain text for a role without `SCALER_READ`. An Industry Scaler *does* hold it, so the
 * licence numbers on their check-scale lists stay clickable — and one they are not entitled to see is
 * refused per record by the data-scoping layer (an access-denied card on the scaler page), which is a
 * separate question from whether the route is reachable at all.
 *
 * A Scale Site Owner holds it too, but only for its own scaler record: every other scaler is a licence
 * number to it (business decision, 2026-12-15), so the licence is plain text rather than a link to a
 * record it would be refused.
 */
const ScalerLicenceLink: FC<Props> = ({ licenceNo, className = 'scs__tab-view__table-link', newTab = false }) => {
  const { user } = useAuth();
  const normalized = (licenceNo ?? '').trim();
  if (normalized.length === 0) {
    return <>—</>;
  }
  if (seesScalerLicencesOnly(user)) {
    return <>{normalized}</>;
  }
  return (
    <PermissionLink
      className={className}
      permission={PERMISSIONS.SCALER_READ}
      newTab={newTab}
      to={`/scalers/view/${encodeURIComponent(normalized)}`}
    >
      {normalized}
    </PermissionLink>
  );
};

export default ScalerLicenceLink;
