import type { ClientContactSearchResult } from '@/services/scaleSiteContacts.types';

/** The most suggestions listed at once; typing more narrows the list. */
export const MAX_CONTACT_SUGGESTIONS = 50;

/** How a client contact reads in the suggestion list and in the field once picked. */
export const contactLabel = (contact: ClientContactSearchResult): string => {
  const clientLoc = [contact.clientNumber, contact.clientLocnCode].filter(Boolean).join('/');
  return [contact.contactName || '(no name)', clientLoc, `ID ${contact.clientContactId ?? ''}`]
    .filter(Boolean)
    .join(' · ');
};

/**
 * The contacts matching a term: the name contains it (any case), or the client contact ID or the
 * client / location does. A contact ID typed in full comes first, then IDs starting with the term,
 * then the rest by name.
 */
export const filterContactSuggestions = (
  contacts: ClientContactSearchResult[] | null | undefined,
  term: string,
): ClientContactSearchResult[] => {
  const needle = term.trim().toLowerCase();
  if (!needle || !contacts) {
    return [];
  }
  const rank = (contact: ClientContactSearchResult): number => {
    const id = String(contact.clientContactId ?? '');
    if (id === needle) {
      return 0;
    }
    return id.startsWith(needle) ? 1 : 2;
  };
  return contacts
    .filter((contact) => contact.clientContactId != null)
    .filter(
      (contact) =>
        (contact.contactName ?? '').toLowerCase().includes(needle) ||
        String(contact.clientContactId).includes(needle) ||
        `${contact.clientNumber ?? ''}/${contact.clientLocnCode ?? ''}`.includes(needle),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.contactName ?? '').localeCompare(b.contactName ?? '') ||
        (a.clientContactId ?? 0) - (b.clientContactId ?? 0),
    )
    .slice(0, MAX_CONTACT_SUGGESTIONS);
};
