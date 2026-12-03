import axios from 'axios';
import type { AuditDetails } from './audit.types';

import { BackendApiConfig } from './APIs';
import { jsonHeaders } from './utils/headers';

export interface ScaleSiteSearchResult {
  scaleSiteIdNmbr?: string | null;
  siteName?: string | null;
  region?: string | null;
  district?: string | null;
  methodTypeCodeName?: string | null;
  ownerClientNumber?: string | null;
  ownerClientLocnCode?: string | null;
}

export interface ScaleSiteTombstone {
  scaleSiteIdNmbr?: string | null;
  siteName?: string | null;
  regionName?: string | null;
  districtName?: string | null;
}

export interface ScaleSiteSummarySiteType {
  priorityCode?: string | null;
  scaleMethodTypeCode?: string | null;
}

export interface ScaleSiteSummary extends AuditDetails {
  scaleSiteIdNmbr?: string | null;
  siteName?: string | null;
  ownerClientNumber?: string | null;
  ownerClientLocnCode?: string | null;
  orgUnitNo?: number | null;
  regDistDisplay?: string | null;
  timberBrand?: string | null;
  siteLocation?: string | null;
  latitudeDegrees?: number | null;
  latitudeMinutes?: number | null;
  latitudeSeconds?: number | null;
  longitudeDegrees?: number | null;
  longitudeMinutes?: number | null;
  longitudeSeconds?: number | null;
  siteTypes?: ScaleSiteSummarySiteType[];
}

export interface Coordinate {
  degrees: number;
  minutes: number;
  seconds: number;
}

import type { ScaleSitePriorityCode } from './scaleSites.constants';

export { SCALE_SITE_PRIORITY_CODE, type ScaleSitePriorityCode } from './scaleSites.constants';

export interface SiteScalingMethodInput {
  scaleMethodTypeCode: string;
  scaleSitePriorityCode: ScaleSitePriorityCode;
}

export interface ScaleSiteCreateRequest {
  siteName: string;
  ownerClientNumber: string;
  ownerClientLocnCode: string;
  orgUnitNo: number;
  siteLocation: string;
  timberBrand?: string | null;
  latitude?: Coordinate | null;
  longitude?: Coordinate | null;
  scalingMethods: SiteScalingMethodInput[];
}

export interface ScaleSiteUpdateRequest {
  siteName: string;
  ownerClientNumber: string;
  ownerClientLocnCode: string;
  orgUnitNo: number;
  siteLocation: string;
  timberBrand?: string | null;
  latitude?: Coordinate | null;
  longitude?: Coordinate | null;
  scalingMethods: SiteScalingMethodInput[];
}

export type ScaleSiteSearchParams = {
  scaleSiteIdNmbr?: string;
  orgUnitNo?: number;
  siteName?: string;
  ownerClientNumber?: string;
  ownerClientLocnCode?: string;
  methodTypes?: string[];
};

/** A column the scale site search can be ordered by (the results table's sortable headers). */
export type ScaleSiteSortColumn =
  | 'SITE_NUMBER'
  | 'REGION'
  | 'DISTRICT'
  | 'SITE_TYPE'
  | 'SITE_NAME'
  | 'SITE_OWNER';

/** One page of scale site results, and the total across all pages. `pageNumber` is zero-based. */
export interface ScaleSiteSearchPage {
  content: ScaleSiteSearchResult[];
  totalElements: number;
  totalPages: number;
  pageNumber: number;
  pageSize: number;
}

export type ScaleSiteSearchPaging = {
  pageNumber: number;
  pageSize: number;
  sortBy?: ScaleSiteSortColumn[];
  sortDirection?: ('ASC' | 'DESC')[];
};

/** The most rows the search returns in one page (the API's bound). */
export const SCALE_SITE_SEARCH_MAX_PAGE_SIZE = 200;

export class ScaleSitesService {
  /**
   * Calls GET /api/scale-sites/search — one page, paged and sorted in the database (as the scaler
   * search). Blank criteria are dropped rather than sent as empty filters.
   */
  async searchScaleSitesPage(
    params: ScaleSiteSearchParams,
    paging: ScaleSiteSearchPaging,
    token?: string,
  ): Promise<ScaleSiteSearchPage> {
    const criteria = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0),
      ),
    );
    const response = await axios.get<ScaleSiteSearchPage>(`${BackendApiConfig.BASE}/scale-sites/search`, {
      params: { ...criteria, ...paging },
      // methodTypes=W&methodTypes=P / sortBy=A&sortBy=B, which Spring binds to a list (axios' default
      // is methodTypes[]=W).
      paramsSerializer: { indexes: null },
      headers: jsonHeaders(token),
    });

    return response.data;
  }

  /**
   * The first page of the search, as large as the API allows (200 rows, by site #): for the screens
   * that look a site up by its number rather than list a search's results.
   */
  async searchScaleSites(params: ScaleSiteSearchParams, token?: string): Promise<ScaleSiteSearchResult[]> {
    const page = await this.searchScaleSitesPage(
      params,
      { pageNumber: 0, pageSize: SCALE_SITE_SEARCH_MAX_PAGE_SIZE },
      token,
    );
    return page?.content ?? [];
  }

  /**
   * Calls GET /api/scale-sites/suggest — the Scale Site # type-ahead: a site # or site name starting
   * with the term (a name containing it, from 3 characters), at most 50, by site #. A client-restricted
   * caller only gets their own client's sites.
   */
  async suggestScaleSites(term: string, token?: string): Promise<ScaleSiteSearchResult[]> {
    const response = await axios.get<ScaleSiteSearchResult[]>(`${BackendApiConfig.BASE}/scale-sites/suggest`, {
      params: { term },
      headers: jsonHeaders(token),
    });
    return response.data;
  }

  async getScaleSiteTombstone(scaleSiteIdNmbr: string, token?: string): Promise<ScaleSiteTombstone> {
    const response = await axios.get<ScaleSiteTombstone>(
      `${BackendApiConfig.BASE}/scale-sites/${encodeURIComponent(scaleSiteIdNmbr)}/tombstone`,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  async getScaleSiteSummary(scaleSiteIdNmbr: string, token?: string): Promise<ScaleSiteSummary> {
    const response = await axios.get<ScaleSiteSummary>(
      `${BackendApiConfig.BASE}/scale-sites/${encodeURIComponent(scaleSiteIdNmbr)}/summary`,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  async createScaleSite(payload: ScaleSiteCreateRequest, token?: string): Promise<ScaleSiteSummary> {
    const response = await axios.post<ScaleSiteSummary>(
      `${BackendApiConfig.BASE}/scale-sites`,
      payload,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  async updateScaleSite(
    scaleSiteIdNmbr: string,
    payload: ScaleSiteUpdateRequest,
    token?: string,
  ): Promise<ScaleSiteSummary> {
    const response = await axios.put<ScaleSiteSummary>(
      `${BackendApiConfig.BASE}/scale-sites/${encodeURIComponent(scaleSiteIdNmbr)}`,
      payload,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }
}



