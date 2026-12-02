import type { FC } from 'react';

import { SortHeaderCell } from '@/components/core/SortableHeader';
import { describeSingleClick } from '@/utils/headerSort';

import type { SortDirectionType } from '@/components/Form/TableResource/types';

type SortableTableHeaderProps = {
  /** Visible column label. */
  label: string;
  /** Field key this column sorts by; passed back to `onSort` and compared against `activeSortKey`. */
  sortKeyName: string;
  /** Currently-sorted key (from `useSortableTable`), or null when unsorted. */
  activeSortKey: string | null;
  /** Active sort direction (from `useSortableTable`). */
  sortDirection: SortDirectionType;
  /** Cycle handler (from `useSortableTable`): ASC → DESC → NONE. */
  onSort: (key: string) => void;
  className?: string;
};

/**
 * Click-sortable header cell for the hand-rolled Carbon `<Table>` record-view tabs, drawn as Carbon's
 * (and nr-cbr's) sortable headers — arrows, `aria-sort` — as `TableResource`'s are. Legacy parity: every column
 * in these lists was click-sortable via `sorttable.js`; this drives the same via `useSortableTable`.
 * Wrap it in a `<TableRow>` inside `<TableHead>` alongside the other `<TableHeader>` cells.
 */
const SortableTableHeader: FC<SortableTableHeaderProps> = ({
  label,
  sortKeyName,
  activeSortKey,
  sortDirection,
  onSort,
  className,
}) => {
  const direction = activeSortKey === sortKeyName ? sortDirection : 'NONE';
  return (
    <SortHeaderCell
      label={label}
      direction={direction}
      description={describeSingleClick(label, direction)}
      onClick={() => onSort(sortKeyName)}
      className={className}
    />
  );
};

export default SortableTableHeader;
