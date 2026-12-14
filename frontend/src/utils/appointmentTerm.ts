import { parseDateOnly } from '@/utils/dateOnly';

/**
 * The longest an appointment of each type may run, from its effective date to its expiry date (legacy
 * `ScalerLicenceAttributeBo.validateLicencePeriod`): Acting 1 year, Licenced 2, Official 5. Other types
 * have no limit. The server enforces the same rule (`ScalerAppointmentService`); this is the field-level
 * copy, so the user sees it on the Expiry Date before saving.
 */
const APPOINTMENT_TERMS: Record<string, { name: string; article: 'A' | 'An'; maxYears: number }> = {
  A: { name: 'Acting', article: 'An', maxYears: 1 },
  L: { name: 'Licenced', article: 'A', maxYears: 2 },
  O: { name: 'Official', article: 'An', maxYears: 5 },
};

/**
 * The error for an appointment whose expiry date is past its type's longest term, e.g. "An Acting
 * appointment can only be in effect for up to 1 year." Null when the type has no limit, either date is
 * missing or not a date, or the term is within the limit (exactly the limit is allowed).
 */
export const appointmentTermError = (
  scalerAppointmentType: string | undefined,
  effectiveDate: string,
  expiryDate: string,
): string | null => {
  const term = scalerAppointmentType ? APPOINTMENT_TERMS[scalerAppointmentType] : undefined;
  if (!term) {
    return null;
  }
  const effective = parseDateOnly(effectiveDate);
  const expiry = parseDateOnly(expiryDate);
  if (!effective || !expiry) {
    return null;
  }
  const latest = new Date(effective);
  latest.setFullYear(latest.getFullYear() + term.maxYears);
  if (expiry.getTime() <= latest.getTime()) {
    return null;
  }
  const years = term.maxYears === 1 ? '1 year' : `${term.maxYears} years`;
  return `${term.article} ${term.name} appointment can only be in effect for up to ${years}.`;
};
