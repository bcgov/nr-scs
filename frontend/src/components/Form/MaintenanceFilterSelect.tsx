import FormSelect from '@/components/core/FormSelect';
import type { SelectOption } from '@/utils/selectOptions';

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Options below the "All" entry, already flattened to value/text by the caller. */
  options: SelectOption[];
  /**
   * Value carried by the "All" entry. Most maintenance screens send the literal `ALL`; Templates
   * sends an empty string, which its search treats as "no filter".
   */
  allValue?: string;
  labelText?: string;
};

/**
 * The single-select filter above a maintenance list. Every maintenance screen renders the same
 * select whose first entry is "All" (a filter's wording: nothing filtered), so the markup lives here
 * and the callers supply only their options. It is a `FormSelect` with the "All" entry as its first
 * option rather than a "Select…" placeholder. It sits in the list card's `record-card__toolbar`
 * (MaintenanceListPage), which gives it a filter's width.
 */
const MaintenanceFilterSelect = ({
  id,
  value,
  onChange,
  options,
  allValue = 'ALL',
  labelText = 'Filter',
}: Props) => (
  <FormSelect
    id={id}
    labelText={labelText}
    value={value}
    onChange={onChange}
    placeholder={null}
    options={[{ value: allValue, text: 'All' }, ...options.filter((option) => option.value !== allValue)]}
  />
);

export default MaintenanceFilterSelect;
