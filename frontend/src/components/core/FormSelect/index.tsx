import { Select, SelectItem } from '@carbon/react';
import type { ChangeEvent, ComponentProps, FC, ReactNode } from 'react';

import {
  DEFAULT_SELECT_PLACEHOLDER,
  RETIRED_HELPER_TEXT,
  isRetiredValue,
  retiredOptionText,
  type SelectOption,
} from '@/utils/selectOptions';

type CarbonSelectProps = ComponentProps<typeof Select>;

export type FormSelectProps = Omit<CarbonSelectProps, 'children' | 'onChange' | 'value' | 'placeholder'> & {
  id: string;
  labelText: ReactNode;
  /** The current choices. A value not among them is shown as retired (see `retiredText`). */
  options: readonly SelectOption[];
  value: string;
  /** Called with the chosen option's value ('' for the blank option). */
  onChange: (value: string) => void;
  /**
   * The blank option's text. Forms keep the default "Select…" (blank = not chosen yet); search
   * filters pass their own ("Any district", "All"). `null` renders no blank option at all.
   */
  placeholder?: string | null;
  /** The retired value's name, for its "{name} (no longer available)" option; the raw value otherwise. */
  retiredText?: string | null;
  /** Shown (as Carbon `warnText`) under a retired value. Default "No longer available. Choose a current value." */
  retiredHelperText?: ReactNode;
  /**
   * False while `options` is still loading: a value not yet among them is then shown plainly, not as
   * retired, so a record does not flash "(no longer available)". Default true.
   */
  optionsReady?: boolean;
};

/**
 * The app's coded dropdown: a thin Carbon `Select` that draws a "Select…" blank option and keeps a
 * record's retired value visible. When `value` is set but no longer among `options` (an expired code,
 * an obsolete org unit), it is shown as a disabled, selected "{retiredText ?? value} (no longer
 * available)" option with a warning under the field, instead of the select falling back to a blank
 * that looks like missing data. The user then picks a current value; validate on save with
 * `selectFieldError` / `isCurrentOption` (utils/selectOptions).
 */
const FormSelect: FC<FormSelectProps> = ({
  id,
  options,
  value,
  onChange,
  placeholder = DEFAULT_SELECT_PLACEHOLDER,
  retiredText,
  retiredHelperText = RETIRED_HELPER_TEXT,
  optionsReady = true,
  invalid,
  warn,
  warnText,
  ...rest
}) => {
  const outside = isRetiredValue(value, options);
  const retired = outside && optionsReady;

  return (
    <Select
      {...rest}
      id={id}
      value={value ?? ''}
      onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value)}
      invalid={invalid}
      warn={!invalid && (warn || retired)}
      warnText={retired ? retiredHelperText : warnText}
    >
      {placeholder !== null ? <SelectItem value="" text={placeholder} /> : null}
      {outside ? (
        <SelectItem
          value={value}
          text={retired ? retiredOptionText(value, retiredText) : (retiredText?.trim() || value)}
          disabled={retired}
          data-retired={retired ? 'true' : undefined}
        />
      ) : null}
      {options.map((option) => (
        <SelectItem key={option.value} value={option.value} text={option.text} />
      ))}
    </Select>
  );
};

export default FormSelect;
