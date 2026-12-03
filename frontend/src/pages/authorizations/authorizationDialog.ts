import './authorizationDialog.scss';

/**
 * The Add Authorization dialogs open other dialogs over themselves (find a scaler, a scale site, a
 * condition). Carbon's Modal keeps focus inside itself, so it is told those other dialogs are not
 * "outside": without this, focus moving into the search dialog is pulled back into the form.
 */
export const STACKED_DIALOG_SELECTORS = ['.cds--modal'];

/**
 * Whether another dialog is open over this one. Carbon closes every open Modal on Escape (each listens
 * on the document), so an Escape meant for the search dialog would also throw the half-filled form away.
 */
export const isAnotherDialogOpen = (): boolean =>
  typeof document !== 'undefined' && document.querySelectorAll('.cds--modal.is-visible').length > 1;
