import { type FC, type ReactNode } from 'react';

import SuggestCombo from '@/components/core/SuggestCombo';
import { useScaleSiteSuggestions } from '@/hooks/useScaleSiteSuggestions';
import { useSuggestComboValue } from '@/hooks/useSuggestComboValue';
import { type ScaleSiteSearchResult } from '@/services/scaleSites.service';
import { scaleSiteLabel } from '@/utils/suggestLabels';

type Props = {
  id: string;
  titleText: ReactNode;
  /** The scale site #, as the plain box held it: a pick fills it, typing sets it as typed. */
  value: string;
  onChange: (value: string) => void;
  /** A scale site was picked from the suggestions. */
  onPick?: (site: ScaleSiteSearchResult) => void;
  /**
   * Empty the field after a pick, for a picker that adds the picked site to a list (the Scale Sites
   * section): `onPick` takes the site, and the field is ready for the next.
   */
  clearOnSelect?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  helperText?: string;
  placeholder?: string;
  invalid?: boolean;
  invalidText?: string;
};

/**
 * Type-ahead picker for a scale site # (as the client picker, {@link ClientCombo}): type part of a
 * site # or a site name, and pick. Replaces the box plus a Search button that opened the whole Scale
 * Site search in a dialog. A site # typed in full still works without picking.
 */
const ScaleSiteCombo: FC<Props> = ({
  id,
  titleText,
  value,
  onChange,
  onPick,
  clearOnSelect,
  disabled,
  readOnly,
  helperText,
  placeholder,
  invalid,
  invalidText,
}) => {
  const combo = useSuggestComboValue<ScaleSiteSearchResult>({
    id,
    value,
    onChange,
    onPick,
    clearOnSelect,
    valueOf: (site) => site.scaleSiteIdNmbr?.trim() ?? '',
    labelOf: scaleSiteLabel,
  });

  return (
    <SuggestCombo<ScaleSiteSearchResult>
      key={combo.key}
      id={id}
      className="scale-site-combo"
      titleText={titleText}
      selectedLabel={combo.selectedLabel}
      onSelect={combo.onSelect}
      onTermChange={combo.onTermChange}
      useSuggestions={useScaleSiteSuggestions}
      itemToString={scaleSiteLabel}
      searchingDescription="Searching scale sites"
      helperText={helperText ?? 'Site # or site name'}
      placeholder={placeholder ?? 'Search for a scale site'}
      disabled={disabled}
      readOnly={readOnly}
      invalid={invalid}
      invalidText={invalidText}
    />
  );
};

export default ScaleSiteCombo;
