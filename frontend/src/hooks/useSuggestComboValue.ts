import { useEffect, useState } from 'react';

type Sync = {
  /** The caller's value as last passed in. */
  prop: string;
  /** The value last sent to, or set by, the caller. */
  value: string;
  /** What the combo shows as picked: a suggestion's label, the caller's value as given, or ''. */
  label: string;
  /** Bumped to remount the combo, so Carbon's input shows `label` again. */
  key: number;
  /** Focus the remounted combo (a pick that clears the field, so typing can carry on). */
  focus: boolean;
};

const normalise = (value: string) => value.trim().toUpperCase();

/** What separates the parts of a suggestion's label; the number comes first ("6SL · BARRETT · …"). */
const LABEL_SEPARATOR = ' · ';

/**
 * The number at the head of a suggestion's label, or null for text that is not one. Tabbing out of
 * the field while a suggestion is highlighted makes Carbon put that suggestion's label in the input
 * and report it as typed text, not as a pick; the field then holds that suggestion's number.
 */
const valueFromLabel = (text: string): string | null =>
  text.includes(LABEL_SEPARATOR) ? text.split(LABEL_SEPARATOR)[0].trim() : null;

type Options<T> = {
  id: string;
  /** The field's value: a licence # or site #, as the plain box held it. */
  value: string;
  onChange: (value: string) => void;
  /** The value a picked suggestion fills in. */
  valueOf: (item: T) => string;
  /** How a picked suggestion reads in the field. */
  labelOf: (item: T) => string;
  /** A suggestion was picked. */
  onPick?: (item: T) => void;
  /** Empty the field after a pick (a picker that adds the pick to a list). */
  clearOnSelect?: boolean;
};

/**
 * Adapts {@link SuggestCombo} (which hands back picked items and raw text) to a plain string value,
 * so a combo can stand in for a text box whose value the form already holds.
 *
 * <ul>
 *   <li>Typing sends the raw text as the value, as the text box did, so a number typed in full works
 *       without picking.</li>
 *   <li>A pick sends the item's value and shows its label.</li>
 *   <li>A value the caller sets itself (a pre-filled number, a reset to '') is shown as given.</li>
 *   <li>Carbon also reports custom text through its selection change (on blur, as a string; on Enter
 *       and on clear, as null): a string other than the shown label is taken as typed text, and null
 *       clears the value.</li>
 *   <li>A suggestion's label arriving as typed text (Tab out with a suggestion highlighted) fills
 *       that suggestion's number, as a pick would.</li>
 * </ul>
 */
export const useSuggestComboValue = <T,>({
  id,
  value,
  onChange,
  valueOf,
  labelOf,
  onPick,
  clearOnSelect = false,
}: Options<T>) => {
  const [sync, setSync] = useState<Sync>({ prop: value, value, label: value, key: 0, focus: false });

  // A value the caller set itself, not the one this field sent (a reset, a pre-fill): show it,
  // remounting so Carbon's input follows. Case and surrounding spaces aside, so a caller that
  // upper-cases what is typed does not interrupt the typing.
  if (value !== sync.prop) {
    setSync(
      normalise(value) === normalise(sync.value)
        ? { ...sync, prop: value }
        : { prop: value, value, label: value, key: sync.key + 1, focus: false },
    );
  }

  useEffect(() => {
    if (sync.focus) {
      document.getElementById(id)?.focus();
    }
  }, [id, sync.key, sync.focus]);

  const send = (next: string, label: string) => {
    setSync((prev) => ({ ...prev, value: next, label }));
    onChange(next);
  };

  const onSelect = (item: T | string | null) => {
    if (typeof item === 'string') {
      if (item !== sync.label) {
        send(item, '');
      }
      return;
    }
    if (!item) {
      send('', '');
      return;
    }
    if (clearOnSelect) {
      setSync((prev) => ({ ...prev, value: '', label: '', key: prev.key + 1, focus: true }));
      onChange('');
      onPick?.(item);
      return;
    }
    send(valueOf(item), labelOf(item));
    onPick?.(item);
  };

  return {
    /** Remount key for the combo. */
    key: sync.key,
    selectedLabel: sync.label,
    onSelect,
    onTermChange: (term: string) => {
      const labelled = valueFromLabel(term);
      if (labelled === null) {
        send(term, '');
      } else {
        send(labelled, term);
      }
    },
  };
};
