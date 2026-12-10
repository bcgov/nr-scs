/**
 * Shared rules for coded dropdowns (`components/core/FormSelect`, `DistrictSelect`): what counts as a
 * current option, how a value that is no longer offered is labelled, and the save-time message.
 */

/** One `<option>` of a coded select. */
export interface SelectOption {
  value: string;
  text: string;
}

/** The blank option's text in a form: blank means "not chosen yet". Search filters pass their own. */
export const DEFAULT_SELECT_PLACEHOLDER = 'Select…';

/** Shown under a select whose value is no longer one of its options. */
export const RETIRED_HELPER_TEXT = 'No longer available. Choose a current value.';

/** True when `value` is one of `options` (exact, after trimming). Blank is never current. */
export const isCurrentOption = (
  value: string | null | undefined,
  options: readonly Pick<SelectOption, 'value'>[],
): boolean => {
  const wanted = (value ?? '').trim();
  return wanted !== '' && options.some((option) => option.value === wanted);
};

/** True when a non-blank `value` is not among `options`: the record holds a retired value. */
export const isRetiredValue = (
  value: string | null | undefined,
  options: readonly Pick<SelectOption, 'value'>[],
): boolean => (value ?? '').trim() !== '' && !isCurrentOption(value, options);

/** The disabled option's label for a retired value: "{retiredText ?? value} (no longer available)". */
export const retiredOptionText = (value: string, retiredText?: string | null): string =>
  `${retiredText?.trim() || value} (no longer available)`;

/**
 * An org unit's name as a retired option shows it: ORG_UNIT renames an expired unit
 * "OBSOLETE - Southern Interior Forest Region"; the "(no longer available)" suffix already says so.
 */
export const retiredOrgUnitText = (name: string | null | undefined): string | undefined => {
  const trimmed = (name ?? '').trim().replace(/^OBSOLETE\s*-\s*/i, '');
  return trimmed || undefined;
};

export interface SelectFieldErrorOptions {
  /** The field's label, as the form shows it: "Reg / Dist". */
  label: string;
  /** The noun in "Choose a current …"; defaults to the label lower-cased ("district" reads better). */
  noun?: string;
  /** False when the field is optional right now: blank then passes. Default true. */
  required?: boolean;
}

/**
 * Save-time check for a coded select. Blank fails "{label} is required." (when required); a value not
 * among `currentOptions` fails "{label} is no longer available. Choose a current {noun}.". Pass
 * `currentOptions` as `undefined` while the list is loading or failed to load: the currency check is
 * then skipped (the server's ReferenceDataValidator still runs) rather than refusing every value.
 */
export const selectFieldError = (
  value: string | null | undefined,
  currentOptions: readonly Pick<SelectOption, 'value'>[] | undefined,
  { label, noun, required = true }: SelectFieldErrorOptions,
): string | null => {
  if ((value ?? '').trim() === '') {
    return required ? `${label} is required.` : null;
  }
  if (currentOptions && !isCurrentOption(value, currentOptions)) {
    return `${label} is no longer available. Choose a current ${noun ?? label.toLowerCase()}.`;
  }
  return null;
};
