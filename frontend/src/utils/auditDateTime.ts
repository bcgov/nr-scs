/**
 * The audit timestamps' display format (UC-SYS-005), shared by the record cards' audit fields.
 */
// Backend timestamps are absolute instants (UTC/offset-bearing ISO-8601). Pacific (Vancouver)
// time is what BC users expect to see, so we convert rather than showing the raw UTC clock.
const VANCOUVER_TIME_ZONE = 'America/Vancouver';

/**
 * Formats a date-time for display as `YYYY-MM-DD hh:mm:ss`. When the value is an absolute
 * instant (carries a `Z` or `±hh:mm` offset), it is converted to Pacific (Vancouver) time;
 * the `sv-SE` locale yields exactly the `YYYY-MM-DD hh:mm:ss` 24-hour shape. A value without a
 * timezone (e.g. an already-formatted string) is shown by its own components, unshifted.
 * Returns the value unchanged if it doesn't look like a date-time, and '' when absent.
 */
/**
 * An ISO-8601 date-time carrying a zone: `2026-01-31T14:30:22[.123]Z` or `…+07:00`. Anchored at
 * both ends and built only from fixed-width pieces, so matching is linear — the previous floating
 * `.*` before the offset could rescan a long value once per starting position.
 */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/;

export const formatAuditDateTime = (value?: string | null): string => {
  if (!value) {
    return '';
  }
  const isInstant = ISO_INSTANT.test(value);
  if (isInstant) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString('sv-SE', {
        timeZone: VANCOUVER_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
  }
  const match = value.match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/);
  return match ? `${match[1]} ${match[2]}` : value;
};
