import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/config/tests/renderWithProviders';

import RiskAssessmentSearchLayout, { type RiskAssessmentResults } from './RiskAssessmentSearchLayout';

type Row = { id: string; level: string };

const results: RiskAssessmentResults<Row, 'LEVEL'> = {
  testId: 'ra-search',
  emptyText: 'No risk assessments found.',
  columns: [{ column: 'LEVEL', label: 'Level', value: (row) => row.level }],
  rows: [{ id: '1', level: 'High' }],
  rowKey: (row) => row.id,
  totalItems: 1,
  loading: false,
  error: false,
  page: 0,
  pageSize: 20,
  onPageChange: vi.fn(),
  sort: [],
  onSortChange: vi.fn(),
};

const baseProps = {
  pageClassName: 'scaler-risk-assessment-page',
  formClassName: 'scaler-risk-assessment-form',
  notificationClassName: 'scaler-risk-assessment-notification',
  resultsClassName: 'scaler-risk-assessment-results',
  title: 'Scaler Risk Assessment Search',
  subtitle: 'Search scaler risk assessments by parameters.',
  breadCrumbs: [{ name: 'Queries', path: '/client' }],
  lovError: null,
  serverError: null,
  onDismissServerError: vi.fn(),
  hasSearched: true,
  resultsTitle: 'Scaler Risk Assessments',
  disabled: false,
  riskQuestionnaireId: '',
  riskTypeCode: '',
  completeInd: '',
  riskLevelOptions: [{ value: 'H', label: 'High' }],
  onInputChange: vi.fn(),
  children: <div data-testid="own-filters" />,
  onSubmit: vi.fn((e: React.FormEvent) => e.preventDefault()),
  onReset: vi.fn(),
  results,
};

describe('RiskAssessmentSearchLayout', () => {
  it('renders the three filters both screens share', () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} />);

    expect(screen.getByLabelText('Assessment ID')).toBeInTheDocument();
    expect(screen.getByLabelText('Level')).toBeInTheDocument();
    expect(screen.getByLabelText('Complete')).toBeInTheDocument();
  });

  it("renders the screen's own filters alongside the shared ones", () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} />);

    expect(screen.getByTestId('own-filters')).toBeInTheDocument();
  });

  it('offers only Yes/No plus a blank for Complete', () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} />);

    const complete = screen.getByLabelText('Complete');
    expect([...complete.querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      '',
      'Yes',
      'No',
    ]);
  });

  it('populates Level from the supplied LOV options', () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} />);

    expect(screen.getByRole('option', { name: 'High' })).toBeInTheDocument();
  });

  it('submits through the form rather than a button click handler', () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('calls onReset from the Clear button', () => {
    const onReset = vi.fn();
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} onReset={onReset} />);

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('shows the LOV failure notice when dropdowns could not load', () => {
    renderWithProviders(
      <RiskAssessmentSearchLayout {...baseProps} lovError="LOV service down" />,
    );

    expect(screen.getByText('Could not load dropdown options')).toBeInTheDocument();
    expect(screen.getByText('LOV service down')).toBeInTheDocument();
  });

  it('shows a dismissible search failure', () => {
    const onDismissServerError = vi.fn();
    renderWithProviders(
      <RiskAssessmentSearchLayout
        {...baseProps}
        serverError="Search blew up"
        onDismissServerError={onDismissServerError}
      />,
    );

    expect(screen.getByText('Search failed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onDismissServerError).toHaveBeenCalled();
  });

  it('disables the actions and the shared filters while busy', () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} disabled />);

    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
    expect(screen.getByLabelText('Assessment ID')).toBeDisabled();
  });

  it('renders the results table with the supplied headers, titled with the count', () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} />);

    expect(screen.getByRole('columnheader', { name: /Level/ })).toBeInTheDocument();
    expect(screen.getByTestId('ra-search-results')).toHaveTextContent('Scaler Risk Assessments — 1 match');
  });

  it('has no primary / secondary sort selects: the results sort by their headers', () => {
    const { container } = renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} />);

    expect(container.querySelector('#primary-sort')).toBeNull();
    expect(container.querySelector('#secondary-sort')).toBeNull();
    expect(screen.getByTestId('ra-search-sort-LEVEL')).toBeInTheDocument();
  });

  it('hands a header click to the screen as the next sort', () => {
    const onSortChange = vi.fn();
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} results={{ ...results, onSortChange }} />);

    fireEvent.click(screen.getByTestId('ra-search-sort-LEVEL'));

    expect(onSortChange).toHaveBeenCalledWith([{ column: 'LEVEL', direction: 'ASC' }]);
  });

  it('shows the empty text when the search found nothing', () => {
    renderWithProviders(
      <RiskAssessmentSearchLayout {...baseProps} results={{ ...results, rows: [], totalItems: 0 }} />,
    );

    expect(screen.getByText('No risk assessments found.')).toBeInTheDocument();
  });

  it('shows no rows for a failed search, only its banner', () => {
    renderWithProviders(
      <RiskAssessmentSearchLayout {...baseProps} serverError="Down" results={{ ...results, error: true }} />,
    );

    expect(screen.queryByTestId('ra-search-results')).toBeNull();
    expect(screen.getByText('Search failed')).toBeInTheDocument();
  });

  it('shows no results until a search has been run', () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} hasSearched={false} />);

    expect(screen.queryByRole('columnheader', { name: /Level/ })).toBeNull();
    expect(screen.queryByText('Nothing to show yet!')).toBeNull();
  });

  it('renders the Queries breadcrumb as a link', () => {
    renderWithProviders(<RiskAssessmentSearchLayout {...baseProps} />);

    expect(screen.getByRole('link', { name: 'Queries' })).toBeInTheDocument();
  });
});
