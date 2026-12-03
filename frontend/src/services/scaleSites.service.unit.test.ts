import axios from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./APIs', () => ({
  BackendApiConfig: {
    BASE: '/api',
  },
}));

import { SCALE_SITE_PRIORITY_CODE, ScaleSitesService } from './scaleSites.service';

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('ScaleSitesService', () => {
  const axiosGet = vi.mocked(axios.get);
  const axiosPost = vi.mocked(axios.post);
  const service = new ScaleSitesService();

  beforeEach(() => {
    axiosGet.mockReset();
    axiosPost.mockReset();
  });

  it('calls the paged scale-sites search with criteria, paging and repeated sort params', async () => {
    const page = { content: [{ scaleSiteIdNmbr: 'SITE001' }], totalElements: 1, totalPages: 1, pageNumber: 2, pageSize: 50 };
    axiosGet.mockResolvedValue({ data: page } as never);

    const result = await service.searchScaleSitesPage(
      { scaleSiteIdNmbr: 'SITE001', siteName: '', ownerClientNumber: '00123456', methodTypes: ['W', 'S'] },
      { pageNumber: 2, pageSize: 50, sortBy: ['REGION', 'SITE_NAME'], sortDirection: ['DESC', 'ASC'] },
      'token',
    );

    expect(result).toEqual(page);
    expect(axiosGet).toHaveBeenCalledTimes(1);
    const [url, config] = axiosGet.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toMatch(/\/scale-sites\/search$/);
    expect(config).toEqual(
      expect.objectContaining({
        params: {
          scaleSiteIdNmbr: 'SITE001',
          ownerClientNumber: '00123456',
          methodTypes: ['W', 'S'],
          pageNumber: 2,
          pageSize: 50,
          sortBy: ['REGION', 'SITE_NAME'],
          sortDirection: ['DESC', 'ASC'],
        },
        // Repeated keys (sortBy=A&sortBy=B), not axios' bracket notation.
        paramsSerializer: { indexes: null },
        headers: expect.objectContaining({
          Accept: 'application/json',
          Authorization: 'Bearer token',
        }),
      }),
    );
  });

  it('drops an empty methodTypes list from the criteria', async () => {
    axiosGet.mockResolvedValue({ data: { content: [], totalElements: 0, totalPages: 0, pageNumber: 0, pageSize: 20 } } as never);

    await service.searchScaleSitesPage({ methodTypes: [] }, { pageNumber: 0, pageSize: 20 }, 'token');

    const config = axiosGet.mock.calls[0]?.[1] as { params: Record<string, unknown> };
    expect(config.params).toEqual({ pageNumber: 0, pageSize: 20 });
  });

  it('looks sites up through the first 200-row page and returns its rows', async () => {
    axiosGet.mockResolvedValue({
      data: { content: [{ scaleSiteIdNmbr: 'SITE001' }], totalElements: 1, totalPages: 1, pageNumber: 0, pageSize: 200 },
    } as never);

    const result = await service.searchScaleSites({ scaleSiteIdNmbr: 'SITE001' }, 'token');

    expect(result).toEqual([{ scaleSiteIdNmbr: 'SITE001' }]);
    const config = axiosGet.mock.calls[0]?.[1] as { params: Record<string, unknown> };
    expect(config.params).toEqual({ scaleSiteIdNmbr: 'SITE001', pageNumber: 0, pageSize: 200 });
  });

  it('calls the scale-site tombstone endpoint with the scale site id in the path', async () => {
    axiosGet.mockResolvedValue({
      data: {
        scaleSiteIdNmbr: 'SITE001',
        siteName: 'MAIN YARD',
        regionName: 'South Coast Natural Resource Region',
        districtName: 'South Island District',
      },
    } as never);

    const result = await service.getScaleSiteTombstone('SITE001', 'token');

    expect(result).toEqual({
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      regionName: 'South Coast Natural Resource Region',
      districtName: 'South Island District',
    });
    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect(axiosGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/scale-sites\/SITE001\/tombstone$/),
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: 'application/json',
          Authorization: 'Bearer token',
        }),
      }),
    );
  });

  it('posts the scale-site create payload with JSON headers and bearer token', async () => {
    axiosPost.mockResolvedValue({
      data: {
        scaleSiteIdNmbr: 'SITE001',
        siteName: 'MAIN YARD',
        siteTypes: [{ priorityCode: SCALE_SITE_PRIORITY_CODE.PRIMARY, scaleMethodTypeCode: 'W' }],
      },
    } as never);

    const payload = {
      siteName: 'MAIN YARD',
      ownerClientNumber: '12345678',
      ownerClientLocnCode: '00',
      orgUnitNo: 100,
      siteLocation: 'Nanaimo, BC',
      scalingMethods: [{ scaleMethodTypeCode: 'W', scaleSitePriorityCode: SCALE_SITE_PRIORITY_CODE.PRIMARY }],
    };

    const result = await service.createScaleSite(payload, 'token');

    expect(result).toEqual({
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      siteTypes: [{ priorityCode: SCALE_SITE_PRIORITY_CODE.PRIMARY, scaleMethodTypeCode: 'W' }],
    });
    expect(axiosPost).toHaveBeenCalledTimes(1);
    expect(axiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/scale-sites$/),
      payload,
      expect.objectContaining({
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: 'Bearer token',
        }),
      }),
    );
  });

  it('calls the scale-site summary endpoint with the scale site id in the path', async () => {
    axiosGet.mockResolvedValue({
      data: {
        scaleSiteIdNmbr: 'SITE001',
        siteName: 'MAIN YARD',
        ownerClientNumber: '12345678',
        ownerClientLocnCode: '00',
        siteTypes: [{ priorityCode: SCALE_SITE_PRIORITY_CODE.PRIMARY, scaleMethodTypeCode: 'W' }],
      },
    } as never);

    const result = await service.getScaleSiteSummary('SITE001', 'token');

    expect(result).toEqual({
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      ownerClientNumber: '12345678',
      ownerClientLocnCode: '00',
      siteTypes: [{ priorityCode: SCALE_SITE_PRIORITY_CODE.PRIMARY, scaleMethodTypeCode: 'W' }],
    });
    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect(axiosGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/scale-sites\/SITE001\/summary$/),
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: 'application/json',
          Authorization: 'Bearer token',
        }),
      }),
    );
  });
});


