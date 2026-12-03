import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearAllPersistentState } from '@/hooks/usePersistentState';

import QueriesScalerRiskAssessments from './index';

/** A page of results, as GET /scaler-risk-assessments/search returns it. */
const pageOf = (content: unknown[], totalElements = content.length) =>
  ({ content, totalElements, totalPages: 1, pageNumber: 0, pageSize: 20 }) as never;

const search = () => apiMock.scalerRiskAssessments.searchScalerRiskAssessmentsPage;

beforeEach(() => {
  resetApiMock();
  // The page keeps its last search in module-level state; start each test without one.
  clearAllPersistentState();
});

const renderPage = () => renderWithProviders(<QueriesScalerRiskAssessments />);

describe('Queries — Scaler Risk Assessments', () => {
  it('renders the risk assessment criteria', () => {
    const { container } = renderPage();

    expect(controlById(container, 'riskQuestionnaireId')).toBeInTheDocument();
    expect(controlById(container, 'riskTypeCode')).toBeInTheDocument();
    expect(controlById(container, 'completeInd')).toBeInTheDocument();
  });

  it('renders the scaler criteria', () => {
    const { container } = renderPage();

    expect(controlById(container, 'scalerLicenceNo')).toBeInTheDocument();
    expect(controlById(container, 'orgUnitNo')).toBeInTheDocument();
    expect(controlById(container, 'scalerLicenceTypeCode')).toBeInTheDocument();
  });

  it('renders the client criteria as a type-ahead', () => {
    const { container } = renderPage();

    expect(controlById(container, 'clientNumber')).toHaveAttribute('role', 'combobox');
    expect(container.querySelector('#clientLocnCode')).toBeNull();
  });

  it('lays the client out in one grid column, as the other criteria', () => {
    const { container } = renderPage();

    const client = container.querySelector('.scaler-risk-assessment__client-loc');
    expect(client).not.toBeNull();
    expect(client).not.toHaveClass('criteria-grid__wide');
    expect(container.querySelector('.criteria-grid__wide')).toBeNull();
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

  it('keeps a typed licence number', () => {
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

  it('shows the page heading', () => {
    renderPage();

    expect(screen.getAllByText('Scaler Risk Assessment Search').length).toBeGreaterThan(0);
  });

  it('shows no results until a search has been run', () => {
    renderPage();

    expect(screen.queryByTestId('scaler-risk-assessment-search-results')).toBeNull();
  });
});

/**
 * The Search button is type="button" inside a Form, and its click does not reach the handler in this
 * harness; submitting the form does, and that is the path the Enter key takes in the browser anyway.
 */
describe('Queries — Scaler Risk Assessments — searching', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('runs the search with the criteria that were entered', async () => {
    search().mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1234' } });
    submit(container);

    await waitFor(() => expect(search()).toHaveBeenCalled());
    const [params] = search().mock.calls[0];
    expect(params).toMatchObject({ scalerLicenceNo: 'S1234' });
    expect(params).not.toHaveProperty('primarySort');
  });

  it('shows the rows the search returns', async () => {
    search().mockResolvedValue(
      pageOf([
        { riskQuestionnaireId: 4242, scalerLicenceNo: 'S1234', codeDescription: 'High', versionNo: 1 },
      ]),
    );
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1234' } });
    submit(container);

    expect((await screen.findAllByText(/4242/)).length).toBeGreaterThan(0);
  });

  it('shows "No scaler risk assessments found." when nothing matches', async () => {
    search().mockResolvedValue(pageOf([]));
    const { container } = renderPage();

    submit(container);

    expect(await screen.findByText('No scaler risk assessments found.')).toBeInTheDocument();
  });

  it('reports a failed search', async () => {
    search().mockRejectedValue(new Error('Search unavailable.'));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1234' } });
    submit(container);

    expect((await screen.findAllByText(/Search failed|Search unavailable/)).length).toBeGreaterThan(0);
  });
});

describe('Queries — Scaler Risk Assessments — results, paging and header sort', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);
  const rows = [
    { riskQuestionnaireId: 723, scalerLicenceNo: '9710', clientName: 'CARDANI, FRIEDRICH' },
    { riskQuestionnaireId: 1012, scalerLicenceNo: '003A', clientName: 'TUGADE, TONIA' },
  ];
  const lastPaging = () => search().mock.lastCall?.[1];

  it('titles the results with the database total, and asks for the first page in assessment ID order', async () => {
    search().mockResolvedValue(pageOf(rows, 55));
    const { container } = renderPage();
    submit(container);

    const results = await screen.findByTestId('scaler-risk-assessment-search-results');
    expect(results.querySelector('.cds--data-table-header__title')).toHaveTextContent(
      'Scaler Risk Assessments — 55 matches',
    );
    const ids = [...container.querySelectorAll('.scaler-risk-assessment-search__cell-ASSESSMENT_ID')].map(
      (c) => c.textContent,
    );
    expect(ids).toEqual(['723', '1012']);
    // No sortBy: the backend orders by assessment ID by default.
    expect(lastPaging()).toEqual({ pageNumber: 0, pageSize: 20 });
  });

  it('sorts by clicked headers in combination, in the database', async () => {
    search().mockResolvedValue(pageOf(rows));
    const { container } = renderPage();
    submit(container);
    const header = async (column: string) =>
      screen.findByTestId(`scaler-risk-assessment-search-sort-${column}`);

    // Level ascending, then Client Name added after it, then flipped to descending.
    fireEvent.click(await header('LEVEL'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['LEVEL'],
        sortDirection: ['ASC'],
      }),
    );
    fireEvent.click(await header('CLIENT_NAME'));
    fireEvent.click(await header('CLIENT_NAME'));
    await waitFor(() =>
      expect(lastPaging()).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['LEVEL', 'CLIENT_NAME'],
        sortDirection: ['ASC', 'DESC'],
      }),
    );

    // Clear sort returns to the default order (assessment ID).
    fireEvent.click(await screen.findByTestId('scaler-risk-assessment-search-clear-sort'));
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
      'LICENCE_NUMBER',
      'SCALER_CLIENT',
      'REG_DIST',
      'CLIENT_NAME',
    ]) {
      expect(await screen.findByTestId(`scaler-risk-assessment-search-sort-${column}`)).toBeInTheDocument();
    }
  });
});
