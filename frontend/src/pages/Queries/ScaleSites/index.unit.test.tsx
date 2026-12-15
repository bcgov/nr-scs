import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearAllPersistentState } from '@/hooks/usePersistentState';

import QueriesScaleSites from './index';

/** A page of results, as GET /scale-sites/search returns it. */
const pageOf = (content: unknown[], totalElements = content.length) =>
  ({ content, totalElements, totalPages: 1, pageNumber: 0, pageSize: 20 }) as never;

beforeEach(() => {
  resetApiMock();
  // The page keeps its last search in module-level state; start each test without one.
  clearAllPersistentState();
});

const renderPage = () => renderWithProviders(<QueriesScaleSites />);

describe('Queries — Scale Sites', () => {
  it('renders the search criteria fields', () => {
    const { container } = renderPage();

    expect(controlById(container, 'scaleSiteIdNmbr')).toBeInTheDocument();
    expect(controlById(container, 'siteName')).toBeInTheDocument();
    expect(controlById(container, 'orgUnitNo')).toBeInTheDocument();
  });

  it('renders the owner client type-ahead', () => {
    const { container } = renderPage();

    // One combo box for the client and its location (no separate Loc box, no Search dialog).
    expect(controlById(container, 'ownerClientNumber')).toHaveAttribute('role', 'combobox');
    expect(container.querySelector('#ownerClientLocnCode')).toBeNull();
  });

  it('offers the alternate search by inspection #', () => {
    const { container } = renderPage();

    // A field of the form now (nr-cbr layout), not an accordion panel.
    expect(screen.getByLabelText('Inspection #')).toBeInTheDocument();
    expect(controlById(container, 'inspectionId')).toBeInTheDocument();
  });

  it('has no primary / secondary sort selects (the results sort by their headers)', () => {
    const { container } = renderPage();

    expect(container.querySelector('#primary-sort')).toBeNull();
    expect(container.querySelector('#secondary-sort')).toBeNull();
  });

  it('lays the site owner out in one grid column, as the other criteria', () => {
    const { container } = renderPage();

    const owner = container.querySelector('.scale-site-search__client-loc');
    expect(owner).not.toBeNull();
    expect(owner).not.toHaveClass('criteria-grid__wide');
  });

  it('renders the scaling method type multi-select', () => {
    const { container } = renderPage();

    expect(controlById(container, 'method-types')).toBeInTheDocument();
  });

  it('keeps what is typed into the site number field', () => {
    const { container } = renderPage();

    const site = controlById(container, 'scaleSiteIdNmbr');
    fireEvent.change(site, { target: { value: 'SS-1' } });

    expect(site).toHaveValue('SS-1');
  });

  it('clears the criteria on Clear', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'siteName'), { target: { value: 'North Yard' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Clear$/i })[0]);

    await waitFor(() => expect(controlById(container, 'siteName')).toHaveValue(''));
  });

  it('shows the page heading', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Scale Site Search' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Queries' })).toBeInTheDocument();
  });

  it('shows no results until a search has been run', () => {
    renderPage();

    expect(screen.queryByText('Nothing to show yet!')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Scale Site #' })).toBeNull();
  });
});

/**
 * The Search button is type="button" inside a Form, and its click does not reach the handler in this
 * harness; submitting the form does, and that is the path the Enter key takes in the browser anyway.
 */
describe('Queries — Scale Sites — searching', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('runs the search with the criteria that were entered', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSitesPage).toHaveBeenCalled());
    const [params] = apiMock.scaleSites.searchScaleSitesPage.mock.calls[0];
    expect(JSON.stringify(params)).toContain('SS-1');
  });

  it('shows the rows the search returns', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf([{ scaleSiteIdNmbr: 'SS-1', siteName: 'North Yard', region: 'Coast', district: 'DCK' }]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    expect((await screen.findAllByText('North Yard')).length).toBeGreaterThan(0);
  });

  it('shows an empty result without crashing', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'NOPE' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSitesPage).toHaveBeenCalled());
    expect(screen.queryByText('North Yard')).not.toBeInTheDocument();
  });

  it('reports a failed search', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockRejectedValue(new Error('Search unavailable.'));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    expect((await screen.findAllByText(/Search failed|Search unavailable/)).length).toBeGreaterThan(0);
  });

});

describe('Queries — Scale Sites — results, paging and header sort', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);
  const rows = [
    { scaleSiteIdNmbr: 'SS-1', siteName: 'North Yard' },
    { scaleSiteIdNmbr: 'SS-2', siteName: 'South Yard' },
  ];
  const lastPaging = () => apiMock.scaleSites.searchScaleSitesPage.mock.lastCall?.[1];

  it('titles the results with the database total, and asks for the first page in site # order', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf(rows, 327));
    const { container } = renderPage();
    submit(container);

    const results = await screen.findByTestId('scale-site-search-results');
    expect(results.querySelector('.cds--data-table-header__title')).toHaveTextContent('Scale Sites — 327 matches');
    const sites = [...container.querySelectorAll('.scale-site-search__cell-SITE_NUMBER')].map((c) => c.textContent);
    expect(sites).toEqual(['SS-1', 'SS-2']);
    // No sortBy: the backend orders by site # by default.
    expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 });
  });

  it('sorts by clicked headers in combination, in the database', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf(rows));
    const { container } = renderPage();
    submit(container);
    const header = async (column: string) => screen.findByTestId(`scale-site-search-sort-${column}`);

    // Region ascending, then Site Owner added after it, then flipped to descending.
    fireEvent.click(await header('REGION'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20, sortBy: ['REGION'], sortDirection: ['ASC'] }),
    );
    fireEvent.click(await header('SITE_OWNER'));
    fireEvent.click(await header('SITE_OWNER'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['REGION', 'SITE_OWNER'],
        sortDirection: ['ASC', 'DESC'],
      }),
    );

    // Clear sort returns to the default order (site #).
    fireEvent.click(await screen.findByTestId('scale-site-search-clear-sort'));
    await waitFor(() => expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 }));
  });

  it('offers a sortable header for every column', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf(rows));
    const { container } = renderPage();
    submit(container);

    for (const column of ['SITE_NUMBER', 'SITE_NAME', 'REGION', 'DISTRICT', 'SITE_TYPE', 'SITE_OWNER']) {
      expect(await screen.findByTestId(`scale-site-search-sort-${column}`)).toBeInTheDocument();
    }
  });

  it('shows "No scale sites found." when nothing matches', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf([]));
    const { container } = renderPage();
    submit(container);

    expect(await screen.findByText('No scale sites found.')).toBeInTheDocument();
  });
});

describe('Queries — Scale Sites — search by inspection #', () => {
  // The Inspection # is a field of the form: filled in, Search looks the inspection up.
  const toInspectionMode = async (container: HTMLElement) => {
    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
  };
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('runs the parameter search when the inspection # is blank', async () => {
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    await toInspectionMode(container);
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSitesPage).toHaveBeenCalled());
    expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('rejects an inspection id that is not a positive whole number', async () => {
    const { container } = renderPage();

    await toInspectionMode(container);
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '-3' } });
    submit(container);

    await waitFor(() => expect(container.textContent ?? '').toMatch(/positive whole number|required/));
    expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('shows an invalid inspection id under its field once the field is left, before any Search', async () => {
    const { container } = renderPage();

    await toInspectionMode(container);
    const field = controlById(container, 'inspectionId');
    fireEvent.change(field, { target: { value: '-3' } });
    expect(screen.queryByText('Inspection id must be a positive whole number.')).not.toBeInTheDocument();

    fireEvent.focusOut(field);

    expect(await screen.findByText('Inspection id must be a positive whole number.')).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('looks the inspection up by number', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockResolvedValue([]);
    const { container } = renderPage();

    await toInspectionMode(container);
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).toHaveBeenCalled());
    expect(apiMock.scaleSiteInspections.searchScaleSiteInspection.mock.calls[0][0]).toBe(42);
  });
});

describe('Queries — Scale Sites — switching modes and inspection results', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('renders an inspection lookup result without crashing', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockResolvedValue([
      { scaleSiteIdNmbr: 'SS-9', siteName: 'Inspected Yard', region: 'Coast', district: 'DCK' },
    ]);
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).toHaveBeenCalled());
    expect(container.textContent ?? '').not.toBe('');
  });

  it('reports a failed inspection lookup', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockRejectedValue(new Error('Inspection lookup down.'));
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);

    expect((await screen.findAllByText(/Search failed|Inspection lookup down/)).length).toBeGreaterThan(0);
  });

  it('switches back to the parameter search once the inspection # is emptied', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockRejectedValue(new Error('Inspection lookup down.'));
    apiMock.scaleSites.searchScaleSitesPage.mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);
    await waitFor(() => expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).toHaveBeenCalled());

    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSitesPage).toHaveBeenCalled());
  });
});
