/**
 * Carbon `Tag` colours for a record's status, as nr-cbr colours its site and inspection statuses
 * (`utils/siteStatus.ts`, `utils/inspectionStatus.ts` there): one table, keyed on the status rather
 * than on the screen showing it, so a status reads the same colour everywhere.
 *
 * <p>Red is for a status that stops the record being used — expired, cancelled, rejected — as nr-cbr
 * keeps red for Barricaded and Rejected; green for one in force; anything unrecognised is grey rather
 * than guessed at.
 *
 * <p>Keyed on the upper-cased status, or on its code when it reads "CODE - Description".
 */
export type StatusTagType = 'green' | 'red' | 'magenta' | 'blue' | 'gray';

const STATUS_TAG_TYPES: Record<string, StatusTagType> = {
  // In force: a scaler licence (scs_scaler_license_status_vw), an authorization, a timber mark.
  VALID: 'green',
  ACTIVE: 'green',
  ACT: 'green',
  APPROVED: 'green',
  // No longer usable.
  EXPIRED: 'red',
  EXP: 'red',
  CANCELLED: 'red',
  CANCELED: 'red',
  CAN: 'red',
  REJECTED: 'red',
  REJ: 'red',
  REVOKED: 'red',
  // Held, but may come back: its own colour, short of red.
  SUSPENDED: 'magenta',
  SUS: 'magenta',
  // Not yet in force.
  PENDING: 'blue',
  FUTURE: 'blue',
  DRAFT: 'blue',
};

const keyOf = (status: string): string => {
  const trimmed = status.trim().toUpperCase();
  // The code of a "CODE - Description" status: what precedes the first dash with whitespace either side.
  const separator = /\s-\s/.exec(trimmed);
  const code = separator ? trimmed.slice(0, separator.index).trimEnd() : trimmed;
  return STATUS_TAG_TYPES[trimmed] ? trimmed : code;
};

/** The colour for a status; grey for one this table does not know. */
export const statusTagType = (status: string | null | undefined): StatusTagType =>
  STATUS_TAG_TYPES[keyOf(status ?? '')] ?? 'gray';

/**
 * What the chip reads: the status as given, except one shouted in capitals ("EXPIRED", from a
 * status view) which reads as a word ("Expired").
 */
export const statusTagLabel = (status: string | null | undefined): string => {
  const text = (status ?? '').trim();
  return /^[A-Z]+$/.test(text) ? text.charAt(0) + text.slice(1).toLowerCase() : text;
};
