import { type FC, type ReactNode } from 'react';

import SearchResultsTable, { type SearchResultsColumn } from '@/components/core/SearchResultsTable';
import { formatPhoneNumber } from '@/components/Form/TableResource/types';
import { type Client, type ClientSortColumn } from '@/services/clients.service';
import { type SortOrder } from '@/utils/headerSort';

/** 2505551234 → 250-555-1234 (the shared table's formatter); blank stays blank. */
const formatPhone = (value?: string | null): string => (value ? formatPhoneNumber(value) : '');

type Props = {
  results: Client[];
  totalItems: number;
  loading?: boolean;
  /** One-based, as Carbon's Pagination. */
  page: number;
  pageSize: number;
  pageSizes: number[];
  onPageChange: (next: { page: number; pageSize: number }) => void;
  sort: SortOrder<ClientSortColumn>;
  onSortChange: (next: SortOrder<ClientSortColumn>) => void;
  /** Renders the Client cell; the picker dialog turns it into a "choose this client" button. */
  renderClient?: (client: Client) => ReactNode;
};

/** Client search results (nr-cbr's results table); sorted and paged in the database. */
const ClientSearchResults: FC<Props> = ({ results, renderClient, ...table }) => {
  const columns: SearchResultsColumn<Client, ClientSortColumn>[] = [
    { column: 'CLIENT', label: 'Client (Client / Loc)', value: (c) => (renderClient ? renderClient(c) : c.client) },
    { column: 'COMPANY_NAME', label: 'Company Name', value: (c) => c.companyName },
    { column: 'LAST_NAME', label: 'Last Name', value: (c) => c.lastName },
    { column: 'FIRST_NAME', label: 'First Name', value: (c) => c.firstName },
    { column: 'CITY', label: 'City', value: (c) => c.city },
    { column: 'BUSINESS_PHONE', label: 'Business Phone #', value: (c) => formatPhone(c.businessPhone) },
    { column: 'CELL_PHONE', label: 'Cell Phone #', value: (c) => formatPhone(c.cellPhone) },
    { column: 'EMAIL_ADDRESS', label: 'Email Address', value: (c) => c.emailAddress },
  ];

  return (
    <SearchResultsTable
      title="Clients"
      emptyText="No clients found."
      testId="client-search"
      columns={columns}
      rows={results}
      rowKey={(c) => c.client ?? `${c.clientNumber}/${c.clientLocnCode}`}
      {...table}
    />
  );
};

export default ClientSearchResults;
