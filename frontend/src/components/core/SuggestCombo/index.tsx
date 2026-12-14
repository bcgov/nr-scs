import { ComboBox, Loading } from '@carbon/react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import './index.scss';

const MENU_MAX_PX = 640;
const EDGE_GAP_PX = 16;

export type SuggestComboProps<T> = {
  id: string;
  titleText: ReactNode;
  /**
   * The label of the picked item, or '' when nothing is picked. Owned by the caller: Carbon needs a
   * selected item to render a label, and the picked suggestion is rarely still in the list by then.
   */
  selectedLabel: string;
  /** A suggestion was picked, or the selection was cleared. */
  onSelect: (item: T | null) => void;
  /**
   * The raw text in the field, on every keystroke. Only a pick yields an item, so the caller uses this
   * for text that matches no suggestion (a licence or site number typed in full).
   */
  onTermChange?: (term: string) => void;
  /**
   * The suggestions for what is typed: the caller's hook (debounced, keeping the previous list while
   * the next loads). Given '' while the field shows the picked item, so a pick does not search again.
   */
  useSuggestions: (term: string) => { data?: T[]; isFetching: boolean };
  /** How a suggestion reads in the list and in the field once picked. */
  itemToString: (item: T) => string;
  /** What is being searched, for the spinner's label ("Searching scalers"). */
  searchingDescription: string;
  helperText?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  invalid?: boolean;
  invalidText?: string;
  /** Extra class on the combo box (e.g. `client-combo`). */
  className?: string;
};

/**
 * A type-ahead picker, as nr-cbr's client picker: type part of a number or a name, pick from the
 * suggestions — in place of a box and a "Search" button opening a search dialog. Each kind of record
 * has a thin wrapper (ClientCombo, ScalerCombo, ScaleSiteCombo…) that supplies its suggestions hook and
 * its label.
 *
 * <p>The suggestion list opens wider than the field when a suggestion needs it, and leftward from the
 * field's right edge when there is no room to its right. Text that matches no suggestion is still
 * reported (`onTermChange`), so a value typed in full keeps working as it did in the plain box.
 */
const SuggestCombo = <T,>({
  id,
  titleText,
  selectedLabel,
  onSelect,
  onTermChange,
  useSuggestions,
  itemToString,
  searchingDescription,
  helperText,
  placeholder,
  disabled,
  readOnly,
  invalid,
  invalidText,
  className,
}: SuggestComboProps<T>) => {
  const [term, setTerm] = useState(selectedLabel);

  /**
   * The label of the suggestion just picked, so the input change Carbon fires on a pick can be told
   * apart from the user typing that same text. Carbon raises both onChange and onInputChange on a
   * pick, in no promised order; either way the result is the same.
   */
  const justPicked = useRef('');

  const searchTerm = term.trim() === selectedLabel.trim() ? '' : term;
  const { data: items = [], isFetching } = useSuggestions(searchTerm);

  // In a right-hand column there is no room for the wider list, so it opens leftward instead.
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

  const classes = ['suggest-combo', menuEnd ? 'suggest-combo--menu-end' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <ComboBox
      autoComplete="off"
      id={id}
      data-testid={id}
      className={classes}
      disabled={disabled}
      readOnly={readOnly}
      allowCustomValue
      titleText={
        <span className="suggest-combo__label">
          {titleText}
          {isFetching && (
            <Loading
              small
              withOverlay={false}
              description={searchingDescription}
              className="suggest-combo__spinner"
            />
          )}
        </span>
      }
      helperText={helperText}
      placeholder={placeholder}
      invalid={invalid}
      invalidText={invalidText}
      items={items}
      itemToString={(item: T | null) => {
        if (!item) {
          return '';
        }
        // The stand-in for the picked item (below) reads as the caller's label for it.
        const standIn = (item as { __label?: string }).__label;
        return standIn ?? itemToString(item);
      }}
      selectedItem={selectedLabel ? ({ __label: selectedLabel } as unknown as T) : null}
      onInputChange={(next: string = '') => {
        setTerm(next);
        // Carbon echoes a pick's label back as input; that is the pick, not typing. With nothing
        // picked the marker is '' — and emptying the field must still be reported, or text typed and
        // then cleared would stay the caller's criterion.
        if (justPicked.current !== '' && next === justPicked.current) {
          return;
        }
        justPicked.current = '';
        onTermChange?.(next);
      }}
      onChange={({ selectedItem }: { selectedItem?: T | string | null }) => {
        // With custom values allowed, Carbon reports the typed text as the "selection" when the field
        // loses focus. That is not a pick: it is the text, so it goes where typed text goes — otherwise
        // a client # typed in full would be read as a pick with no client and the field cleared.
        if (typeof selectedItem === 'string') {
          justPicked.current = '';
          setTerm(selectedItem);
          onTermChange?.(selectedItem);
          return;
        }
        justPicked.current = selectedItem ? itemToString(selectedItem) : '';
        setTerm(justPicked.current);
        onSelect(selectedItem ?? null);
      }}
    />
  );
};

export default SuggestCombo;
