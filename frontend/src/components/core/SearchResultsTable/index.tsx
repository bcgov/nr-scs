import {
  DataTableSkeleton,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { type ReactNode } from 'react';

import SortableHeader, { ClearSort } from '@/components/core/SortableHeader';
import { type SortOrder } from '@/utils/headerSort';

export type SearchResultsColumn<Row, Column extends string> = {
  /** The sort key the header carries (a backend column, or a key sorted in the browser). */
  column: Column;
  label: string;
  value: (row: Row) => ReactNode;
  /** False for a column the search cannot sort by: a plain header, with no sort control. */
  sortable?: boolean;
};

type Props<Row, Column extends string> = {
  /** "Clients" → "Clients — 23 matches". */
  title: string;
  /** "No clients found." */
  emptyText: string;
  /** Prefix for data-testids: `${testId}-results`, `${testId}-sort-${column}`, … */
  testId: string;
  columns: SearchResultsColumn<Row, Column>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  totalItems: number;
  loading?: boolean;
  /** One-based, as Carbon's Pagination. */
  page: number;
  pageSize: number;
  pageSizes: number[];
  onPageChange: (next: { page: number; pageSize: number }) => void;
  sort: SortOrder<Column>;
  onSortChange: (next: SortOrder<Column>) => void;
  /**
   * A row's actions (nr-cbr's Site Search Delete), in a last, unsorted "Actions" column. Leave it out
   * for a role that may take none of them: the column is then not drawn at all, as nr-cbr's isn't.
   */
  renderRowActions?: (row: Row) => ReactNode;
};

/**
 * A search screen's results, laid out as nr-cbr's Site Search results: a titled, bordered table
 * ({@code bordered-table}) with Carbon's sortable headers (several columns at once — add, flip,
 * drop), "Clear sort", a "No … found." row, and pagination underneath. Paging and sorting are the
 * caller's: in the database where the search supports it, in the browser otherwise.
 */
const SearchResultsTable = <Row, Column extends string>({
  title,
  emptyText,
  testId,
  columns,
  rows,
  rowKey,
  totalItems,
  loading = false,
  page,
  pageSize,
  pageSizes,
  onPageChange,
  sort,
  onSortChange,
  renderRowActions,
}: Props<Row, Column>) => {
  const columnCount = columns.length + (renderRowActions ? 1 : 0);

  if (loading) {
    return (
      <DataTableSkeleton
        role="progressbar"
        aria-label="Searching"
        data-testid={`${testId}-loading`}
        columnCount={columnCount}
        rowCount={5}
        showHeader={false}
        showToolbar={false}
      />
    );
  }

  return (
    <>
      <TableContainer
        title={`${title} — ${totalItems} match${totalItems === 1 ? '' : 'es'}`}
        className="bordered-table"
        data-testid={`${testId}-results`}
      >
        <ClearSort sort={sort} onSortChange={onSortChange} data-testid={`${testId}-clear-sort`} />
        <Table useZebraStyles size="lg">
          <TableHead>
            <TableRow>
              {columns.map(({ column, label, sortable = true }) =>
                sortable ? (
                  <SortableHeader
                    key={column}
                    column={column}
                    sort={sort}
                    onSortChange={onSortChange}
                    data-testid={`${testId}-sort-${column}`}
                  >
                    {label}
                  </SortableHeader>
                ) : (
                  <TableHeader key={column}>{label}</TableHeader>
                ),
              )}
              {renderRowActions && <TableHeader>Actions</TableHeader>}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columnCount}>{emptyText}</TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={rowKey(row)} data-testid={`${testId}-row-${rowKey(row)}`}>
                  {columns.map(({ column, value }) => (
                    <TableCell key={column} className={`${testId}__cell-${column}`}>
                      {value(row)}
                    </TableCell>
                  ))}
                  {renderRowActions && (
                    <TableCell className={`${testId}__cell-actions search-results__actions`}>
                      {renderRowActions(row)}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Pagination
        data-testid={`${testId}-pagination`}
        page={page}
        pageSize={pageSize}
        pageSizes={pageSizes}
        totalItems={totalItems}
        onChange={({ page: nextPage, pageSize: nextPageSize }) =>
          onPageChange({ page: nextPage, pageSize: nextPageSize })
        }
      />
    </>
  );
};

export default SearchResultsTable;
