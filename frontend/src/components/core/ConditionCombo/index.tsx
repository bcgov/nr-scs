import { useMemo, type FC, type ReactNode } from 'react';

import SuggestCombo from '@/components/core/SuggestCombo';

import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';

import { conditionLabel, filterConditionSuggestions } from './conditionSuggestions';

/** The suggestions for a term, filtered from the already-loaded list (nothing is fetched per keystroke). */
const useConditionSuggestions = (
  options: ScaleAuthCondition[] | null,
  term: string,
  excludeIds: ReadonlyArray<number | null | undefined>,
  loading: boolean,
) => {
  const data = useMemo(
    () => filterConditionSuggestions(options, term, excludeIds),
    [options, term, excludeIds],
  );
  return { data, isFetching: loading && term.trim() !== '' };
};

type Props = {
  id: string;
  titleText: ReactNode;
  /**
   * The class's active conditions to suggest from, or null until they are loaded. The host loads
   * them (once, on the first keystroke — see `onTermChange`); the list is small, so it is filtered here.
   */
  options: ScaleAuthCondition[] | null;
  /** The list is loading: shows the spinner by the label. */
  loading?: boolean;
  /** The conditions already added, left out of the suggestions. */
  excludeIds: ReadonlyArray<number | null | undefined>;
  /** A suggestion was picked. */
  onPick: (condition: ScaleAuthCondition) => void;
  /** The raw text in the field, on every keystroke (a condition number typed in full, for Add). */
  onTermChange?: (term: string) => void;
  placeholder?: string;
  disabled?: boolean;
};

/**
 * Type-ahead picker for an authorization condition, on {@link SuggestCombo}: type part of a condition
 * number or title, pick, and the host adds it to its list. Replaces the "Search" button that opened a
 * "Find a condition" dialog listing every condition of the class, to click one.
 *
 * <p>Nothing stays picked: the host adds the condition and clears the field (it remounts this), so the
 * caller passes no selected label.
 */
const ConditionCombo: FC<Props> = ({
  id,
  titleText,
  options,
  loading = false,
  excludeIds,
  onPick,
  onTermChange,
  placeholder,
  disabled,
}) => (
  <SuggestCombo<ScaleAuthCondition>
    id={id}
    className="condition-combo"
    titleText={titleText}
    selectedLabel=""
    onSelect={(condition) => {
      // Carbon commits text that matches no suggestion as a plain string (on blur); only a real pick
      // is a condition. Typed text reaches the host through onTermChange instead.
      if (condition && typeof condition === 'object' && condition.scaleAuthConditionId != null) {
        onPick(condition);
      }
    }}
    onTermChange={(term) => {
      // Tabbing away from a highlighted suggestion writes its label into the field (Carbon reports it
      // as typed text, not a pick); text that reads exactly as a suggestion is that suggestion.
      const match = term ? options?.find((condition) => conditionLabel(condition) === term) : undefined;
      if (match && !excludeIds.includes(match.scaleAuthConditionId)) {
        onPick(match);
        return;
      }
      onTermChange?.(term);
    }}
    // eslint-disable-next-line react-hooks/rules-of-hooks -- a stable hook, called once per render
    useSuggestions={(term) => useConditionSuggestions(options, term, excludeIds, loading)}
    itemToString={(condition) => (typeof condition === 'string' ? condition : conditionLabel(condition))}
    searchingDescription="Loading conditions"
    placeholder={placeholder ?? 'Condition # or title'}
    disabled={disabled}
  />
);

export default ConditionCombo;
