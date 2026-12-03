import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearAllPersistentState } from '@/hooks/usePersistentState';

import QueriesMarkSiteDesignations from './index';

beforeEach(() => {
  resetApiMock();
  // The page persists its mark, page, size and sort; start each test from none.
  clearAllPersistentState();
});

/** The API's page shape around some rows. */
const pageOf = (content: object[], totalElements = content.length) => ({
  content,
  totalElements,
  totalPages: Math.max(1, Math.ceil(totalElements / 20)),
  pageNumber: 0,
  pageSize: 20,
});

/**
 * The search is driven entirely by the `?timberMark=` URL param — the form just writes it — so a
 * search is exercised by rendering at the corresponding route.
 */
const renderPage = (timberMark?: string) =>
  renderWithProviders(<QueriesMarkSiteDesignations />, {
    route: timberMark ? `/?timberMark=${encodeURIComponent(timberMark)}` : '/',
  });

describe('Queries — Mark Site Designations', () => {
  it('renders the timber mark field and the actions', () => {
    const { container } = renderPage();

    expect(controlById(container, 'timberMark')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Search$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Clear$/i })).toBeInTheDocument();
  });

  it('asks for a timber mark before searching', async () => {
    renderPage();

    await userEvent.click(screen.getByRole('button', { name: /^Search$/i }));

    expect(await screen.findByText('Timber Mark is required.')).toBeInTheDocument();
    expect(
      apiMock.markSiteDesignation.searchMarkSiteDesignationsPage,
    ).not.toHaveBeenCalled();
  });

  it('lays the page out as the other searches: title, Queries breadcrumb, no results before a search', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Mark Site Designation Search' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Queries' })).toBeInTheDocument();
    expect(screen.queryByText('Nothing to show yet!')).toBeNull();
  });

  it('searches for the timber mark carried in the URL', async () => {
    renderPage('TM1234');

    await waitFor(() =>
      expect(
        apiMock.markSiteDesignation.searchMarkSiteDesignationsPage,
      ).toHaveBeenCalled(),
    );
  });

  it('shows the rows a search returns', async () => {
    apiMock.markSiteDesignation.searchMarkSiteDesignationsPage.mockResolvedValue(
      pageOf([{ haulingMarkAuthorizationId: 1, timberMark: 'TM1234', effectiveDate: '2026-01-01' }]),
    );
    renderPage('TM1234');

    expect(await screen.findByText('TM1234')).toBeInTheDocument();
  });

  it('surfaces a failed search', async () => {
    apiMock.markSiteDesignation.searchMarkSiteDesignationsPage.mockRejectedValue(
      new Error('Search unavailable.'),
    );
    renderPage('TM1234');

    expect(await screen.findByText(/Search unavailable\./i)).toBeInTheDocument();
  });

  it('handles an empty result set', async () => {
    apiMock.markSiteDesignation.searchMarkSiteDesignationsPage.mockResolvedValue(pageOf([]));
    renderPage('NOPE');

    await waitFor(() =>
      expect(
        apiMock.markSiteDesignation.searchMarkSiteDesignationsPage,
      ).toHaveBeenCalled(),
    );
    expect(await screen.findByText('No mark site designations found.')).toBeInTheDocument();
    expect(screen.queryByText('TM1234')).not.toBeInTheDocument();
  });

  it('refuses a wildcard in the URL rather than running a wildcard search', async () => {
    // The guard exists so a hand-crafted ?timberMark=% URL cannot sweep the whole table.
    renderPage('%');

    await waitFor(() =>
      expect(
        apiMock.markSiteDesignation.searchMarkSiteDesignationsPage,
      ).not.toHaveBeenCalled(),
    );
  });

  it('upper-cases the timber mark from the URL', async () => {
    renderPage('tm1234');

    await waitFor(() =>
      expect(
        apiMock.markSiteDesignation.searchMarkSiteDesignationsPage,
      ).toHaveBeenCalled(),
    );
    const [arg] = apiMock.markSiteDesignation.searchMarkSiteDesignationsPage.mock.calls[0];
    expect(String(arg)).toContain('TM1234');
  });

});

describe('Queries — Mark Site Designations — results, paging and header sort', () => {
  const search = () => apiMock.markSiteDesignation.searchMarkSiteDesignationsPage;
  const lastPaging = () => search().mock.lastCall?.[1];
  const rows = [
    { haulingMarkAuthorizationId: 11, timberMark: 'TM1234', orgUnitName: 'Peace' },
    { haulingMarkAuthorizationId: 12, timberMark: 'TM1234', orgUnitName: 'Cariboo' },
  ];

  it('has no primary / secondary sort selects (the results sort by their headers)', () => {
    const { container } = renderPage();

    expect(container.querySelector('#primary-sort')).toBeNull();
    expect(container.querySelector('#secondary-sort')).toBeNull();
  });

  it('titles the results with the database total, and asks for the first page in the default order', async () => {
    search().mockResolvedValue(pageOf(rows, 327));
    const { container } = renderPage('TM1234');

    const results = await screen.findByTestId('mark-site-designation-search-results');
    expect(results.querySelector('.cds--data-table-header__title')).toHaveTextContent(
      'Mark Site Designations — 327 matches',
    );
    const ids = [...container.querySelectorAll('.mark-site-designation-search__cell-MSD_NUMBER')].map(
      (c) => c.textContent,
    );
    expect(ids).toEqual(['11', '12']);
    // No sortBy: the backend orders by timber mark, then MSD #, by default.
    expect(search()).toHaveBeenLastCalledWith('TM1234', { pageNumber: 0, pageSize: 20 }, 'test-token');
  });

  it('sorts by clicked headers in combination, in the database', async () => {
    search().mockResolvedValue(pageOf(rows));
    renderPage('TM1234');
    const header = async (column: string) => screen.findByTestId(`mark-site-designation-search-sort-${column}`);

    // Expiry Date ascending, then Designated District added after it, then flipped to descending.
    fireEvent.click(await header('EXPIRY_DATE'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20, sortBy: ['EXPIRY_DATE'], sortDirection: ['ASC'] }),
    );
    fireEvent.click(await header('DESIGNATED_DISTRICT'));
    fireEvent.click(await header('DESIGNATED_DISTRICT'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['EXPIRY_DATE', 'DESIGNATED_DISTRICT'],
        sortDirection: ['ASC', 'DESC'],
      }),
    );

    // Clear sort returns to the default order.
    fireEvent.click(await screen.findByTestId('mark-site-designation-search-clear-sort'));
    await waitFor(() => expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 }));
  });

  it('offers a sortable header for every column', async () => {
    search().mockResolvedValue(pageOf(rows));
    renderPage('TM1234');

    for (const column of ['MSD_NUMBER', 'TIMBER_MARK', 'EFFECTIVE_DATE', 'EXPIRY_DATE', 'DESIGNATED_DISTRICT']) {
      expect(await screen.findByTestId(`mark-site-designation-search-sort-${column}`)).toBeInTheDocument();
    }
  });

  it('shows the rows in the order the server returned them (no sorting in the browser)', async () => {
    search().mockResolvedValue(
      pageOf([
        { haulingMarkAuthorizationId: 30, timberMark: 'TM1234' },
        { haulingMarkAuthorizationId: 10, timberMark: 'TM1234' },
        { haulingMarkAuthorizationId: 20, timberMark: 'TM1234' },
      ]),
    );
    const { container } = renderPage('TM1234');

    fireEvent.click(await screen.findByTestId('mark-site-designation-search-sort-MSD_NUMBER'));
    await waitFor(() => expect(lastPaging()).toEqual(expect.objectContaining({ sortBy: ['MSD_NUMBER'] })));
    await screen.findByTestId('mark-site-designation-search-results');
    const ids = [...container.querySelectorAll('.mark-site-designation-search__cell-MSD_NUMBER')].map(
      (c) => c.textContent,
    );
    expect(ids).toEqual(['30', '10', '20']);
  });
});
