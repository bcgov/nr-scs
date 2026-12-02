import { ComboBox, Loading } from '@carbon/react';
import { useLayoutEffect, useRef, useState, type FC, type ReactNode } from 'react';

import { useClientSuggestions } from '@/hooks/useClientSuggestions';
import { type Client } from '@/services/clients.service';
import { MIN_CLIENT_TERM_LENGTH, clientLabel } from '@/utils/clientSearch';

import './index.scss';

/** The list's widest (index.scss: 40rem), and the gap kept from the window edge. */
const MENU_MAX_PX = 640;
const EDGE_GAP_PX = 16;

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
}) => {
  const [term, setTerm] = useState(selectedLabel);

  /**
   * The label of the suggestion just picked, so the input change Carbon fires on a pick can be told
   * apart from the user typing that same text. Carbon raises both onChange and onInputChange on a
   * pick, in no promised order; either way the result is the same.
   */
  const justPicked = useRef('');

  const searchTerm = term.trim() === selectedLabel.trim() ? '' : term;
  const { data: items = [], isFetching } = useClientSuggestions(searchTerm, clientLocnCode);

  // The suggestion list opens wider than the field (index.scss). In a right-hand column there is no
  // room for that, so it opens leftward instead, from the field's right edge, rather than off-screen.
  const [menuEnd, setMenuEnd] = useState(false);
  useLayoutEffect(() => {
    const measure = () => {
      const field = document.getElementById(id);
      if (!field) {
        return;
      }
      const rect = field.getBoundingClientRect();
      const menuMax = Math.min(MENU_MAX_PX, window.innerWidth * 0.9);
      setMenuEnd(rect.left + menuMax > window.innerWidth - EDGE_GAP_PX && rect.right - menuMax >= 0);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [id, items]);

  return (
    <ComboBox
      autoComplete="off"
      id={id}
      data-testid={id}
      className={menuEnd ? 'client-combo client-combo--menu-end' : 'client-combo'}
      disabled={disabled}
      allowCustomValue
      titleText={
        <span className="client-combo__label">
          {titleText}
          {isFetching && (
            <Loading
              small
              withOverlay={false}
              description="Searching clients"
              className="client-combo__spinner"
            />
          )}
        </span>
      }
      helperText={helperText ?? `Name, city or client # (min. ${MIN_CLIENT_TERM_LENGTH})`}
      placeholder={placeholder ?? 'Search for a client'}
      invalid={invalid}
      invalidText={invalidText}
      items={items}
      itemToString={(item: Client | null) => (item ? clientLabel(item) : '')}
      selectedItem={selectedLabel ? ({ companyName: selectedLabel } as Client) : null}
      onInputChange={(value: string) => {
        const next = value ?? '';
        setTerm(next);
        if (next === justPicked.current) {
          return;
        }
        justPicked.current = '';
        onTermChange?.(next);
      }}
      onChange={({ selectedItem }: { selectedItem?: Client | null }) => {
        justPicked.current = selectedItem ? clientLabel(selectedItem) : '';
        setTerm(justPicked.current);
        onSelect(selectedItem ?? null);
      }}
    />
  );
};

export default ClientCombo;
