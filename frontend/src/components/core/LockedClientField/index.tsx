import { useQuery } from '@tanstack/react-query';
import type { FC } from 'react';

import ReadOnlyField from '@/components/core/ReadOnlyField';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import { clientName } from '@/utils/clientSearch';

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
 *
 * <p>The name comes from the client search, which the backend already holds to the caller's own client.
 * Until it arrives, or if it cannot be found, the number stands alone.
 */
const LockedClientField: FC<Props> = ({ label, clientNumber, valueId }) => {
  const { userToken } = useAuth();

  const nameQuery = useQuery({
    queryKey: ['locked-client-name', clientNumber],
    queryFn: async () => {
      const token = await userToken();
      const page = await API.client.searchClients({ clientNumber }, { pageNumber: 0, pageSize: 1 }, token);
      const first = page.content?.[0];
      return first ? clientName(first) : '';
    },
    enabled: Boolean(clientNumber),
    staleTime: Infinity,
    retry: false,
  });

  const name = nameQuery.data;
  const value = clientNumber && name ? `${clientNumber} · ${name}` : clientNumber;

  return <ReadOnlyField label={label} value={value} valueId={valueId} />;
};

export default LockedClientField;
