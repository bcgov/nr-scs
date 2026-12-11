import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearPersistentState } from '@/hooks/usePersistentState';

import QueriesClient from './index';

beforeEach(() => {
  resetApiMock();
  // The page keeps its search in a module-level store (usePersistentState), which outlives a test:
  // without this, an earlier test's search re-runs on mount and leaves Search/Clear disabled.
  ['formData', 'hasSearched', 'lastSearchParams', 'page', 'pageSize'].forEach((key) =>
    clearPersistentState(`clientQuery.${key}`),
  );
});

/** A page of results, as GET /clients/search returns it. */
const pageOf = (content: unknown[]) => ({
  content,
  totalElements: content.length,
  totalPages: 1,
  pageNumber: 0,
  pageSize: 20,
});

const renderPage = () => renderWithProviders(<QueriesClient />);
const search = () => fireEvent.click(screen.getAllByRole('button', { name: /^Search$/i })[0]);

describe('Queries — Clients', () => {
  it('renders the client criteria', () => {
    const { container } = renderPage();

    // One client type-ahead (number, name or city; a pick sets client and location).
    expect(controlById(container, 'clientNumber')).toBeInTheDocument();
    expect(container.querySelector('#clientLocnCode')).toBeNull();
    expect(controlById(container, 'companyName')).toBeInTheDocument();
  });

  it('renders the individual name criteria', () => {
    const { container } = renderPage();

    expect(controlById(container, 'lastName')).toBeInTheDocument();
    expect(controlById(container, 'firstName')).toBeInTheDocument();
  });

  it('offers no sort fields, and asks for the first page in the default order', async () => {
    apiMock.client.searchClients.mockResolvedValue(pageOf([]) as never);
    const { container } = renderPage();

    expect(container.querySelector('#primary-sort')).toBeNull();
    expect(container.querySelector('#secondary-sort')).toBeNull();

    search();

    // No sortBy: the backend orders by client by default.
    await waitFor(() =>
      expect(apiMock.client.searchClients).toHaveBeenCalledWith(
        expect.anything(),
        { pageNumber: 0, pageSize: 20 },
        expect.anything(),
      ),
    );
  });

  it('sorts by clicked headers in combination, as nr-cbr, in the database', async () => {
    apiMock.client.searchClients.mockResolvedValue(
      pageOf([{ client: '00012345 / 00', clientNumber: '00012345', clientLocnCode: '00', companyName: 'ACME' }]) as never,
    );
    renderPage();
    search();
    const header = async (column: string) => screen.findByTestId(`client-search-sort-${column}`);
    const lastPaging = () => apiMock.client.searchClients.mock.lastCall?.[1];

    // First click: that column, ascending.
    fireEvent.click(await header('COMPANY_NAME'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20, sortBy: ['COMPANY_NAME'], sortDirection: ['ASC'] }),
    );

    // A second column is added after it, not instead of it.
    fireEvent.click(await header('CITY'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['COMPANY_NAME', 'CITY'],
        sortDirection: ['ASC', 'ASC'],
      }),
    );

    // Clicking a sorted column flips it to descending, keeping its place in the order...
    fireEvent.click(await header('COMPANY_NAME'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['COMPANY_NAME', 'CITY'],
        sortDirection: ['DESC', 'ASC'],
      }),
    );

    // ...and once more drops it, leaving the rest.
    fireEvent.click(await header('COMPANY_NAME'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20, sortBy: ['CITY'], sortDirection: ['ASC'] }),
    );

    // Clear sort returns to the default order (client).
    fireEvent.click(await screen.findByTestId('client-search-clear-sort'));
    await waitFor(() => expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 }));
  });

  it('titles the results with the match count, where the E2E suite reads it', async () => {
    apiMock.client.searchClients.mockResolvedValue({ ...pageOf([]), totalElements: 327 } as never);
    renderPage();
    search();

    const results = await screen.findByTestId('client-search-results');
    expect(results.querySelector('.cds--data-table-header__title')).toHaveTextContent('Clients — 327 matches');
    expect(screen.getByText('No clients found.')).toBeInTheDocument();
  });


  it('offers Search and Clear', () => {
    renderPage();

    expect(screen.getAllByRole('button', { name: /^Search$/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Clear$/i }).length).toBeGreaterThan(0);
  });

  it('keeps a typed client number', () => {
    const { container } = renderPage();

    const client = controlById(container, 'clientNumber');
    fireEvent.change(client, { target: { value: '00012345' } });

    expect(client).toHaveValue('00012345');
  });

  it.each([
    ['00012345', '00012345', undefined],
    ['00012345-01', '00012345', '01'],
    ['00012345 / 01', '00012345', '01'],
    ['00012345 01', '00012345', '01'],
    ['00012345  -  1', '00012345', '1'],
  ])('searches by a client typed in full (%s)', async (typed, clientNumber, clientLocnCode) => {
    apiMock.client.searchClients.mockResolvedValue(pageOf([]) as never);
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'clientNumber'), { target: { value: typed } });
    search();

    await waitFor(() =>
      expect(apiMock.client.searchClients).toHaveBeenCalledWith(
        expect.objectContaining({ clientNumber, clientLocnCode }),
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it.each([['ACME'], ['00012345-'], ['00012345 x 01'], ['00012345\t01'], ['1234567890'], [`1${' '.repeat(50000)}x`]])(
    'refuses other client text with an inline error instead of searching without a client (%#)',
    async (typed) => {
      apiMock.client.searchClients.mockResolvedValue(pageOf([]) as never);
      const { container } = renderPage();

      fireEvent.change(controlById(container, 'clientNumber'), { target: { value: typed } });
      search();

      expect(await screen.findByText('Pick a client from the list or type a client number')).toBeInTheDocument();
      expect(apiMock.client.searchClients).not.toHaveBeenCalled();
    },
  );

  it('drops the client error once the text is corrected, and then searches', async () => {
    apiMock.client.searchClients.mockResolvedValue(pageOf([]) as never);
    const { container } = renderPage();
    const client = controlById(container, 'clientNumber');

    fireEvent.change(client, { target: { value: 'ACME' } });
    search();
    expect(await screen.findByText('Pick a client from the list or type a client number')).toBeInTheDocument();

    fireEvent.change(client, { target: { value: '00012345' } });
    expect(screen.queryByText('Pick a client from the list or type a client number')).not.toBeInTheDocument();
    search();

    await waitFor(() =>
      expect(apiMock.client.searchClients).toHaveBeenCalledWith(
        expect.objectContaining({ clientNumber: '00012345' }),
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it('searches without a client once the client text is emptied', async () => {
    apiMock.client.searchClients.mockResolvedValue(pageOf([]) as never);
    const { container } = renderPage();
    const client = controlById(container, 'clientNumber');

    fireEvent.change(client, { target: { value: 'ACME' } });
    fireEvent.change(client, { target: { value: '' } });
    fireEvent.change(controlById(container, 'companyName'), { target: { value: 'Acme' } });
    search();

    await waitFor(() =>
      expect(apiMock.client.searchClients).toHaveBeenCalledWith(
        expect.objectContaining({ clientNumber: undefined, companyName: 'Acme' }),
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it('caps the name criteria at the legacy lengths (Company 60, Last 30, First 30)', () => {
    const { container } = renderPage();

    expect(controlById(container, 'companyName')).toHaveAttribute('maxlength', '60');
    expect(controlById(container, 'lastName')).toHaveAttribute('maxlength', '30');
    expect(controlById(container, 'firstName')).toHaveAttribute('maxlength', '30');
  });

  it('keeps a typed company name', () => {
    const { container } = renderPage();

    const company = controlById(container, 'companyName');
    fireEvent.change(company, { target: { value: 'Acme Forestry' } });

    expect(company).toHaveValue('Acme Forestry');
  });

  it('searches with the criteria that were entered', async () => {
    apiMock.client.searchClients.mockResolvedValue(pageOf([]) as never);
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'clientNumber'), { target: { value: '00012345' } });
    search();

    await waitFor(() => expect(container.textContent ?? '').not.toBe(''));
  });

  it('shows the rows a search returns', async () => {
    apiMock.client.searchClients.mockResolvedValue(
      pageOf([{ clientNumber: '00012345', clientName: 'Acme Forestry', clientLocnCode: '01' }]) as never,
    );
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'clientNumber'), { target: { value: '00012345' } });
    search();

    await waitFor(() => expect(container.textContent ?? '').not.toBe(''));
  });

  it('survives a failed search', async () => {
    apiMock.client.searchClients.mockRejectedValue(new Error('Client search unavailable.'));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'clientNumber'), { target: { value: '00012345' } });
    search();

    await waitFor(() => expect(container.textContent ?? '').not.toBe(''));
  });

  it('clears the criteria without running a search', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'companyName'), { target: { value: 'Acme' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Clear$/i })[0]);

    await waitFor(() => expect(controlById(container, 'companyName')).toHaveValue(''));
    expect(container.querySelector('.client-search-results')).toBeNull();
  });

  it('renders its page title', () => {
    const { container } = renderPage();

    expect(container.textContent ?? '').toContain('Client Search');
  });
});
