import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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

import EditCheckScaleRoute from '@/pages/Edit/CheckScale';

import ViewCheckScale from './index';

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
  loadArrivalNumber: 'LA1',
  originalScaleReturnNo: 1,
  chkScaleReturnNo: 2,
  originalScaleNetValue: 1000,
  checkScaleNetValue: 1010,
  chkScalerCommentTxt: 'Within tolerance',
  speciesSummary: [],
  ...overrides,
});

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.checkScale.getCheckScale.mockResolvedValue(model());
});

/** The view, with its in-place edit opened through "Edit Check Scale". */
const renderPage = () => {
  const result = renderWithProviders(<ViewCheckScale />, {
    route: '/check-scales/view/5',
    path: '/check-scales/view/:checkScaleId',
  });
  return result;
};

const loaded = async (container: HTMLElement) => {
  await userEvent.click(await screen.findByRole('button', { name: 'Edit Check Scale' }));
  await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
  expect(screen.getByTestId('check-scale-edit-form')).toBeInTheDocument();
};

describe('Check Scale — edit in place', () => {
  it('loads the check scale named in the route', async () => {
    renderPage();

    await waitFor(() => expect(apiMock.checkScale.getCheckScale).toHaveBeenCalled());
  });

  it('turns the cards into the form in place, hiding the Edit button while editing', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(screen.queryByRole('button', { name: 'Edit Check Scale' })).not.toBeInTheDocument();
    expect(controlById(container, 'check-scale-type').tagName).toBe('SELECT');
  });

  it('fills the form from the loaded record', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'check-scaler-licence')).toBeInTheDocument();
    expect(controlById(container, 'original-scaler-licence')).toBeInTheDocument();
    expect(controlById(container, 'scale-site')).toHaveTextContent('SS-1');
  });

  it('marks Net Value required, as legacy does with its red asterisk', async () => {
    const { container } = renderPage();

    await loaded(container);
    const form = within(screen.getByTestId('check-scale-edit-form'));
    for (const label of ['Original Net Value', 'Check Net Value']) {
      expect(form.getByText(label).querySelector('.scs__required')?.textContent).toBe('*');
    }
  });

  it('renders the tally fields', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'ddn-check')).toBeInTheDocument();
    expect(controlById(container, 'ddv-check')).toBeInTheDocument();
    expect(controlById(container, 'ddn-orig')).toBeInTheDocument();
    expect(controlById(container, 'ddv-orig')).toBeInTheDocument();
  });

  it('renders the indicator fields', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'followed-good-practices')).toBeInTheDocument();
    expect(controlById(container, 'original-within-standard')).toBeInTheDocument();
    expect(controlById(container, 'check-replaces-original')).toBeInTheDocument();
  });

  it('renders the sampling fields', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'population')).toBeInTheDocument();
    expect(controlById(container, 'stratum')).toBeInTheDocument();
  });

  it('offers only Cancel and Save changes, in the title bar, while editing', async () => {
    const { container } = renderPage();

    await loaded(container);
    // The edit covers the whole page: its buttons are the title bar's, none under the form.
    const titleActions = container.querySelector('.page-title-actions') as HTMLElement;
    expect(within(titleActions).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Cancel',
      'Save changes',
    ]);
    expect(within(titleActions).getByRole('button', { name: 'Cancel' })).toHaveClass('cds--btn--secondary');
    expect(within(titleActions).getByRole('button', { name: 'Save changes' })).toHaveClass('cds--btn--primary');
    const form = within(screen.getByTestId('check-scale-edit-form'));
    expect(form.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(form.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    // The record actions are hidden while editing.
    expect(screen.queryByRole('button', { name: 'Create Letter' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Check Scale' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Record/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reset$/i })).not.toBeInTheDocument();
  });

  it('saves the record through the update endpoint', async () => {
    apiMock.checkScale.updateCheckScale.mockResolvedValue(model());
    const { container } = renderPage();

    await loaded(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(apiMock.checkScale.updateCheckScale).toHaveBeenCalled());
    // Back to the values, refetched, with the Edit button again.
    expect(await screen.findByRole('button', { name: 'Edit Check Scale' })).toBeInTheDocument();
    expect(screen.queryByTestId('check-scale-edit-form')).not.toBeInTheDocument();
    await waitFor(() => expect(apiMock.checkScale.getCheckScale).toHaveBeenCalledTimes(2));
  });

  it('reports a failed save', async () => {
    apiMock.checkScale.updateCheckScale.mockRejectedValue(new Error('Save refused.'));
    const { container } = renderPage();

    await loaded(container);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(apiMock.checkScale.updateCheckScale).toHaveBeenCalled());
    expect(await screen.findByText('Save failed')).toBeInTheDocument();
    // The form stays open with what was typed.
    expect(screen.getByTestId('check-scale-edit-form')).toBeInTheDocument();
  });

  it('drops what was typed on Cancel; Edit again re-seeds from the record', async () => {
    const { container } = renderPage();

    await loaded(container);
    fireEvent.change(controlById(container, 'check-scaler-comment'), { target: { value: 'CHANGED' } });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByTestId('check-scale-edit-form')).not.toBeInTheDocument();
    expect(controlById(container, 'check-scaler-comment')).toHaveTextContent('Within tolerance');
    // The view's title bar is back: Edit and the record actions.
    expect(screen.getByRole('button', { name: 'Create Letter' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Delete$/ })).toBeInTheDocument();
    await loaded(container);
    expect(controlById(container, 'check-scaler-comment')).toHaveValue('Within tolerance');
    expect(apiMock.checkScale.updateCheckScale).not.toHaveBeenCalled();
  });

  it('offers no Edit for a legacy (LGCS) check scale', async () => {
    apiMock.checkScale.getCheckScale.mockResolvedValue(model({ ckscType: 'LGCS' }));
    renderPage();

    expect(await screen.findByTestId('check-scale-legacy-tag')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Check Scale' })).not.toBeInTheDocument();
  });

  it('makes inputs only of what can change; the rest stay read-only values', async () => {
    const { container } = renderPage();

    await loaded(container);
    const form = screen.getByTestId('check-scale-edit-form');
    const controls = Array.from(form.querySelectorAll('input, select, textarea')).map((c) => c.id);
    expect(controls.sort()).toEqual(
      [
        'check-net',
        'check-scale-type',
        'check-scaler-comment',
        'followed-good-practices',
        'orig-net',
        'original-within-standard',
      ].sort(),
    );
    for (const id of [
      'ddn-check',
      'ddv-check',
      'ddn-orig',
      'ddv-orig',
      'check-scaler-licence',
      'original-scaler-licence',
      'second-scaler-licence',
      'load-arrival',
      'weigh-slip',
      'timber-mark',
      'scale-site',
      'check-replaces-original',
      'population',
      'stratum',
      'year',
      'orig-date',
      'check-date',
      'orig-return',
      'check-return',
      'orig-tops',
      'check-tops',
      'orig-butts',
      'check-butts',
      'orig-length',
      'check-length',
    ]) {
      expect(controlById(container, id)).toHaveClass('read-only-field__value');
    }
    // Editing, the licences are numbers, not links away from the form.
    expect(form.querySelector('a')).toBeNull();
  });

  it('surfaces a load failure instead of showing an empty form', async () => {
    apiMock.checkScale.getCheckScale.mockRejectedValue(new Error('Check scale not available.'));
    const { container } = renderPage();

    await waitFor(() => expect(apiMock.checkScale.getCheckScale).toHaveBeenCalled());
    expect(container.textContent ?? '').not.toContain('TM1234');
  });

  it('refuses to save an invalid record from the title bar, and keeps the edit open', async () => {
    const { container } = renderPage();

    await loaded(container);
    fireEvent.change(controlById(container, 'check-scale-type'), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Check Scale Type is required.')).toBeInTheDocument();
    expect(apiMock.checkScale.updateCheckScale).not.toHaveBeenCalled();
    expect(screen.getByTestId('check-scale-edit-form')).toBeInTheDocument();
  });

  it('shows a field\'s error once the field is left, before Save changes', async () => {
    const { container } = renderPage();

    await loaded(container);
    fireEvent.change(controlById(container, 'orig-net'), { target: { value: 'abc' } });
    // Still in the field: quiet until it is left.
    expect(screen.queryByText('Original Scale Net Value must be a number.')).not.toBeInTheDocument();

    fireEvent.focusOut(controlById(container, 'orig-net'));

    expect(screen.getByText('Original Scale Net Value must be a number.')).toBeInTheDocument();
    expect(apiMock.checkScale.updateCheckScale).not.toHaveBeenCalled();
  });

  it('does not save merely by loading', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(apiMock.checkScale.updateCheckScale).not.toHaveBeenCalled();
  });
});

describe('Check Scale — the edit route', () => {
  const renderEditRoute = (model_ = model()) => {
    apiMock.checkScale.getCheckScale.mockResolvedValue(model_);
    return renderWithProviders(<EditCheckScaleRoute />, {
      route: '/check-scales/edit/5',
      path: '/check-scales/edit/:checkScaleId',
    });
  };

  it('opens the view with the edit in place already open', async () => {
    const { container } = renderEditRoute();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    expect(screen.getByTestId('check-scale-edit-form')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Check Scale' })).not.toBeInTheDocument();
  });

  it('Cancel leaves the record without saving and returns to the view address', async () => {
    renderEditRoute();

    await screen.findByTestId('check-scale-edit-form');
    // The title bar's Cancel: the old route opens straight into the title-bar edit state.
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(apiMock.checkScale.updateCheckScale).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/check-scales/view/5', expect.objectContaining({ replace: true }));
  });

  it('opens a legacy (LGCS) record on its values, not in the editor', async () => {
    const { container } = renderEditRoute(model({ ckscType: 'LGCS' }));

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    expect(screen.queryByTestId('check-scale-edit-form')).not.toBeInTheDocument();
  });
});
