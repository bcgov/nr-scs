import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type FC, type ReactNode } from 'react';

import SuggestCombo from '@/components/core/SuggestCombo';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { ClientContactSearchResult } from '@/services/scaleSiteContacts.types';

import { contactLabel, filterContactSuggestions } from './contactSuggestions';

const CLIENT_CONTACTS_QUERY_KEY = 'client-contacts-of-client';

/**
 * The site owner's business contacts (every location; SI contacts only — the backend's filter),
 * fetched once, from the first keystroke, by the same search the "Find Business Contact" dialog ran
 * with its defaults (the owner's client #, no location, no name); then filtered here as the term
 * changes. A client has few contacts, and the package matches a name only exactly and
 * case-sensitively (`contact_name LIKE p_contact_name`), so filtering the client's list is both
 * cheaper and closer to "type part of a name" than a search per keystroke.
 */
const useOwnerContacts = (clientNumber: string, enabled: boolean) => {
  const { userToken } = useAuth();
  return useQuery({
    queryKey: [CLIENT_CONTACTS_QUERY_KEY, clientNumber],
    queryFn: async () => API.scaleSiteContacts.searchClientContacts({ clientNumber }, await userToken()),
    enabled: Boolean(clientNumber) && enabled,
    staleTime: 5 * 60_000,
  });
};

/** The suggestions for a term, filtered from the owner's contacts. */
const useContactSuggestions = (
  contacts: ClientContactSearchResult[] | undefined,
  term: string,
  isFetching: boolean,
) => {
  const data = useMemo(() => filterContactSuggestions(contacts, term), [contacts, term]);
  return { data, isFetching };
};

type Props = {
  id: string;
  titleText: ReactNode;
  /** The site owner's client #: its contacts are the ones suggested. Empty: no suggestions. */
  clientNumber: string;
  /** The picked contact's label, or '' when none is picked. */
  selectedLabel: string;
  /** A contact was picked, or the pick was cleared. */
  onSelect: (contact: ClientContactSearchResult | null) => void;
  /** The raw text in the field, on every keystroke (a client contact ID typed in full). */
  onTermChange: (term: string) => void;
  invalid?: boolean;
  invalidText?: string;
  disabled?: boolean;
};

/**
 * Type-ahead picker for the business contact a scale site contact links to, on {@link SuggestCombo}:
 * type part of a name or a client contact ID and pick one of the owner's contacts. Replaces the
 * Client Contact ID box and its Search button, which opened a "Find Business Contact" dialog (owner's
 * client # fixed, location / name / sort criteria, a results table to click).
 */
const ContactCombo: FC<Props> = ({
  id,
  titleText,
  clientNumber,
  selectedLabel,
  onSelect,
  onTermChange,
  invalid,
  invalidText,
  disabled,
}) => {
  const [typed, setTyped] = useState(false);
  const contacts = useOwnerContacts(clientNumber, typed);

  return (
    <SuggestCombo<ClientContactSearchResult>
      id={id}
      className="contact-combo"
      titleText={titleText}
      selectedLabel={selectedLabel}
      onSelect={(contact) => {
        // Carbon commits text that matches no suggestion as a plain string (on blur); that text already
        // reached the caller through onTermChange, so only a real pick (or a clear) is passed on.
        if (contact === null || (typeof contact === 'object' && contact.clientContactId != null)) {
          onSelect(contact);
        }
      }}
      onTermChange={(term) => {
        if (term.trim()) {
          setTyped(true);
        }
        // Tabbing away from a highlighted suggestion writes its label into the field (Carbon reports
        // it as typed text, not a pick); text that reads exactly as a suggestion is that suggestion.
        const match = term ? contacts.data?.find((contact) => contactLabel(contact) === term) : undefined;
        if (match?.clientContactId != null) {
          onSelect(match);
          return;
        }
        onTermChange(term);
      }}
      // eslint-disable-next-line react-hooks/rules-of-hooks -- a stable hook, called once per render
      useSuggestions={(term) => useContactSuggestions(contacts.data, term, contacts.isFetching)}
      itemToString={(contact) => (typeof contact === 'string' ? contact : contactLabel(contact))}
      searchingDescription="Searching contacts"
      helperText={clientNumber ? "Name or ID of one of the site owner's contacts" : undefined}
      placeholder="Name or Client Contact ID"
      invalid={invalid}
      invalidText={invalidText}
      disabled={disabled}
    />
  );
};

export default ContactCombo;
