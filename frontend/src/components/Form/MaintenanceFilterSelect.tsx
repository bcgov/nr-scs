import { Select, SelectItem } from '@carbon/react';

type Option = { value: string; text: string };

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Options below the "All" entry, already flattened to value/text by the caller. */
  options: Option[];
  /**
   * Value carried by the "All" entry. Most maintenance screens send the literal `ALL`; Templates
   * sends an empty string, which its search treats as "no filter".
   */
  allValue?: string;
  labelText?: string;
};

/**
 * The single-select filter above a maintenance list. Every maintenance screen renders the same
 * Select whose first entry is "All", so the markup lives here and the callers supply only their
 * options. It sits in the list card's `record-card__toolbar` (MaintenanceListPage), which gives it a
 * filter's width.
 */
const MaintenanceFilterSelect = ({
  id,
  value,
  onChange,
  options,
  allValue = 'ALL',
  labelText = 'Filter',
}: Props) => (
  <Select
    id={id}
    labelText={labelText}
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    <SelectItem value={allValue} text="All" />
    {options.map((option) => (
      <SelectItem key={option.value} value={option.value} text={option.text} />
    ))}
  </Select>
);

export default MaintenanceFilterSelect;
