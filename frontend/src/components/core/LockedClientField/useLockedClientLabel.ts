import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import { clientName } from '@/utils/clientSearch';

/**
 * A client-restricted user's own forest client as "00000001 · ACME LOGGING LTD.". The name comes from the
 * client search, which the backend already holds to the caller's own client; until it arrives, or if it
 * cannot be found, the number stands alone.
 * @param {string} clientNumber - The client the user is held to.
 * @returns {string} The number and name, or the number alone.
 */
export const useLockedClientLabel = (clientNumber: string): string => {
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
  return clientNumber && name ? `${clientNumber} · ${name}` : clientNumber;
};
