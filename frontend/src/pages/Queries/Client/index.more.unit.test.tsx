import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/context/activeClient/useActiveClient', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/context/activeClient/useActiveClient');
  return { ...actual, useActiveClient: () => ({ activeClient: '00012345' }) };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearPersistentState } from '@/hooks/usePersistentState';

import QueriesClient from './index';

const rows = [
  { clientNumber: '00012345', clientName: 'Acme Forestry', clientLocnCode: '01' },
  { clientNumber: '00099999', clientName: 'Birch Ltd', clientLocnCode: '02' },
];

beforeEach(() => {
  resetApiMock();
  // The page keeps its search in a module-level store (usePersistentState), which outlives a test:
  // without this, an earlier test's search re-runs on mount and leaves Search/Clear disabled.
  ['formData', 'hasSearched', 'lastSearchParams', 'page', 'pageSize'].forEach((key) =>
    clearPersistentState(`clientQuery.${key}`),
  );
  apiMock.client.searchClients.mockResolvedValue({
    content: rows,
    totalElements: rows.length,
    totalPages: 1,
    pageNumber: 0,
    pageSize: 20,
  } as never);
});

const search = () => fireEvent.click(screen.getAllByRole('button', { name: /^Search$/i })[0]);

describe('Queries — Clients — as a picker', () => {
  it('turns each client into a choice and hands the chosen one back', async () => {
    const onClientSelect = vi.fn();
    const { container } = renderWithProviders(<QueriesClient modalMode hidePageTitle onClientSelect={onClientSelect} />);

    fireEvent.change(controlById(container, 'companyName'), { target: { value: 'Birch' } });
    search();

    const choice = await screen.findByRole('button', { name: /Birch Ltd|00099999/ });
    fireEvent.click(choice);

    expect(onClientSelect).toHaveBeenCalledWith(expect.objectContaining({ clientNumber: '00099999' }));
    expect(screen.queryByText('Queries - Client')).not.toBeInTheDocument();
  });

  it('shows plain text rather than choices on the standalone page', async () => {
    const { container } = renderWithProviders(<QueriesClient />);

    fireEvent.change(controlById(container, 'companyName'), { target: { value: 'Acme' } });
    search();

    await waitFor(() => expect(apiMock.client.searchClients).toHaveBeenCalled());
    await waitFor(() => expect(container.textContent).toMatch(/Acme Forestry|00012345/));
    expect(screen.queryByRole('button', { name: /Acme Forestry|00012345/ })).not.toBeInTheDocument();
  });
});

describe('Queries — Clients — more', () => {
  it('lists a client-restricted user their own client straight away, with no search form', async () => {
    const { container } = renderWithProviders(<QueriesClient />, { roles: ['SCS_INDUSTRY_SCALER'], clientNumbers: ['00012345'] });

    // Named in the header; no criteria and no Search, since there is only the one client to list.
    expect(await screen.findByText('Client locations of: 00012345')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Client' })).toBeInTheDocument();
    expect(screen.queryByText('Client Search')).not.toBeInTheDocument();
    expect(container.querySelector('#clientNumber')).toBeNull();
    expect(container.querySelector('#companyName')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Search$/i })).not.toBeInTheDocument();

    // Its locations are listed straight away, for the user's own client.
    await waitFor(() =>
      expect(apiMock.client.searchClients).toHaveBeenLastCalledWith(
        expect.objectContaining({ clientNumber: '00012345' }),
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it('lets a failed search be dismissed', async () => {
    apiMock.client.searchClients.mockRejectedValue(new Error('Search exploded.'));
    const { container } = renderWithProviders(<QueriesClient />);

    fireEvent.change(controlById(container, 'companyName'), { target: { value: 'Acme' } });
    search();
    await screen.findAllByText('Search failed');

    fireEvent.click(screen.getAllByRole('button', { name: /close notification/i })[0]);

    await waitFor(() => expect(screen.queryByText('Search failed')).not.toBeInTheDocument());
  });

  it('shows the criteria up front, and no results table until a search is run', () => {
    const { container } = renderWithProviders(<QueriesClient />);

    expect(controlById(container, 'companyName')).toBeInTheDocument();
    expect(container.querySelector('.client-search-results')).toBeNull();
  });
});

describe('Queries — Clients — the Client type-ahead', () => {
  const message = 'Pick a client from the list or type a client number';

  it('shows text that is not a client once the field is left, before any Search', async () => {
    const { container } = renderWithProviders(<QueriesClient />);
    const client = controlById(container, 'clientNumber');

    fireEvent.change(client, { target: { value: 'ACME' } });
    expect(screen.queryByText(message)).not.toBeInTheDocument();

    fireEvent.focusOut(client);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(apiMock.client.searchClients).not.toHaveBeenCalled();
  });

  it('refuses the Search with the same inline error', async () => {
    const { container } = renderWithProviders(<QueriesClient />);

    fireEvent.change(controlById(container, 'clientNumber'), { target: { value: 'ACME' } });
    search();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(apiMock.client.searchClients).not.toHaveBeenCalled();
  });
});
