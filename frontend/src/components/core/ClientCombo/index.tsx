import { type FC, type ReactNode } from 'react';

import SuggestCombo from '@/components/core/SuggestCombo';

import { useClientSuggestions } from '@/hooks/useClientSuggestions';
import { type Client } from '@/services/clients.service';
import { MIN_CLIENT_TERM_LENGTH, clientLabel } from '@/utils/clientSearch';


/** The list's widest (index.scss: 40rem), and the gap kept from the window edge. */
type Props = {
  id: string;
  titleText: ReactNode;
  /**
   * The label of the picked client, or '' when nothing is picked. Owned by the caller: Carbon needs a
   * selected item to render a label, and the picked suggestion is rarely still in the list by then.
   */
  selectedLabel: string;
  /** A suggestion was picked, or the selection was cleared. */
  onSelect: (client: Client | null) => void;
  /**
   * The raw text in the field, on every keystroke. Only a pick yields a client, so the caller uses
   * this for text that matches no suggestion (e.g. a client number typed in full).
   */
  onTermChange?: (term: string) => void;
  /** Only suggest this client location (scaler fields pass "00": a scaler is always location 00). */
  clientLocnCode?: string;
  disabled?: boolean;
  helperText?: string;
  placeholder?: string;
  invalid?: boolean;
  invalidText?: string;
};

/**
 * Type-ahead picker for a forest client, as nr-cbr's Designated Maintainer (its ClientCombo).
 *
 * <p>Replaces the legacy lookup: two text boxes plus a Search button that opened the whole Client
 * Search in a dialog, to search, then click a row. Here one term searches company name, person's
 * name, city and client number together, and suggestions appear as you type.
 *
 * <p>Each suggestion is a client location; see {@link clientLabel} for how two locations of one client
 * are told apart.
 */
const ClientCombo: FC<Props> = ({
  id,
  titleText,
  selectedLabel,
  onSelect,
  onTermChange,
  clientLocnCode,
  disabled,
  helperText,
  placeholder,
  invalid,
  invalidText,
}) => (
  <SuggestCombo<Client>
    id={id}
    className="client-combo"
    titleText={titleText}
    selectedLabel={selectedLabel}
    onSelect={onSelect}
    onTermChange={onTermChange}
    // eslint-disable-next-line react-hooks/rules-of-hooks -- a stable hook, called once per render
    useSuggestions={(term) => useClientSuggestions(term, clientLocnCode)}
    itemToString={clientLabel}
    searchingDescription="Searching clients"
    helperText={helperText ?? `Name, city or client # (min. ${MIN_CLIENT_TERM_LENGTH})`}
    placeholder={placeholder ?? 'Search for a client'}
    disabled={disabled}
    invalid={invalid}
    invalidText={invalidText}
  />
);

export default ClientCombo;
