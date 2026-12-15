import type { FC } from 'react';

import ReadOnlyField from '@/components/core/ReadOnlyField';

import { useLockedClientLabel } from './useLockedClientLabel';

type Props = {
  label: string;
  /** The client the user is held to. */
  clientNumber: string;
  /** Id on the value, so tests and the E2E suite can find the field by the id the input had. */
  valueId?: string;
};

/**
 * A search criterion a client-restricted user (Scale Site Owner, Industry Scaler) cannot change: their
 * own forest client, shown as read-only text — "00000001 · ACME LOGGING LTD." — rather than as a locked
 * input. The server applies the same client whatever the request says; this only tells the user so.
 */
const LockedClientField: FC<Props> = ({ label, clientNumber, valueId }) => {
  const value = useLockedClientLabel(clientNumber);

  return <ReadOnlyField label={label} value={value} valueId={valueId} />;
};

export default LockedClientField;
