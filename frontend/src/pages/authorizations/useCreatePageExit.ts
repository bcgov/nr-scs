import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { trailFromState } from '@/context/breadcrumbTrail';
import { detached } from '@/utils/detached';

type Options = {
  /** With no `backTo` and no history to go back to (the page was opened directly), Cancel goes here. */
  noHistoryFallback?: string;
};

/**
 * How the Add Scaler Authorization, Add Scale Site Authorization and Add Mark Site Designation pages
 * are left.
 *
 * - `onCancel`: the way the user came — the caller's `backTo`, else back through history (which
 *   returns to the record and tab the "Add Authorization" button was on, its trail intact).
 * - `goToCreated`: on to the new record, carrying the trail this page was reached with, so the new
 *   record's breadcrumbs lead back to the record the user added it from (e.g. "Queries / Scaler Search /
 *   Scaler 0001"), not through the add page.
 */
export const useCreatePageExit = ({ noHistoryFallback }: Options = {}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const backTo = (location.state as { backTo?: string } | null)?.backTo;
  const incomingTrail = trailFromState(location.state);

  const onCancel = useCallback(() => {
    if (backTo) {
      detached(navigate(backTo));
    } else if (noHistoryFallback && globalThis.history.length <= 1) {
      detached(navigate(noHistoryFallback));
    } else {
      detached(navigate(-1));
    }
  }, [backTo, navigate, noHistoryFallback]);

  const goToCreated = useCallback(
    (path: string) => {
      if (incomingTrail && incomingTrail.length > 0) {
        detached(navigate(path, { state: { trail: incomingTrail } }));
      } else {
        detached(navigate(path));
      }
    },
    [incomingTrail, navigate],
  );

  return { onCancel, goToCreated };
};
