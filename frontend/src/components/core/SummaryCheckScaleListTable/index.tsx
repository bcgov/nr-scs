import { type FC, type ReactNode } from 'react';

import PermissionLink from '@/components/core/PermissionLink';
import {
  CHECK_SCALE_NUMERIC_SORT_KEYS,
  checkScaleTypeLabel,
  checkScaleVarianceColumns,
  licenceColumn,
  summaryCheckScaleUpdatePath,
} from '@/components/core/checkScaleTable/sharedColumns';
import { PERMISSIONS } from '@/context/auth/permissions';
import TableResource from '@/components/Form/TableResource';
import { toPageableContent, useClientTableSort } from '@/components/Form/TableResource/clientTable';
import type { TableHeaderType } from '@/components/Form/TableResource/types';
import type { SummaryCheckScaleRow } from '@/services/summaryCheckScales.service';
import { asText } from '@/utils/display';

interface Props {
  rows: SummaryCheckScaleRow[];
  /** CHECK_SCALE_TYPE_CODE descriptions keyed by code; falls back to the raw code. */
  checkScaleTypeDescriptions: Map<string, string>;
  /**
   * Route state attached to the Check Scale # drilldown so the summary update page's
   * context-sensitive Back button appears and returns to the originating tab.
   */
  drilldownState: { backTo: string; scalerName: string };
  /**
   * Opt-in row actions (the Scaler tab's Edit / Delete, nr-cbr's monitoring-items row actions): when
   * given, an "Actions" column is added last with whatever this returns for each row. Omitted, the
   * table is unchanged.
   */
  renderRowActions?: (row: SummaryCheckScaleRow) => ReactNode;
}

/** A row as the table renders it: the `actions` key only names the opt-in Actions column. */
type ListRow = SummaryCheckScaleRow & { actions?: null };

/**
 * The legacy "Summary Check Scales" result table (P132, summaryCheckScaleList.jsp), rendered on the
 * Scaler Summary Check Scales tab. Sibling of {@link CheckScaleSummaryTable}: it shows the Summary
 * Type column and no secondary licence columns, and the Check Scale # links to the summary update
 * screen (carrying route state so its Back returns here). The sort keys, licence-link column and
 * the date/variance/indicator block are shared from `checkScaleTable/sharedColumns`.
 */
const SummaryCheckScaleListTable: FC<Props> = ({
  rows,
  checkScaleTypeDescriptions,
  drilldownState,
  renderRowActions,
}) => {
  const { sortedRows, sortKey, sortDirection, onSortChange } = useClientTableSort<ListRow>(
    rows,
    CHECK_SCALE_NUMERIC_SORT_KEYS,
  );

  const typeLabel = checkScaleTypeLabel(checkScaleTypeDescriptions);

  const headers: TableHeaderType<ListRow>[] = [
    {
      key: 'checkScaleId',
      header: 'Check Scale #',
      selected: true,
      sortable: true,
      renderAs: (_value, row) =>
        row?.checkScaleId != null ? (
          <PermissionLink
            permission={PERMISSIONS.SUMMARY_CHECK_SCALE_UPDATE}
            className="scs__tab-view__table-link"
            to={summaryCheckScaleUpdatePath(row.checkScaleId)}
            state={drilldownState}
          >
            {row.checkScaleId}
          </PermissionLink>
        ) : (
          '—'
        ),
    },
    licenceColumn<ListRow>('primOrigLicenceNo', 'Primary Licence #', (row) => row?.primOrigLicenceNo),
    licenceColumn<ListRow>('primCheckLicenceNo', 'Primary Check Licence #', (row) => row?.primCheckLicenceNo),
    {
      key: 'ckscType',
      header: 'Summary Type',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => asText(row?.ckscType),
    },
    ...checkScaleVarianceColumns<ListRow>(typeLabel),
    ...(renderRowActions
      ? [
          {
            key: 'actions',
            header: 'Actions',
            selected: true,
            sortable: false,
            renderAs: (_value, row) => (row ? renderRowActions(row) : null),
          } satisfies TableHeaderType<ListRow>,
        ]
      : []),
  ];

  const content = toPageableContent(
    sortedRows,
    (row, index) => row.checkScaleId ?? `summary-check-scale-${index}`,
  );

  return (
    <TableResource
      // A dozen-plus columns: nr-cbr's dense layout, so they fit the record's card.
      dense
      headers={headers}
      content={content}
      loading={false}
      error={false}
      sortKey={sortKey}
      sortDirection={sortDirection}
      onSortChange={onSortChange}
      showEmptyTableWhenNoResults
    />
  );
};

export default SummaryCheckScaleListTable;
