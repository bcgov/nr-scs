import type { FC, ReactNode } from 'react';

import FormSelect from '@/components/core/FormSelect';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { DEFAULT_SELECT_PLACEHOLDER, retiredOrgUnitText } from '@/utils/selectOptions';

interface Props {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  hideLabel?: boolean;
  labelText?: ReactNode;
  invalid?: boolean;
  invalidText?: string;
  disabled?: boolean;
  useApi?: boolean;
  /**
   * Text of the blank option. Forms keep the default "Select…" (blank = not chosen yet); search
   * filters pass "Any district" (nr-cbr's wording: a blank filter means no filter).
   */
  placeholder?: string;
  /** @deprecated Use `placeholder`. */
  emptyText?: string;
  /**
   * The record's org unit name, for a value no longer in the list: it shows as
   * "{name} (no longer available)". An "OBSOLETE - " prefix is dropped. The current-districts view
   * (and the region/district roll-up) omit expired units, so the caller supplies the name — e.g. the
   * record's own `orgUnitName`. Without it the option shows the org unit number.
   */
  retiredText?: string | null;
}

/**
 * Reg / Dist: the current districts (`/region-district-lov`, scs_reg_dist_lov_vw — legacy's
 * ScsRegDistDropList), on `FormSelect`. A record held against a retired org unit (an obsolete region)
 * shows it as "(no longer available)" with a warning rather than a blank; validate on save with
 * `useCurrentDistricts()` + `selectFieldError`.
 */
const DistrictSelect: FC<Props> = ({
  id = 'district',
  value,
  onChange,
  hideLabel = true,
  labelText = '',
  invalid,
  invalidText,
  disabled = false,
  useApi = true,
  placeholder,
  emptyText,
  retiredText,
}) => {
  const { options, isLoading, ready } = useCurrentDistricts({ enabled: useApi });

  return (
    <FormSelect
      id={id}
      value={value}
      onChange={onChange}
      options={options}
      placeholder={placeholder ?? emptyText ?? DEFAULT_SELECT_PLACEHOLDER}
      retiredText={retiredOrgUnitText(retiredText)}
      optionsReady={ready}
      labelText={labelText}
      hideLabel={hideLabel}
      invalid={invalid}
      invalidText={invalidText}
      disabled={disabled || (useApi && isLoading)}
    />
  );
};

export default DistrictSelect;
