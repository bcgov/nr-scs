import axios from 'axios';

import { BackendApiConfig } from './APIs';
import { jsonHeaders } from './utils/headers';

export interface Client {
  client?: string | null;
  companyName?: string | null;
  lastName?: string | null;
  firstName?: string | null;
  city?: string | null;
  businessPhone?: string | null;
  cellPhone?: string | null;
  emailAddress?: string | null;
  clientNumber?: string | null;
  clientLocnCode?: string | null;
}

export type ClientSearchParams = {
  client?: string;
  companyName?: string;
  lastName?: string;
  firstName?: string;
  city?: string;
  businessPhone?: string;
  cellPhone?: string;
  emailAddress?: string;
  clientNumber?: string;
  clientLocnCode?: string;
};

/** Columns the search can be ordered by (the results table's sortable headers). */
export type ClientSortColumn =
  | 'CLIENT'
  | 'COMPANY_NAME'
  | 'LAST_NAME'
  | 'FIRST_NAME'
  | 'CITY'
  | 'BUSINESS_PHONE'
  | 'CELL_PHONE'
  | 'EMAIL_ADDRESS';

export type SortDirection = 'ASC' | 'DESC';

/** One page of results, and the total across all pages. `pageNumber` is zero-based. */
export interface ClientSearchPage {
  content: Client[];
  totalElements: number;
  totalPages: number;
  pageNumber: number;
  pageSize: number;
}

export type ClientSearchPaging = {
  pageNumber: number;
  pageSize: number;
  sortBy?: ClientSortColumn[];
  sortDirection?: SortDirection[];
};

export class ClientsService {
  /**
   * Calls GET /api/clients/search — one page, paged and sorted in the database (as nr-cbr's
   * Site Search). Blank criteria are dropped rather than sent as empty filters.
   */
  async searchClients(
    params: ClientSearchParams,
    paging: ClientSearchPaging,
    token?: string,
  ): Promise<ClientSearchPage> {
    const criteria = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
    );
    const response = await axios.get<ClientSearchPage>(`${BackendApiConfig.BASE}/clients/search`, {
      params: { ...criteria, ...paging },
      // sortBy=A&sortBy=B, which Spring binds to a list (axios' default is sortBy[]=A).
      paramsSerializer: { indexes: null },
      headers: jsonHeaders(token),
    });

    return response.data;
  }

  /**
   * Calls GET /api/clients/suggest — the client type-ahead (nr-cbr's picker): digits match a client
   * number, anything else a company name, person's name or city. At least 3 characters, at most 50
   * client locations; `clientLocnCode` limits them to one location (scaler fields pass "00").
   */
  async suggestClients(term: string, clientLocnCode?: string, token?: string): Promise<Client[]> {
    const response = await axios.get<Client[]>(`${BackendApiConfig.BASE}/clients/suggest`, {
      params: { term, ...(clientLocnCode ? { clientLocnCode } : {}) },
      headers: jsonHeaders(token),
    });
    return response.data;
  }
}
