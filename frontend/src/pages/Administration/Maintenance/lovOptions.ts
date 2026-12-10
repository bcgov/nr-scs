import type { AppointmentTypeLov } from '@/services/lov.service';
import type { SelectOption } from '@/utils/selectOptions';

/**
 * A code-table LOV as a coded dropdown's options (FormSelect): value = code, text = description (the
 * code when there is none). Rows without a code are dropped. The maintenance screens validate a chosen
 * code against the same list (`selectFieldError`), so the dropdown and the check agree on what is current.
 */
export const lovOptions = (
  lovs: ReadonlyArray<{ code?: string | number | null; description?: string | null }>,
): SelectOption[] =>
  lovs
    .filter((lov) => lov.code != null && String(lov.code) !== '')
    .map((lov) => ({ value: String(lov.code), text: lov.description ?? String(lov.code) }));

/**
 * Valid Licence Attributes' Appointment Type options: every appointment type in effect (legacy's
 * SCS_APPT_TYPE_LOV_VW_PKG list), by code, de-duplicated and sorted.
 */
export const appointmentTypeOptions = (appointmentTypeLov: AppointmentTypeLov[]): SelectOption[] => {
  const seen = new Set<string>();
  const codes: string[] = [];
  for (const lov of appointmentTypeLov) {
    const code = lov.code ?? '';
    if (code && !seen.has(code)) {
      seen.add(code);
      codes.push(code);
    }
  }
  codes.sort((a, b) => a.localeCompare(b));
  return codes.map((code) => ({ value: code, text: code }));
};
