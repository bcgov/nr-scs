import type { Client } from '@/services/clients.service';

/** The type-ahead's minimum term (the backend returns nothing for less). nr-cbr's value. */
export const MIN_CLIENT_TERM_LENGTH = 3;

/** Whether a term is long enough to look up. */
export const isSearchableTerm = (term: string): boolean => term.trim().length >= MIN_CLIENT_TERM_LENGTH;

/** A client's name: the company, or a person's "LAST, FIRST". */
export const clientName = (client: Client): string =>
  client.companyName?.trim() ||
  [client.lastName?.trim(), client.firstName?.trim()].filter(Boolean).join(', ');

/**
 * How a client location reads in the picker (nr-cbr's format): "ACME LOGGING LTD. · QUESNEL ·
 * 00000021-01". The number-location pair tells apart two locations of one client.
 */
export const clientLabel = (client: Client): string => {
  const number = client.clientNumber?.trim() ?? '';
  const locnCode = client.clientLocnCode?.trim() ?? '';
  const pair = number && locnCode ? `${number}-${locnCode}` : number;
  return [clientName(client), client.city?.trim(), pair].filter(Boolean).join(' · ');
};

/** A client number typed in full, with or without its location: "00012345", "00012345-01", "00012345 / 01". */
// The separator is a dash or slash with any whitespace around it, or whitespace holding at least one
// space; written so no two quantifiers can claim the same characters (no backtracking blow-up).
const TYPED_CLIENT = /^(\d{1,8})(?:(?:\s*[-/]|[^\S ]* )\s*(\d{1,2}))?$/;

/** The client number (and location, when given) in typed text, or null when the text is not one. */
export const parseTypedClient = (term: string): { clientNumber: string; clientLocnCode?: string } | null => {
  const typed = TYPED_CLIENT.exec(term.trim());
  return typed ? { clientNumber: typed[1], clientLocnCode: typed[2] } : null;
};
