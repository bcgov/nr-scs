import type { ScalerSearchParams } from '@/services/scalers.service';

/** The Scalers query form's values, as the page holds them. */
export interface ScalerSearchForm {
  scalerLicenceNo: string;
  orgUnitNo: string;
  clientNumber: string;
  clientLocnCode: string;
  /** The picked client's label in the type-ahead ('' when none is picked). Display only. */
  clientLabel: string;
  /**
   * Text in the Scaler (Client) type-ahead that is neither a picked client nor a client number:
   * Search refuses it rather than silently searching without a client.
   */
  clientTextUnrecognised?: boolean;
  scalerLicenceTypeCode: string;
  clientName: string;
  legalFirstName: string;
  scalerAppointmentType: string;
  scalarTrainingType: string;
  checkScaleIdDisplay: string;
}

export const DEFAULT_FORM: ScalerSearchForm = {
  scalerLicenceNo: '',
  orgUnitNo: '',
  clientNumber: '',
  clientLocnCode: '00',
  clientLabel: '',
  scalerLicenceTypeCode: '',
  clientName: '',
  legalFirstName: '',
  scalerAppointmentType: '',
  scalarTrainingType: '',
  checkScaleIdDisplay: '',
};

/** Shown under the Scaler (Client) type-ahead when its text is neither a pick nor a client number. */
export const UNRECOGNISED_CLIENT_MESSAGE = 'Pick a client from the list or type a client number';

/** A blank criterion is not sent. */
const orUndefined = (value: string): string | undefined => value || undefined;

/**
 * The search request for the form's values. A Scale Site Owner's search takes the licence # alone (the
 * API ignores anything else it is sent); everyone else's takes every criterion.
 */
export const toSearchParams = (form: ScalerSearchForm, licencesOnly: boolean): ScalerSearchParams => {
  if (licencesOnly) {
    return { scalerLicenceNo: orUndefined(form.scalerLicenceNo) };
  }
  return {
    scalerLicenceNo: orUndefined(form.scalerLicenceNo),
    clientNumber: orUndefined(form.clientNumber),
    orgUnitNo: form.orgUnitNo ? Number(form.orgUnitNo) : undefined,
    clientName: orUndefined(form.clientName),
    legalFirstName: orUndefined(form.legalFirstName),
    scalarTrainingType: orUndefined(form.scalarTrainingType),
    scalerLicenceTypeCode: orUndefined(form.scalerLicenceTypeCode),
    scalerAppointmentType: orUndefined(form.scalerAppointmentType),
  };
};

/**
 * The page's subtitle: an owner's names the client whose sites its scalers are authorized at, an
 * Industry Scaler's names its own client, and an internal user's describes the search.
 */
export const pageSubtitle = (
  licencesOnly: boolean,
  isClientRestricted: boolean,
  clientLabel: string,
): string => {
  if (licencesOnly) {
    return `Scalers currently authorized at the scale sites of: ${clientLabel}`;
  }
  if (isClientRestricted) {
    return `Scaler record of: ${clientLabel}`;
  }
  return 'Find a scaler by licence, district, client, name, licence type, appointment or exam.';
};

/**
 * The criteria's own errors: a Check Scale # that is not a number (when that search is used), and
 * Scaler (Client) text that is not a client (unless the check scale # search ignores it, or the user is
 * held to their own client).
 */
export const criteriaRuleErrors = (
  form: ScalerSearchForm,
  usesCheckScale: boolean,
  isClientRestricted: boolean,
): { checkScaleIdDisplay?: string; scalerClient?: string } => {
  const checkScaleId = form.checkScaleIdDisplay.trim();
  const badCheckScale = usesCheckScale && !/^-?\d+$/.test(checkScaleId);
  const badClient = !usesCheckScale && !isClientRestricted && Boolean(form.clientTextUnrecognised);
  return {
    checkScaleIdDisplay: badCheckScale ? 'Check Scale # must be a number.' : undefined,
    scalerClient: badClient ? UNRECOGNISED_CLIENT_MESSAGE : undefined,
  };
};

/** The form Clear starts from: a client-restricted user's is seeded with their own client. */
export const resetForm = (restrictedClient: string | undefined): ScalerSearchForm =>
  restrictedClient ? { ...DEFAULT_FORM, clientNumber: restrictedClient } : DEFAULT_FORM;

/**
 * Whether a result row is the signed-in owner's own scaler: the API fills the client only on that row,
 * so it is the one an owner may open.
 */
export const isOwnersOwnScaler = (
  scalerClientLoc: string | null | undefined,
  restrictedClient: string | undefined,
): boolean => Boolean(restrictedClient && scalerClientLoc?.startsWith(restrictedClient));
