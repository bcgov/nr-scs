import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';

import UpdateSummaryCheckScale from './index';

const model = (overrides: Record<string, unknown> = {}) => ({
  checkScaleId: 5,
  ckscType: 'LTSCS',
  checkScaleTypeCode: 'F',
  checkScalerLicenceNo: 'C1234',
  originalScalerLicenceNo: 'O1234',
  timberMark: 'TM1234',
  scaleSiteIdNmbr: 'SS-1',
  originalScaleDate: '2026-01-01',
  chkScaleDate: '2026-01-02',
  followedGoodPracticeInd: 'Y',
  originalWithinStandardInd: 'N',
  checkReplacesOriginalInd: 'N',
  partialInd: 'N',
  loadArrivalNumber: 'LA1',
  originalScaleReturnNo: 1,
  chkScaleReturnNo: 2,
  speciesSummary: [],
  ...overrides,
});

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.summaryCheckScale.getSummaryCheckScale.mockResolvedValue(model());
  // One static LOV per table key: species, product and grade each need their own codes, or the
  // cross-reference filter leaves the grade select with nothing but its blank option.
  apiMock.lov.getStaticLov.mockImplementation(async (params?: { tableKey?: string }) => {
    switch (params?.tableKey) {
      case 'SCALE_SPECIES_CODE':
        return [{ code: 'FIR', description: 'Douglas Fir' }];
      case 'SCALE_PRODUCT_CODE':
        return [{ code: 'XM', description: 'Christmas trees' }];
      case 'SCALE_GRADE_CODE':
        return [{ code: '1', description: 'Grade 1' }];
      case 'CHECK_SCALE_TYPE_CODE':
        return [{ code: 'F', description: 'Field' }];
      default:
        return [{ code: 'A', description: 'Option A' }];
    }
  });
  // FIR carries product XM with grade 1; a Log Tally row needs a grade once a species is chosen.
  apiMock.lov.getSpeciesProductGradeXref.mockResolvedValue([
    { scaleSpeciesCode: 'FIR', scaleProductCode: 'XM', scaleGradeCode: '1' },
  ]);
});

const renderPage = () =>
  renderWithProviders(<UpdateSummaryCheckScale />, {
    route: '/summary-check-scales/5/update',
    path: '/summary-check-scales/:checkScaleId/update',
  });

/** The record as it opens: read-only, its values as text. */
const viewLoaded = async () => {
  await screen.findByRole('button', { name: 'Edit Summary Check Scale' });
  await waitFor(() => expect(document.getElementById('timber-mark')).toHaveTextContent('TM1234'));
};

/** Opens the edit from the title bar and waits for the form to hold the record. */
const loaded = async (container: HTMLElement) => {
  await viewLoaded();
  await userEvent.click(screen.getByRole('button', { name: 'Edit Summary Check Scale' }));
  await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveValue('TM1234'));
};

describe('Update Summary Check Scale', () => {
  it('loads the summary check scale named in the route', async () => {
    renderPage();

    await waitFor(() =>
      expect(apiMock.summaryCheckScale.getSummaryCheckScale).toHaveBeenCalled(),
    );
  });

  it('fills the header from the loaded record', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'scale-site-number')).toHaveValue('SS-1');
    expect(controlById(container, 'load-arrival-number')).toHaveValue('LA1');
  });

  it('renders the return type choices', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'return-type-log-tally')).toBeInTheDocument();
    expect(controlById(container, 'return-type-sample-log-tally')).toBeInTheDocument();
    expect(controlById(container, 'return-type-special-forest-product')).toBeInTheDocument();
  });

  it('shows a locked Return Type (the record has SPG rows) as a ReadOnlyField, not disabled radios', async () => {
    apiMock.summaryCheckScale.getSummaryCheckScale.mockResolvedValue(
      model({
        speciesSummary: [
          { speciesCode: 'FIR', speciesGrade: '1', productCode: 'XM', orgPieces: 10, chkPieces: 11 },
        ],
      }),
    );
    const { container } = renderPage();

    await loaded(container);
    expect(container.querySelector('#return-type-log-tally')).toBeNull();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const value = controlById(container, 'return-type');
    expect(value.closest('.read-only-field')).not.toBeNull();
    expect(value).toHaveTextContent('Log Tally');
  });

  it('renders the indicator fields', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'followed-good-practices')).toBeInTheDocument();
    expect(controlById(container, 'original-within-standard')).toBeInTheDocument();
  });

  it('opens read-only, with Edit and Create Letter in the title bar', async () => {
    const { container } = renderPage();

    await viewLoaded();
    expect(screen.getByRole('button', { name: /Create Letter/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add$/i })).not.toBeInTheDocument();
    expect(container.querySelector('input#timber-mark')).toBeNull();
    expect(document.getElementById('scale-site-number')).toHaveTextContent('SS-1');
  });

  it('while editing, the title bar carries only Cancel and Save changes', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Create Letter/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Summary Check Scale' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reset$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Record/i })).not.toBeInTheDocument();
  });

  it('saves the header through the update endpoint', async () => {
    apiMock.summaryCheckScale.updateSummaryCheckScale.mockResolvedValue(model());
    const { container } = renderPage();

    await loaded(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(apiMock.summaryCheckScale.updateSummaryCheckScale).toHaveBeenCalled(),
    );
    // Back to the record, read-only.
    expect(await screen.findByRole('button', { name: 'Edit Summary Check Scale' })).toBeInTheDocument();
    expect(container.querySelector('input#timber-mark')).toBeNull();
  });

  it('reports a failed save', async () => {
    apiMock.summaryCheckScale.updateSummaryCheckScale.mockRejectedValue(
      new Error('Save refused.'),
    );
    const { container } = renderPage();

    await loaded(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(apiMock.summaryCheckScale.updateSummaryCheckScale).toHaveBeenCalled(),
    );
    // An API failure keeps the banner, and the form stays open.
    expect(await screen.findByText('Action failed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });

  it('a client-side validation failure shows under the fields, with no banner', async () => {
    const { container } = renderPage();

    await loaded(container);
    fireEvent.change(controlById(container, 'timber-mark'), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Timber Mark is required.')).toBeInTheDocument();
    expect(container.querySelector('.cds--inline-notification--error')).toBeNull();
    expect(screen.queryByText('Please fix the errors below.')).not.toBeInTheDocument();
    expect(apiMock.summaryCheckScale.updateSummaryCheckScale).not.toHaveBeenCalled();
  });

  it('shows the Load Arrival / Weigh Slip rule under that pair, not as a banner', async () => {
    const { container } = renderPage();

    await loaded(container);
    fireEvent.change(controlById(container, 'load-arrival-number'), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByTestId('summary-check-scale-load-weigh-error')).toHaveTextContent(
      'Either Load Arrival # or Weigh Slip # is required.',
    );
    expect(container.querySelector('.cds--inline-notification--error')).toBeNull();
  });

  it('deletes nothing without confirmation', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(apiMock.summaryCheckScale.deleteSummaryCheckScale).not.toHaveBeenCalled();
  });

  it('adds no SPG row merely by loading', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(apiMock.summaryCheckScale.addSpgRow).not.toHaveBeenCalled();
    expect(apiMock.summaryCheckScale.deleteSpgRow).not.toHaveBeenCalled();
  });

  it('surfaces a load failure', async () => {
    apiMock.summaryCheckScale.getSummaryCheckScale.mockRejectedValue(
      new Error('Summary check scale not available.'),
    );
    const { container } = renderPage();

    await waitFor(() =>
      expect(apiMock.summaryCheckScale.getSummaryCheckScale).toHaveBeenCalled(),
    );
    expect(container.textContent ?? '').not.toContain('TM1234');
  });

  it('shows an SPG row from the record', async () => {
    apiMock.summaryCheckScale.getSummaryCheckScale.mockResolvedValue(
      model({
        speciesSummary: [
          { speciesCode: 'FIR', speciesGrade: '1', productCode: 'XM', orgPieces: 10, chkPieces: 11 },
        ],
      }),
    );
    renderPage();
    await viewLoaded();

    // The species LOV is loaded, so the code renders with its description.
    expect((await screen.findAllByText(/Douglas Fir/)).length).toBeGreaterThan(0);
  });
});

describe('Update Summary Check Scale — species product grade rows', () => {
  const setRow = (container: HTMLElement, id: string, value: string) => {
    const el = container.querySelector(`#${id}`) as HTMLInputElement | null;
    if (el) {fireEvent.change(el, { target: { value } });}
  };
  const addButton = () => screen.getByRole('button', { name: /^Add$/i });

  it('refuses to add an empty row and reports what is missing', async () => {
    const { container } = renderPage();

    await loaded(container);
    await userEvent.click(addButton());

    expect((await screen.findAllByText(/is required/i)).length).toBeGreaterThan(0);
    expect(apiMock.summaryCheckScale.addSpgRow).not.toHaveBeenCalled();
  });

  it('adds a complete row through the SPG endpoint', async () => {
    apiMock.summaryCheckScale.addSpgRow.mockResolvedValue(model());
    const { container } = renderPage();

    await loaded(container);
    setRow(container, 'species', 'FIR');
    await waitFor(() =>
      expect((container.querySelector('#grade') as HTMLSelectElement | null)?.options.length ?? 0).toBeGreaterThan(1),
    );
    setRow(container, 'grade', '1');
    setRow(container, 'original-pieces', '10');
    setRow(container, 'check-pieces', '11');
    setRow(container, 'original-net-volume', '1.234');
    setRow(container, 'check-net-volume', '1.235');
    setRow(container, 'original-net-value', '100.00');
    setRow(container, 'check-net-value', '101.00');
    await userEvent.click(addButton());

    await waitFor(() => expect(apiMock.summaryCheckScale.addSpgRow).toHaveBeenCalled());
    expect(apiMock.summaryCheckScale.addSpgRow.mock.calls[0][0]).toBe('5');
  });

  it('reports a failed row add', async () => {
    apiMock.summaryCheckScale.addSpgRow.mockRejectedValue(new Error('Row refused.'));
    const { container } = renderPage();

    await loaded(container);
    setRow(container, 'species', 'FIR');
    await waitFor(() =>
      expect((container.querySelector('#grade') as HTMLSelectElement | null)?.options.length ?? 0).toBeGreaterThan(1),
    );
    setRow(container, 'grade', '1');
    setRow(container, 'original-pieces', '10');
    setRow(container, 'check-pieces', '11');
    setRow(container, 'original-net-volume', '1.234');
    setRow(container, 'check-net-volume', '1.235');
    setRow(container, 'original-net-value', '100.00');
    setRow(container, 'check-net-value', '101.00');
    await userEvent.click(addButton());

    expect((await screen.findAllByText(/Row refused\./i)).length).toBeGreaterThan(0);
  });
});

describe('Update Summary Check Scale — record actions', () => {
  it('carries no Delete Record: deleting the record is its list row\'s action', async () => {
    renderPage();

    await viewLoaded();
    expect(screen.queryByRole('button', { name: /Delete Record/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Letter/i })).toBeInTheDocument();
    expect(apiMock.summaryCheckScale.deleteSummaryCheckScale).not.toHaveBeenCalled();
  });

  it('navigates to the advisory letter for this check scale', async () => {
    renderPage();

    await viewLoaded();
    await userEvent.click(screen.getByRole('button', { name: /Create Letter/i }));

    // With the trail this record passes on, so the letter page leads back here.
    expect(navigate).toHaveBeenCalledWith(
      '/check-scales/5/advisory-letter',
      expect.objectContaining({ state: expect.objectContaining({ trail: expect.any(Array) }) }),
    );
  });

  it('Cancel drops the edits and returns to the record, without saving or leaving', async () => {
    const { container } = renderPage();

    await loaded(container);
    fireEvent.change(controlById(container, 'load-arrival-number'), { target: { value: 'CHANGED' } });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await viewLoaded();
    expect(document.getElementById('load-arrival-number')).toHaveTextContent('LA1');
    expect(apiMock.summaryCheckScale.updateSummaryCheckScale).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    // Editing again starts from the stored record.
    await userEvent.click(screen.getByRole('button', { name: 'Edit Summary Check Scale' }));
    await waitFor(() => expect(controlById(container, 'load-arrival-number')).toHaveValue('LA1'));
  });

  it('inlines server-side field errors from a refused save', async () => {
    apiMock.summaryCheckScale.updateSummaryCheckScale.mockRejectedValue({
      response: {
        status: 400,
        data: {
          message: 'Validation failed',
          fieldErrors: [{ field: 'timberMark', message: 'Timber Mark is not active.' }],
        },
      },
    });
    const { container } = renderPage();

    await loaded(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect((await screen.findAllByText('Timber Mark is not active.')).length).toBeGreaterThan(0);
    // Placed under its field: no banner.
    expect(container.querySelector('.cds--inline-notification--error')).toBeNull();
  });
});
