import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuth } from '@/context/auth/useAuth';
import useDebounce from '@/hooks/useDebounce';
import API from '@/services/APIs';
import { type Scaler } from '@/services/scalers.service';

export const SCALER_SUGGESTIONS_QUERY_KEY = 'scaler-suggestions';

/** Wait for a pause in typing before looking up (the client picker's value). */
export const SCALER_SUGGESTIONS_DEBOUNCE_MS = 300;

/** A licence # is short, so one character is enough to look up. */
export const MIN_SCALER_TERM_LENGTH = 1;

/**
 * Scaler type-ahead suggestions for a term (as {@link useClientSuggestions}): debounced, and keeping
 * the previous suggestions on screen while the next ones load.
 */
export const useScalerSuggestions = (term: string): UseQueryResult<Scaler[]> => {
  const { userToken } = useAuth();
  const debounced = useDebounce(term.trim(), SCALER_SUGGESTIONS_DEBOUNCE_MS);

  return useQuery({
    queryKey: [SCALER_SUGGESTIONS_QUERY_KEY, debounced],
    queryFn: async () => API.scalers.suggestScalers(debounced, await userToken()),
    enabled: debounced.length >= MIN_SCALER_TERM_LENGTH,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
};
