import { useCallback, useState } from 'react';

import { useReportDownload } from '@/components/core/ReportPage/useReportDownload';
import { useAuth } from '@/context/auth/useAuth';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { extractApiErrorAsync } from '@/utils/extractApiError';
import { closePendingTab, openPendingTab, showPdfInTab } from '@/utils/openPdfInTab';

interface LetterDownload {
  blob: Blob;
  filename?: string | null;
}

interface Options {
  /** Fetches the stored letter for an authorization (the `getXxxLetter` service method). */
  fetchLetter: (id: number, token?: string) => Promise<LetterDownload>;
  /** Route to the letter page used when no letter exists yet (create flow). */
  letterRoute: (id: number) => string;
  /** Fallback download filename base passed to {@link useReportDownload}. */
  fallbackBaseName: string;
}

/**
 * Encapsulates the "View Letter" behavior shared by the authorization tabs: when a letter already
 * exists, show the stored PDF in a new tab (downloaded only if the browser refuses the tab); otherwise
 * navigate to the letter page to create one. Tracks the
 * in-flight row (`busyId`) and any download error (`error`) for the caller to render.
 */
export function useAuthorizationLetterDownload({ fetchLetter, letterRoute, fallbackBaseName }: Options) {
  const { userToken } = useAuth();
  // Carries the record's breadcrumb trail, so the letter page leads back to it.
  const navigate = useTrailNavigate();
  const downloadLetter = useReportDownload('PDF', fallbackBaseName);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const open = useCallback(
    async (id: number | null | undefined, letterExists: boolean | null | undefined) => {
      if (id == null) {
        return;
      }

      if (!letterExists) {
        navigate(letterRoute(id));
        return;
      }

      setError(null);
      setBusyId(id);
      // Opened now, inside the click, so a popup blocker allows it (see utils/openPdfInTab).
      const tab = openPendingTab();
      try {
        const token = await userToken();
        const { blob, filename } = await fetchLetter(id, token);
        showPdfInTab(tab, blob, () => downloadLetter(blob, filename));
      } catch (e: unknown) {
        closePendingTab(tab);
        setError(await extractApiErrorAsync(e, 'Could not open the authorization letter.'));
      } finally {
        setBusyId(null);
      }
    },
    [downloadLetter, fetchLetter, letterRoute, navigate, userToken],
  );

  return { open, error, busyId, clearError: () => setError(null) };
}
