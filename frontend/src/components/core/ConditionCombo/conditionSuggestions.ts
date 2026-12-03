import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';

/** The most suggestions listed at once; typing more narrows the list. */
export const MAX_CONDITION_SUGGESTIONS = 50;

/** How a condition reads in the suggestion list: its number, then its title. */
export const conditionLabel = (condition: ScaleAuthCondition): string =>
  [condition.scaleAuthConditionId, condition.scaleAuthConditionTitle]
    .filter((part) => part != null && part !== '')
    .join(' · ');

/**
 * The conditions matching a term, from the full list of the class's active conditions: the number or
 * the title contains the term (any case), leaving out the conditions already added. An exact number
 * comes first, then numbers starting with the term, then the rest in number order — so typing a whole
 * condition number puts that condition at the top (Enter picks it).
 */
export const filterConditionSuggestions = (
  options: ScaleAuthCondition[] | null | undefined,
  term: string,
  excludeIds: ReadonlyArray<number | null | undefined> = [],
): ScaleAuthCondition[] => {
  const needle = term.trim().toLowerCase();
  if (!needle || !options) {
    return [];
  }
  const excluded = new Set(excludeIds.filter((id): id is number => id != null));
  const rank = (condition: ScaleAuthCondition): number => {
    const id = String(condition.scaleAuthConditionId ?? '');
    if (id === needle) {
      return 0;
    }
    return id.startsWith(needle) ? 1 : 2;
  };
  return options
    .filter(
      (condition) => condition.scaleAuthConditionId != null && !excluded.has(condition.scaleAuthConditionId),
    )
    .filter(
      (condition) =>
        String(condition.scaleAuthConditionId).includes(needle) ||
        (condition.scaleAuthConditionTitle ?? '').toLowerCase().includes(needle),
    )
    .sort((a, b) => rank(a) - rank(b) || (a.scaleAuthConditionId ?? 0) - (b.scaleAuthConditionId ?? 0))
    .slice(0, MAX_CONDITION_SUGGESTIONS);
};
