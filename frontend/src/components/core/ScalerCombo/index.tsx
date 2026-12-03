import { type FC, type ReactNode } from 'react';

import SuggestCombo from '@/components/core/SuggestCombo';
import { useScalerSuggestions } from '@/hooks/useScalerSuggestions';
import { useSuggestComboValue } from '@/hooks/useSuggestComboValue';
import { type Scaler } from '@/services/scalers.service';
import { scalerLabel } from '@/utils/suggestLabels';

type Props = {
  id: string;
  titleText: ReactNode;
  /** The scaler licence #, as the plain box held it: a pick fills it, typing sets it as typed. */
  value: string;
  onChange: (value: string) => void;
  /** A scaler was picked from the suggestions. */
  onPick?: (scaler: Scaler) => void;
  disabled?: boolean;
  readOnly?: boolean;
  helperText?: string;
  placeholder?: string;
  invalid?: boolean;
  invalidText?: string;
};

/**
 * Type-ahead picker for a scaler licence # (as the client picker, {@link ClientCombo}): type part of
 * a licence # or a scaler's last or first name, and pick. Replaces the box plus a Search button that
 * opened the whole Scaler search in a dialog. A licence # typed in full still works without picking.
 */
const ScalerCombo: FC<Props> = ({
  id,
  titleText,
  value,
  onChange,
  onPick,
  disabled,
  readOnly,
  helperText,
  placeholder,
  invalid,
  invalidText,
}) => {
  const combo = useSuggestComboValue<Scaler>({
    id,
    value,
    onChange,
    onPick,
    valueOf: (scaler) => scaler.scalerLicenceNo?.trim() ?? '',
    labelOf: scalerLabel,
  });

  return (
    <SuggestCombo<Scaler>
      key={combo.key}
      id={id}
      className="scaler-combo"
      titleText={titleText}
      selectedLabel={combo.selectedLabel}
      onSelect={combo.onSelect}
      onTermChange={combo.onTermChange}
      useSuggestions={useScalerSuggestions}
      itemToString={scalerLabel}
      searchingDescription="Searching scalers"
      helperText={helperText ?? 'Licence #, last name or first name'}
      placeholder={placeholder ?? 'Search for a scaler'}
      disabled={disabled}
      readOnly={readOnly}
      invalid={invalid}
      invalidText={invalidText}
    />
  );
};

export default ScalerCombo;
