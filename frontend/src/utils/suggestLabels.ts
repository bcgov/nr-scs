import type { Scaler } from '@/services/scalers.service';
import type { ScaleSiteSearchResult } from '@/services/scaleSites.service';

/**
 * How a scaler reads in the licence # picker (ScalerCombo): "0001 · WENTZEL, ANASTAS · Quesnel
 * Natural Resource District" (licence #, last name, first name, district). A string is Carbon's
 * custom text, shown as typed.
 */
export const scalerLabel = (scaler: Scaler | string): string => {
  if (typeof scaler === 'string') {
    return scaler;
  }
  const name = [scaler.clientName?.trim(), scaler.legalFirstName?.trim()].filter(Boolean).join(', ');
  return [scaler.scalerLicenceNo?.trim(), name, scaler.orgUnitName?.trim()].filter(Boolean).join(' · ');
};

/**
 * How a scale site reads in the site # picker (ScaleSiteCombo): "6SL · BARRETT · <district>" (site #,
 * site name, district). A string is Carbon's custom text, shown as typed.
 */
export const scaleSiteLabel = (site: ScaleSiteSearchResult | string): string => {
  if (typeof site === 'string') {
    return site;
  }
  return [site.scaleSiteIdNmbr?.trim(), site.siteName?.trim(), site.district?.trim()]
    .filter(Boolean)
    .join(' · ');
};
