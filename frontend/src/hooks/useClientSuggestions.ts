import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuth } from '@/context/auth/useAuth';
import useDebounce from '@/hooks/useDebounce';
import API from '@/services/APIs';
import { type Client } from '@/services/clients.service';
import { isSearchableTerm } from '@/utils/clientSearch';

export const CLIENT_SUGGESTIONS_QUERY_KEY = 'client-suggestions';

/** Wait for a pause in typing before looking up (nr-cbr's value). */
export const CLIENT_SUGGESTIONS_DEBOUNCE_MS = 300;

/**
 * Client type-ahead suggestions for a term (nr-cbr's useClientSearch): debounced, only once the term
 * is long enough, and keeping the previous suggestions on screen while the next ones load, so the
 * list doesn't flash empty — which would read as "no matches".
 */
export const useClientSuggestions = (term: string, clientLocnCode?: string): UseQueryResult<Client[]> => {
  const { userToken } = useAuth();
  const debounced = useDebounce(term.trim(), CLIENT_SUGGESTIONS_DEBOUNCE_MS);

  return useQuery({
    queryKey: [CLIENT_SUGGESTIONS_QUERY_KEY, clientLocnCode ?? '', debounced],
    queryFn: async () => API.client.suggestClients(debounced, clientLocnCode, await userToken()),
    enabled: isSearchableTerm(debounced),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
};
