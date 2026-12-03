import {
  DataTableSkeleton,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';

import EmptySection from '@/components/core/EmptySection';
import { SortHeaderCell } from '@/components/core/SortableHeader';
import { describeSingleClick } from '@/utils/headerSort';
import type { ReactNode } from 'react';
import './index.scss';

import { type TableHeaderType, type PageableResponse, renderCell } from './types';

/**
 * Pagination parameters for page change events.
 * @typedef {Object} PaginationParams
 * @property {number} page - The current page number (zero-based).
 * @property {number} pageSize - The number of items per page.
 */
type PaginationParams = {
  page: number;
  pageSize: number;
};

/**
 * Props for the TableResource component.
 *
 * @template T
 * @property {TableHeaderType<T>[]} headers - Array of column definitions, including custom renderers and selection flags.
 * @property {PageableResponse<T>} content - Paginated data to display in the table.
 * @property {boolean} loading - Whether the table is in a loading state.
 * @property {boolean} error - Whether an error occurred while fetching data.
 * @property {boolean} [displayRange] - If true, shows the item range in the pagination component.
 * @property {(params: PaginationParams) => void} [onPageChange] - Callback for handling page changes.
 */
type TableResourceProps<T> = {
  headers: TableHeaderType<T, keyof T>[];
  content: PageableResponse<T>;
  loading: boolean;
  error: boolean;
  displayRange?: boolean;
  hideHeader?: boolean;
  onPageChange?: (params: PaginationParams) => void;
  // Optional row click handler. If provided, rows will be clickable and invoke this with the row data.
  rowOnClick?: (row: T & { id: string | number }) => void;
  // If true, render an empty table (headers + no rows) instead of the empty "No results" state when there are zero results.
  showEmptyTableWhenNoResults?: boolean;
  /**
   * A list on a record (inside a RecordCard): with no rows, this sentence in place of the search
   * pages' "No results — Consider adjusting your search term(s)" panel, as nr-cbr's empty lists.
   */
  emptyText?: string;
  /**
   * A wide list (a dozen columns or more), laid out as nr-cbr's Repairs table: half Carbon's cell
   * padding, and the sort arrow a slimmer glyph close to its label, so the columns — already as
   * narrow as their words — fit a record's card on a laptop screen. Wider still, it scrolls in the card.
   */
  dense?: boolean;
  // Optional sort props
  sortKey?: string | null;
  sortDirection?: 'ASC' | 'DESC' | 'NONE';
  onSortChange?: (key: string) => void;
  /**
   * A heading for the results, in place of the legacy "Result List: N records" line (as nr-cbr's
   * search tables: "Clients — 23 matches"). Keeps the `table-resource__total` class.
   */
  title?: string;
  /** Carbon row size. Defaults to `md`, as nr-cbr's tables in cards. */
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  /** Page-size choices. The current page size must be one of them. */
  pageSizes?: number[];
};

/**
 * TableResource is a generic, reusable table for displaying paginated data with optional loading, error, and empty states.
 * It supports custom column rendering and integrates with Carbon's DataTable and Pagination components.
 *
 * @template T
 * @param {TableResourceProps<T>} props - The props for the component.
 * @returns {JSX.Element} The rendered TableResource component.
 */
const TableResource = <T,>({
  headers,
  content,
  loading,
  error,
  displayRange,
  hideHeader = false,
  onPageChange,
  rowOnClick,
  showEmptyTableWhenNoResults = false,
  emptyText,
  dense = false,
  sortKey = null,
  sortDirection = 'NONE',
  onSortChange,
  title,
  size = 'md',
  pageSizes = [10, 25, 50],
}: TableResourceProps<T>) => {
  // A titled table is a search's results, framed as nr-cbr's: a bordered box with the title bar
  // ("Scale Sites — 12 matches") over the table. An untitled one is a list on a record, in a card,
  // with no count line (legacy's "Result List: N records" is gone, as in nr-cbr).
  const totalLine = title ? (
    <div className="cds--data-table-header table-resource__header">
      <h2 className="cds--data-table-header__title table-resource__total table-resource__title">{title}</h2>
    </div>
  ) : null;
  const framed = (body: ReactNode) =>
    title ? (
      <div className="cds--data-table-container bordered-table table-resource__frame">
        {totalLine}
        {body}
      </div>
    ) : (
      body
    );
  const visibleHeaders = headers.filter((header) => header.selected);

  if (loading)
    {return (
      <div className="table-resource">
        <DataTableSkeleton
          className="default-table-skeleton"
          aria-label="loading table data"
          compact={true}
          headers={headers
            .filter((header) => header.selected)
            .map((header) => header as { header: string })}
          rowCount={content.page?.size ?? 10}
          showToolbar={false}
          showHeader={false}
          zebra={true}
        />
      </div>
    );}

  // A failed load renders nothing here: every caller that can fail shows its own error banner with
  // the server's reason, and a second "Something went wrong!" panel under it only repeated it.
  if (error) {
    return null;
  }

  if (!content || !content.content)
    {return (
      <div className="table-resource">
        <EmptySection
          className="initial-empty-section"
          pictogram="Summit"
          title="Nothing to show yet!"
          description="Enter at least one criteria to start the search. The list will display here."
        />
      </div>
    );}

  if (content?.page?.totalElements === 0 && !showEmptyTableWhenNoResults && emptyText) {
    return <p className="record-card__empty table-resource__empty-text">{emptyText}</p>;
  }

  // A search that matched nothing: its table, headers and all, with one row saying so — as nr-cbr's
  // results ("No sites found."). The wording stays "No results", which the E2E suite reads.
  if (content?.page?.totalElements === 0 && !showEmptyTableWhenNoResults && title) {
    return (
      <div className="table-resource">
        {framed(
          <Table size={size} useZebraStyles>
            <TableHead>
              <TableRow>
                {visibleHeaders.map((header) => (
                  <TableHeader key={`header-${String(header.key)}`}>{header.header}</TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell colSpan={visibleHeaders.length} className="table-resource__no-results">
                  No results
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>,
        )}
      </div>
    );
  }

  if (content?.page?.totalElements === 0 && !showEmptyTableWhenNoResults) {
    return (
      <div className="table-resource">
        <EmptySection
          className="table-empty-section"
          pictogram="UserSearch"
          title="No results"
          description="Consider adjusting your search term(s) and try again."
        />
      </div>
    );
  }

  const itemRangeText = (min: number, max: number, total: number) =>
    `${min}-${max} of ${total} items`;

  const noItemRangeText = () => '';

  return (
    <div className={`table-resource${dense ? ' table-resource--dense' : ''}`}>
      {framed(
      <Table size={size} useZebraStyles>
        {hideHeader ? null : (
          <TableHead>
            <TableRow>
              {headers
                .filter((header) => header.selected)
                .map((header) => {
                  const keyStr = String(header.key);
                  const isSortable = Boolean(header.sortable && typeof onSortChange === 'function');
                  const isActive = sortKey === keyStr;
                  const direction = isActive ? sortDirection : 'NONE';
                  return isSortable ? (
                    // Carbon's sortable header — arrows, aria-sort — as nr-cbr's tables.
                    <SortHeaderCell
                      key={`header-${keyStr}`}
                      label={String(header.header)}
                      direction={direction}
                      description={describeSingleClick(String(header.header), direction)}
                      onClick={() => onSortChange?.(keyStr)}
                      className={`table-resource__header-${keyStr}`}
                    />
                  ) : (
                    <TableHeader key={`header-${keyStr}`} className={`table-resource__header-${keyStr}`}>
                      <span>{header.header}</span>
                    </TableHeader>
                  );
                })}
            </TableRow>
          </TableHead>
        )}
        <TableBody>
          {content.content.map((row) => (
            <TableRow
              key={row.id}
              onClick={rowOnClick ? () => rowOnClick(row) : undefined}
              className={rowOnClick ? 'table-resource__row--clickable' : undefined}
              tabIndex={rowOnClick ? 0 : undefined}
              onKeyDown={
                rowOnClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        rowOnClick(row);
                      }
                    }
                  : undefined
              }
            >
              {headers
                .filter((header) => header.selected)
                .map((header) => (
                  <TableCell key={`cell-${row.id}-${String(header.key)}`} className={`table-resource__cell-${String(header.key)}`}>
                    <div className={`table-resource__cell-content table-resource__cell-content--${String(header.key)}`}>
                      {renderCell(row, header)}
                    </div>
                  </TableCell>
                ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>,
      )}
      {onPageChange && (
        <Pagination
          page={content.page.number + 1}
          pageSize={content.page.size}
          pageSizes={pageSizes}
          totalItems={content.page.totalElements}
          onChange={onPageChange}
          itemRangeText={displayRange ? itemRangeText : noItemRangeText}
        />
      )}
    </div>
  );
};

export default TableResource;
