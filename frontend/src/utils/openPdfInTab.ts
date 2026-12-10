/**
 * "View Letter": a stored letter shown in a new browser tab rather than downloaded (the backend serves
 * it `inline`).
 *
 * <p>The tab is opened at once, in the click itself — {@link openPendingTab} before any `await` — because
 * a popup blocker allows a new tab only during the user's gesture, and the PDF arrives after a request.
 * {@link showPdfInTab} then points that tab at the PDF. Where the browser refused the tab, the caller's
 * fallback (the old download) runs instead, so the letter is never lost.
 */
export const openPendingTab = (): Window | null => {
  let tab: Window | null = null;
  try {
    tab = window.open('', '_blank');
  } catch {
    // An environment without tabs: the caller's fallback downloads the letter instead.
    return null;
  }
  if (tab) {
    try {
      // No handle back to this window from the opened page (what `noopener` would give a plain link).
      tab.opener = null;
      tab.document.title = 'Opening letter…';
    } catch {
      // Where either is read-only, the tab still shows the PDF once it loads.
    }
  }
  return tab;
};

export const showPdfInTab = (tab: Window | null, blob: Blob, fallback: () => void): void => {
  if (!tab || tab.closed) {
    fallback();
    return;
  }
  const pdf = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
  try {
    const url = URL.createObjectURL(pdf);
    tab.location.href = url;
    // Long enough for the tab to load it; the URL is not needed once the viewer has the document.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    // The tab would not take the document: close it and download the letter instead.
    closePendingTab(tab);
    fallback();
  }
};

/** The pending tab, closed when the letter could not be fetched (the error shows on the page). */
export const closePendingTab = (tab: Window | null): void => {
  if (tab && !tab.closed) {
    tab.close();
  }
};
