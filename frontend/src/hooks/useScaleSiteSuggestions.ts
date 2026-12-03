import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuth } from '@/context/auth/useAuth';
import useDebounce from '@/hooks/useDebounce';
import API from '@/services/APIs';
import { type ScaleSiteSearchResult } from '@/services/scaleSites.service';

export const SCALE_SITE_SUGGESTIONS_QUERY_KEY = 'scale-site-suggestions';

/** Wait for a pause in typing before looking up (the client picker's value). */
export const SCALE_SITE_SUGGESTIONS_DEBOUNCE_MS = 300;

/** A site # is short ("6SL"), so one character is enough to look up. */
export const MIN_SCALE_SITE_TERM_LENGTH = 1;

/**
 * Scale site type-ahead suggestions for a term (as {@link useClientSuggestions}): debounced, and
 * keeping the previous suggestions on screen while the next ones load.
 */
export const useScaleSiteSuggestions = (term: string): UseQueryResult<ScaleSiteSearchResult[]> => {
  const { userToken } = useAuth();
  const debounced = useDebounce(term.trim(), SCALE_SITE_SUGGESTIONS_DEBOUNCE_MS);

  return useQuery({
    queryKey: [SCALE_SITE_SUGGESTIONS_QUERY_KEY, debounced],
    queryFn: async () => API.scaleSites.suggestScaleSites(debounced, await userToken()),
    enabled: debounced.length >= MIN_SCALE_SITE_TERM_LENGTH,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
};
