import { ArrowUp, ArrowsVertical, Close } from '@carbon/icons-react';
import { Button, TableHeader } from '@carbon/react';
import { useId, type ReactNode } from 'react';

import type { SortOrder } from '@/utils/headerSort';

import { directionOf, nextSort, positionOf } from '@/utils/headerSort';

import './index.scss';

type Props<Column extends string> = {
  'column': Column;
  /** The columns the table is sorted by, first deciding; empty for its default order. */
  'sort': SortOrder<Column>;
  /** Absent where the table is shown without sorting: a plain header then. */
  'onSortChange'?: (next: SortOrder<Column>) => void;
  /** The header's text — plain, as it also names the column in the sort button's description. */
  'children': string;
  'className'?: string;
  'data-testid'?: string;
};

/**
 * A table header that sorts — every sortable table's, so they all sort the same way.
 *
 * <p>A click adds this column to the columns already sorted, to break their ties, or turns or takes
 * it out when it is sorted already (see `nextSort`). Sorted by more than one, only the arrows show
 * on screen; a screen reader also hears each sorted header's place in the order.
 */
/**
 * What the next click on a header does, for a screen reader. Carbon's own wording, but from the
 * text: Carbon writes the header's children into it, which turns anything beside the text into
 * "false" or "[object Object]". And a click on an unsorted header adds it once something else is
 * sorted.
 */
const describeClick = <Column extends string>(
  sort: SortOrder<Column>,
  label: string,
  direction: 'ASC' | 'DESC' | 'NONE',
): string => {
  if (direction === 'ASC') {return `Click to sort rows by ${label} header in descending order`;}
  if (direction === 'DESC') {return `Click to unsort rows by ${label} header`;}
  if (sort.length > 0) {return `Click to add the ${label} header to the sort, in ascending order`;}
  return `Click to sort rows by ${label} header in ascending order`;
};

/** The header's `aria-sort` for each direction. */
const ARIA_SORT = { ASC: 'ascending', DESC: 'descending', NONE: 'none' } as const;

type SortHeaderCellProps = {
  /** The column's name: the header's accessible name, exactly. */
  'label': string;
  /** This column's direction: `NONE` when the table is not sorted by it. */
  'direction': 'ASC' | 'DESC' | 'NONE';
  /** What the next click does, for a screen reader (Carbon's description below the header). */
  'description': string;
  'onClick': () => void;
  /** Read out after the label, e.g. ", sort 2 of 3" when several columns are sorted. */
  'extra'?: ReactNode;
  /** On the `<th>`, as a plain `TableHeader`'s `className` is (TableResource's per-column classes). */
  'className'?: string;
  /** On the button, as Carbon puts a sortable header's props. */
  'data-testid'?: string;
};

/**
 * One sortable header, drawn exactly as Carbon's sortable `TableHeader` (its classes, its arrows,
 * `aria-sort`) — but named by its label alone. Carbon writes its "Click to sort rows by …"
 * description inside the `<th>`, which makes it part of the column header's accessible name. Here it
 * is `aria-hidden`, so the name is the column's own and `getByRole('columnheader', { name })` still
 * finds it, while the button still carries the description (`aria-describedby`). Its text is still in
 * the cell's `textContent`: read a header's label from `.cds--table-header-label`.
 */
export const SortHeaderCell = ({
  label,
  direction,
  description,
  onClick,
  extra,
  className,
  'data-testid': testId,
}: SortHeaderCellProps) => {
  const descriptionId = useId();
  const active = direction !== 'NONE';
  const ariaSort = ARIA_SORT[direction];
  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={['cds--table-sort__header', className].filter(Boolean).join(' ')}
    >
      {/* aria-hidden keeps it out of the header's accessible name (computed from content); the
          button still reads it, as aria-describedby follows hidden text. */}
      <div className="cds--table-sort__description" id={descriptionId} aria-hidden="true">
        {description}
      </div>
      <button
        type="button"
        aria-describedby={descriptionId}
        className={[
          'cds--table-sort',
          active ? 'cds--table-sort--active' : '',
          direction === 'DESC' ? 'cds--table-sort--descending' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={onClick}
        data-testid={testId}
      >
        <span className="cds--table-sort__flex">
          <div className="cds--table-header-label">
            {label}
            {extra}
          </div>
          <ArrowUp size={20} className="cds--table-sort__icon" />
          <ArrowsVertical size={20} className="cds--table-sort__icon-unsorted" />
        </span>
      </button>
    </th>
  );
};

const SortableHeader = <Column extends string>({
  column,
  sort,
  onSortChange,
  children,
  className,
  'data-testid': testId,
}: Props<Column>) => {
  const position = positionOf(sort, column);
  const direction = directionOf(sort, column);
  if (!onSortChange) {
    return (
      <TableHeader className={className} data-testid={testId}>
        {children}
      </TableHeader>
    );
  }
  return (
    <SortHeaderCell
      label={children}
      direction={direction}
      description={describeClick(sort, children, direction)}
      onClick={() => onSortChange(nextSort(sort, column))}
      className={className}
      data-testid={testId}
      extra={
        sort.length > 1 && position > 0 ? (
          <span className="cds--visually-hidden">
            , sort {position} of {sort.length}
          </span>
        ) : undefined
      }
    />
  );
};

/**
 * Back to the table's default order in one click — shown only while the table is sorted, as there
 * is nothing to clear otherwise. Placed above the table it clears, at its right.
 */
export const ClearSort = <Column extends string>({
  sort,
  onSortChange,
  'data-testid': testId,
}: {
  'sort': SortOrder<Column>;
  'onSortChange'?: (next: SortOrder<Column>) => void;
  'data-testid'?: string;
}) =>
  onSortChange && sort.length > 0 ? (
    <div className="clear-sort">
      <Button
        kind="ghost"
        size="sm"
        renderIcon={Close}
        onClick={() => onSortChange([])}
        data-testid={testId}
      >
        Clear sort
      </Button>
    </div>
  ) : null;

export default SortableHeader;
