import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearAllPersistentState } from '@/hooks/usePersistentState';

import QueriesScaleSiteRiskAssessments from './index';

/** A page of results, as GET /scale-site-risk-assessments/search returns it. */
const pageOf = (content: unknown[], totalElements = content.length) =>
  ({ content, totalElements, totalPages: 1, pageNumber: 0, pageSize: 20 }) as never;

const search = () => apiMock.scaleSiteRiskAssessments.searchScaleSiteRiskAssessmentsPage;

beforeEach(() => {
  resetApiMock();
  // The page keeps its last search in module-level state; start each test without one.
  clearAllPersistentState();
});

const renderPage = () => renderWithProviders(<QueriesScaleSiteRiskAssessments />);

describe('Queries — Scale Site Risk Assessments', () => {
  it('renders the risk assessment criteria', () => {
    const { container } = renderPage();

    expect(controlById(container, 'riskQuestionnaireId')).toBeInTheDocument();
    expect(controlById(container, 'riskTypeCode')).toBeInTheDocument();
    expect(controlById(container, 'completeInd')).toBeInTheDocument();
  });

  it('renders the scale site criteria', () => {
    const { container } = renderPage();

    expect(controlById(container, 'scaleSiteIdNmbr')).toBeInTheDocument();
    expect(controlById(container, 'siteName')).toBeInTheDocument();
    expect(controlById(container, 'orgUnitNo')).toBeInTheDocument();
  });

  it('renders the owner client criteria as a type-ahead', () => {
    const { container } = renderPage();

    expect(controlById(container, 'ownerClientNumber')).toHaveAttribute('role', 'combobox');
    expect(container.querySelector('#ownerClientLocnCode')).toBeNull();
  });

  it('lays the site owner out in one grid column, as the other criteria', () => {
    const { container } = renderPage();

    const owner = container.querySelector('.scale-site-risk-assessment__client-loc');
    expect(owner).not.toBeNull();
    expect(owner).not.toHaveClass('criteria-grid__wide');
    expect(container.querySelector('.criteria-grid__wide')).toBeNull();
  });

  it('renders the scaling method multi-select', () => {
    const { container } = renderPage();

    expect(controlById(container, 'method-types')).toBeInTheDocument();
  });

  it('has no primary / secondary sort selects (the results sort by their headers)', () => {
    const { container } = renderPage();

    expect(container.querySelector('#primary-sort')).toBeNull();
    expect(container.querySelector('#secondary-sort')).toBeNull();
  });

  it('offers Search and Clear', () => {
    renderPage();

    expect(screen.getAllByRole('button', { name: /^Search$/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Clear$/i }).length).toBeGreaterThan(0);
  });

  it('keeps a typed site number', () => {
    const { container } = renderPage();

    const site = controlById(container, 'scaleSiteIdNmbr');
    fireEvent.change(site, { target: { value: 'SS-1' } });

    expect(site).toHaveValue('SS-1');
  });

  it('clears the criteria on reset', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'siteName'), { target: { value: 'North Yard' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Clear$/i })[0]);

    await waitFor(() => expect(controlById(container, 'siteName')).toHaveValue(''));
  });

  it('shows the page heading', () => {
    renderPage();

    expect(screen.getAllByText('Scale Site Risk Assessment Search').length).toBeGreaterThan(0);
  });

  it('shows no results until a search has been run', () => {
    renderPage();

    expect(screen.queryByTestId('scale-site-risk-assessment-search-results')).toBeNull();
  });
});

/**
 * The Search button is type="button" inside a Form, and its click does not reach the handler in this
 * harness; submitting the form does, and that is the path the Enter key takes in the browser anyway.
 */
describe('Queries — Scale Site Risk Assessments — searching', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('runs the search with the criteria that were entered', async () => {
    search().mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    await waitFor(() => expect(search()).toHaveBeenCalled());
    const [params] = search().mock.calls[0];
    expect(params).toMatchObject({ scaleSiteIdNmbr: 'SS-1' });
    expect(params).not.toHaveProperty('primarySort');
  });

  it('shows the rows the search returns', async () => {
    search().mockResolvedValue(
      pageOf([{ riskQuestionnaireId: 5151, scaleSiteIdNmbr: 'SS-1', versionNo: 2 }]),
    );
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    expect((await screen.findAllByText(/5151/)).length).toBeGreaterThan(0);
  });

  it('shows "No scale site risk assessments found." when nothing matches', async () => {
    search().mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    submit(container);

    expect(await screen.findByText('No scale site risk assessments found.')).toBeInTheDocument();
  });

  it('reports a failed search', async () => {
    search().mockRejectedValue(new Error('Search unavailable.'));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    expect((await screen.findAllByText(/Search failed|Search unavailable/)).length).toBeGreaterThan(0);
  });
});

describe('Queries — Scale Site Risk Assessments — results, paging and header sort', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);
  const rows = [
    { riskQuestionnaireId: 2822, scaleSiteIdNmbr: '424', siteName: 'DUNKLEY LUMBER' },
    { riskQuestionnaireId: 2829, scaleSiteIdNmbr: '77X', siteName: 'MIKE GO-GO SAWMILL' },
  ];
  const lastPaging = () => search().mock.lastCall?.[1];

  it('titles the results with the database total, and asks for the first page in assessment ID order', async () => {
    search().mockResolvedValue(pageOf(rows, 43));
    const { container } = renderPage();
    submit(container);

    const results = await screen.findByTestId('scale-site-risk-assessment-search-results');
    expect(results.querySelector('.cds--data-table-header__title')).toHaveTextContent(
      'Scale Site Risk Assessments — 43 matches',
    );
    const sites = [...container.querySelectorAll('.scale-site-risk-assessment-search__cell-SITE_NUMBER')].map(
      (c) => c.textContent,
    );
    expect(sites).toEqual(['424', '77X']);
    expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 });
  });

  it('sorts by clicked headers in combination, in the database', async () => {
    search().mockResolvedValue(pageOf(rows));
    const { container } = renderPage();
    submit(container);
    const header = async (column: string) =>
      screen.findByTestId(`scale-site-risk-assessment-search-sort-${column}`);

    // Reg / Dist ascending, then Site Owner added after it, then flipped to descending.
    fireEvent.click(await header('REG_DIST'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['REG_DIST'],
        sortDirection: ['ASC'],
      }),
    );
    fireEvent.click(await header('SITE_OWNER'));
    fireEvent.click(await header('SITE_OWNER'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['REG_DIST', 'SITE_OWNER'],
        sortDirection: ['ASC', 'DESC'],
      }),
    );

    // Clear sort returns to the default order (assessment ID).
    fireEvent.click(await screen.findByTestId('scale-site-risk-assessment-search-clear-sort'));
    await waitFor(() => expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 }));
  });

  it('offers a sortable header for every column', async () => {
    search().mockResolvedValue(pageOf(rows));
    const { container } = renderPage();
    submit(container);

    for (const column of [
      'ASSESSMENT_ID',
      'RATING',
      'RESPONSES',
      'LEVEL',
      'RANGE',
      'VERSION',
      'SITE_NUMBER',
      'SITE_NAME',
      'REG_DIST',
      'SITE_TYPE',
      'SITE_OWNER',
    ]) {
      expect(
        await screen.findByTestId(`scale-site-risk-assessment-search-sort-${column}`),
      ).toBeInTheDocument();
    }
  });
});
