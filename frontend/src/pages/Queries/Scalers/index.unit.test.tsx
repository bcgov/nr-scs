import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

const notify = vi.fn();
vi.mock('@/context/notification/notificationBridge', () => ({ notify: (...args: unknown[]) => notify(...args) }));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearPersistentState } from '@/hooks/usePersistentState';

import QueriesScalers from './index';

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  notify.mockClear();
});

const renderPage = () => renderWithProviders(<QueriesScalers />);

/** A page of results, as GET /scalers/search returns it. */
const pageOf = (content: unknown[], totalElements = content.length) =>
  ({ content, totalElements, totalPages: 1, pageNumber: 0, pageSize: 20 }) as never;

/**
 * The page keeps a client-search modal mounted, which puts `cds--body--with-modal-open` on the
 * body; userEvent refuses to click through that, so this file drives the DOM with fireEvent.
 */
describe('Queries — Scalers', () => {
  it('renders the search criteria fields', () => {
    const { container } = renderPage();

    expect(controlById(container, 'scalerLicenceNo')).toBeInTheDocument();
    expect(controlById(container, 'legalFirstName')).toBeInTheDocument();
    expect(controlById(container, 'clientName')).toBeInTheDocument();
    expect(controlById(container, 'orgUnitNo')).toBeInTheDocument();
  });

  it('offers the criteria and the check scale # together, with no accordion', () => {
    const { container } = renderPage();

    expect(controlById(container, 'scalerLicenceNo')).toBeInTheDocument();
    expect(controlById(container, 'checkScaleIdDisplay')).toBeInTheDocument();
    expect(screen.queryByText('OR enter check scale #')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Search$/i }).length).toBeGreaterThan(0);
  });

  it('offers no sort fields: the results are sorted by their column headers', () => {
    const { container } = renderPage();

    expect(container.querySelector('#primary-sort')).toBeNull();
    expect(container.querySelector('#secondary-sort')).toBeNull();
  });

  it('keeps what is typed into the licence field', () => {
    const { container } = renderPage();

    const licence = controlById(container, 'scalerLicenceNo');
    fireEvent.change(licence, { target: { value: 'S1234' } });

    expect(licence).toHaveValue('S1234');
  });

  it('clears the criteria on reset', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1234' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Clear$/i })[0]);

    await waitFor(() => expect(controlById(container, 'scalerLicenceNo')).toHaveValue(''));
  });

  it('renders the check scale # field for the alternate search', () => {
    const { container } = renderPage();

    expect(controlById(container, 'checkScaleIdDisplay')).toBeInTheDocument();
  });

  it('shows the page title', () => {
    renderPage();

    expect(screen.getAllByText('Scaler Search').length).toBeGreaterThan(0);
  });
});

/**
 * The Search button is type="button" inside a Form, and its click does not reach the handler in this
 * harness; submitting the form does, and that is the path the Enter key takes in the browser anyway.
 */
describe('Queries — Scalers — searching', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('runs the search with the criteria that were entered', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1234' } });
    submit(container);

    await waitFor(() => expect(apiMock.scalers.searchScalers).toHaveBeenCalled());
    const [params] = apiMock.scalers.searchScalers.mock.calls[0];
    expect(JSON.stringify(params)).toContain('S1234');
  });

  it('shows the rows the search returns', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(
      pageOf([{ scalerLicenceNo: 'S1234', clientName: 'Acme Forestry', legalFirstName: 'Jane', orgUnitName: 'DCK' }]),
    );
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1234' } });
    submit(container);

    expect((await screen.findAllByText('Acme Forestry')).length).toBeGreaterThan(0);
  });

  it('shows an empty result without crashing', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'NOPE' } });
    submit(container);

    await waitFor(() => expect(apiMock.scalers.searchScalers).toHaveBeenCalled());
    expect(screen.queryByText('Acme Forestry')).not.toBeInTheDocument();
  });

  it('reports a failed search', async () => {
    apiMock.scalers.searchScalers.mockRejectedValue(new Error('Search unavailable.'));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1234' } });
    submit(container);

    expect((await screen.findAllByText(/Search failed|Search unavailable/)).length).toBeGreaterThan(0);
  });

});

describe('Queries — Scalers — results', () => {
  const rows = [
    { scalerLicenceNo: '9', clientName: 'SMITH', legalFirstName: 'ALEX' },
    { scalerLicenceNo: '10', clientName: 'BROWN', legalFirstName: 'SAM' },
    { scalerLicenceNo: '100', clientName: 'BROWN', legalFirstName: 'JO' },
  ];
  const licences = (container: HTMLElement) =>
    [...container.querySelectorAll('.scaler-search__cell-LICENCE')].map((cell) => cell.textContent);

  it('titles the results with the database total, and asks for the first page in licence order', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf(rows, 327));
    const { container } = renderPage();
    fireEvent.submit(container.querySelector('form')!);

    const results = await screen.findByTestId('scaler-search-results');
    expect(results.querySelector('.cds--data-table-header__title')).toHaveTextContent('Scalers — 327 matches');
    expect(licences(container)).toEqual(['9', '10', '100']);
    // No sortBy: the backend orders by licence # by default.
    expect(apiMock.scalers.searchScalers.mock.lastCall?.[1]).toEqual({ pageNumber: 0, pageSize: 20 });
  });

  it('sorts by clicked headers in combination, as nr-cbr, in the database', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf(rows));
    const { container } = renderPage();
    fireEvent.submit(container.querySelector('form')!);
    const header = async (column: string) => screen.findByTestId(`scaler-search-sort-${column}`);
    const lastPaging = () => apiMock.scalers.searchScalers.mock.lastCall?.[1];

    // Last Name ascending, then Licence # added after it, then flipped to descending.
    fireEvent.click(await header('LAST_NAME'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20, sortBy: ['LAST_NAME'], sortDirection: ['ASC'] }),
    );
    fireEvent.click(await header('LICENCE'));
    fireEvent.click(await header('LICENCE'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['LAST_NAME', 'LICENCE'],
        sortDirection: ['ASC', 'DESC'],
      }),
    );

    // Clear sort returns to the default order (licence #).
    fireEvent.click(await screen.findByTestId('scaler-search-clear-sort'));
    await waitFor(() => expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 }));
  });

  it('shows "No scalers found." when nothing matches', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf([]));
    const { container } = renderPage();
    fireEvent.submit(container.querySelector('form')!);

    expect(await screen.findByText('No scalers found.')).toBeInTheDocument();
  });
});

describe('Queries — Scalers — search by check scale #', () => {
  const searchByCheckScale = async (value: string) => {
    const view = renderPage();
    const { container } = view;
    // The check scale # is a field of the form now (no "OR enter check scale #" panel to open).
    await waitFor(() => expect(container.querySelector('#checkScaleIdDisplay')).not.toBeNull());
    fireEvent.change(controlById(container, 'checkScaleIdDisplay'), { target: { name: 'checkScaleIdDisplay', value } });
    fireEvent.submit(container.querySelector('form')!);
    return view;
  };

  it('shows a non-numeric check scale # once the field is left, before any Search', async () => {
    const { container } = renderPage();
    await waitFor(() => expect(container.querySelector('#checkScaleIdDisplay')).not.toBeNull());
    const field = controlById(container, 'checkScaleIdDisplay');

    fireEvent.change(field, { target: { name: 'checkScaleIdDisplay', value: 'abc' } });
    expect(screen.queryByText('Check Scale # must be a number.')).not.toBeInTheDocument();

    fireEvent.focusOut(field);

    expect(await screen.findByText('Check Scale # must be a number.')).toBeInTheDocument();
    expect(apiMock.checkScale.findCheckScale).not.toHaveBeenCalled();
  });

  it('opens the check scale when the number matches a record', async () => {
    apiMock.checkScale.findCheckScale.mockResolvedValue({ checkScaleId: 42 });

    await searchByCheckScale('42');

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/check-scales/view/42'));
    expect(apiMock.checkScale.findCheckScale).toHaveBeenCalledWith('42', expect.anything());
  });

  it('trims the entry and routes by the record id, not the typed text', async () => {
    apiMock.checkScale.findCheckScale.mockResolvedValue({ checkScaleId: 42 });

    await searchByCheckScale(' 0042 ');

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/check-scales/view/42'));
    expect(apiMock.checkScale.findCheckScale).toHaveBeenCalledWith('0042', expect.anything());
  });

  it('shows "No records were found." on the field and stays put when no check scale has that number', async () => {
    apiMock.checkScale.findCheckScale.mockResolvedValue(null);

    await searchByCheckScale('123');

    expect(await screen.findByText('No records were found.')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows "Check Scale # must be a number." without looking anything up for a non-numeric entry', async () => {
    await searchByCheckScale('ABC');

    expect(await screen.findByText('Check Scale # must be a number.')).toBeInTheDocument();
    expect(apiMock.checkScale.findCheckScale).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('clears the field error on Clear', async () => {
    const { container } = await searchByCheckScale('ABC');
    await screen.findByText('Check Scale # must be a number.');

    // The embedded client picker has its own buttons; use the page's action row.
    fireEvent.click(within(container.querySelector<HTMLElement>('.scaler-search__actions')!).getByRole('button', { name: 'Clear' }));

    await waitFor(() => expect(screen.queryByText('Check Scale # must be a number.')).not.toBeInTheDocument());
  });

  it('clears the field error once the number is edited', async () => {
    const { container } = await searchByCheckScale('ABC');
    await screen.findByText('Check Scale # must be a number.');

    fireEvent.change(controlById(container, 'checkScaleIdDisplay'), { target: { name: 'checkScaleIdDisplay', value: '1' } });

    expect(screen.queryByText('Check Scale # must be a number.')).not.toBeInTheDocument();
  });

  it('reports a failed lookup in the error banner rather than as a missing record', async () => {
    apiMock.checkScale.findCheckScale.mockRejectedValue(new Error('Network Error'));

    await searchByCheckScale('42');

    expect(await screen.findByText('Network Error')).toBeInTheDocument();
    expect(screen.queryByText('No records were found.')).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('runs the parameter search when the check scale # is left empty, as legacy did', async () => {
    await searchByCheckScale('  ');

    await waitFor(() => expect(apiMock.scalers.searchScalers).toHaveBeenCalled());
    expect(apiMock.checkScale.findCheckScale).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});


describe('Queries — Scalers — the Scaler (Client) type-ahead', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);
  const message = 'Pick a client from the list or type a client number';

  // The page keeps its search in a module-level store that outlives a test; an earlier test's search
  // would otherwise re-run on mount.
  beforeEach(() => {
    ['formData', 'lastSearchParams', 'page', 'pageSize', 'sortOrder'].forEach((key) =>
      clearPersistentState(`scalerQuery.${key}`),
    );
  });

  it.each([['ACME'], ['00012345-00'], ['123456789'], ['12a']])(
    'refuses other client text with an inline error instead of searching without a client (%s)',
    async (typed) => {
      apiMock.scalers.searchScalers.mockResolvedValue(pageOf([]));
      const { container } = renderPage();

      fireEvent.change(controlById(container, 'scalerClient'), { target: { value: typed } });
      submit(container);

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(apiMock.scalers.searchScalers).not.toHaveBeenCalled();
    },
  );

  it('searches by a client number typed in full', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerClient'), { target: { value: '00012345' } });
    submit(container);

    await waitFor(() =>
      expect(apiMock.scalers.searchScalers).toHaveBeenCalledWith(
        expect.objectContaining({ clientNumber: '00012345' }),
        expect.anything(),
        expect.anything(),
      ),
    );
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('drops the error once the text changes, and searches without a client once it is emptied', async () => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf([]));
    const { container } = renderPage();
    const client = controlById(container, 'scalerClient');

    fireEvent.change(client, { target: { value: 'ACME' } });
    submit(container);
    expect(await screen.findByText(message)).toBeInTheDocument();

    fireEvent.change(client, { target: { value: '' } });
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    submit(container);

    await waitFor(() =>
      expect(apiMock.scalers.searchScalers).toHaveBeenCalledWith(
        expect.objectContaining({ clientNumber: undefined }),
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it('shows text that is not a client once the field is left, before any Search', async () => {
    const { container } = renderPage();
    const client = controlById(container, 'scalerClient');

    fireEvent.change(client, { target: { value: 'ACME' } });
    expect(screen.queryByText(message)).not.toBeInTheDocument();

    fireEvent.focusOut(client);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(apiMock.scalers.searchScalers).not.toHaveBeenCalled();
  });

  it('clears the error on Clear', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerClient'), { target: { value: 'ACME' } });
    submit(container);
    expect(await screen.findByText(message)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Clear$/i }));

    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });
});

describe('Queries — Scalers — Delete from a result row (nr-cbr Site Search)', () => {
  const row = { scalerLicenceNo: '123A', clientName: 'SMITH', legalFirstName: 'ALEX' };
  const search = async (roles?: string[]) => {
    apiMock.scalers.searchScalers.mockResolvedValue(pageOf([row]));
    const { container } = renderWithProviders(<QueriesScalers />, roles ? { roles } : {});
    fireEvent.submit(container.querySelector('form')!);
    await screen.findByTestId('scaler-search-results');
    return container;
  };
  const dialog = () => screen.getByTestId('scaler-delete-dialog');
  const confirm = () =>
    // Carbon prefixes a danger button's name with a visually hidden "danger".
    fireEvent.click(within(dialog()).getByRole('button', { name: /Delete$/ }));

  it('draws an Actions column with Delete for a role holding SCALER_DELETE', async () => {
    await search();

    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
    expect(screen.getByTestId('scaler-delete-123A')).toHaveTextContent('Delete scaler 123A');
  });

  it('draws no Actions column for a role that may not delete', async () => {
    await search(['SCS_DIST_SCALING_MANAGER']);

    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('scaler-delete-123A')).not.toBeInTheDocument();
  });

  it('asks first, and cancelling deletes nothing', async () => {
    await search();

    fireEvent.click(screen.getByTestId('scaler-delete-123A'));
    // nr-cbr's Site Search delete wording.
    expect(
      within(dialog()).getByText('Are you sure you would like to delete scaler 123A? This cannot be undone.'),
    ).toBeInTheDocument();
    expect(within(dialog()).getByText('Delete scaler')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByTestId('scaler-delete-dialog')).not.toBeInTheDocument());
    expect(apiMock.scalers.deleteScaler).not.toHaveBeenCalled();
  });

  it('deletes once confirmed, says so, and runs the search again', async () => {
    apiMock.scalers.deleteScaler.mockResolvedValue(undefined);
    await search();
    const searchesBefore = apiMock.scalers.searchScalers.mock.calls.length;

    fireEvent.click(screen.getByTestId('scaler-delete-123A'));
    confirm();

    await waitFor(() => expect(apiMock.scalers.deleteScaler).toHaveBeenCalledWith('123A', 'test-token'));
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', title: 'Scaler 123A deleted' })),
    );
    await waitFor(() => expect(apiMock.scalers.searchScalers.mock.calls.length).toBeGreaterThan(searchesBefore));
    expect(screen.queryByTestId('scaler-delete-dialog')).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  // nr-cbr's site delete pattern: the server checks first and refuses with a 409 naming what is in the
  // way, which the notification shows as it is.
  it("keeps the row and shows the server's reason when the delete is blocked (409)", async () => {
    const message = 'Scaler 123A has 2 authorizations and 1 performance remark and cannot be deleted.';
    apiMock.scalers.deleteScaler.mockRejectedValue({
      response: { status: 409, data: { code: 'CONFLICT', message } },
    });
    await search();

    fireEvent.click(screen.getByTestId('scaler-delete-123A'));
    confirm();

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'error', title: 'The scaler was not deleted', subtitle: message }),
      ),
    );
    expect(screen.queryByTestId('scaler-delete-dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('scaler-delete-123A')).toBeInTheDocument();
  });
});
