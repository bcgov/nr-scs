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

/** The view, with its in-place edit opened through "Edit Check Scale Details". */
const renderPage = () => {
  const result = renderWithProviders(<ViewCheckScale />, {
    route: '/check-scales/view/5',
    path: '/check-scales/view/:checkScaleId',
  });
  return result;
};

const loaded = async (container: HTMLElement) => {
  await userEvent.click(await screen.findByRole('button', { name: 'Edit Check Scale Details' }));
  await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveValue('TM1234'));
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
    expect(screen.queryByRole('button', { name: 'Edit Check Scale Details' })).not.toBeInTheDocument();
    expect(controlById(container, 'check-scale-type').tagName).toBe('SELECT');
  });

  it('fills the form from the loaded record', async () => {
    const { container } = renderPage();

    await loaded(container);
    expect(controlById(container, 'check-scaler-licence')).toBeInTheDocument();
    expect(controlById(container, 'original-scaler-licence')).toBeInTheDocument();
    expect(controlById(container, 'scale-site')).toHaveValue('SS-1');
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

  it('offers Cancel and Save changes in the form', async () => {
    const { container } = renderPage();

    await loaded(container);
    const form = within(screen.getByTestId('check-scale-edit-form'));
    expect(form.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(form.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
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
    expect(await screen.findByRole('button', { name: 'Edit Check Scale Details' })).toBeInTheDocument();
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
    await userEvent.click(within(screen.getByTestId('check-scale-edit-form')).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByTestId('check-scale-edit-form')).not.toBeInTheDocument();
    expect(controlById(container, 'check-scaler-comment')).toHaveValue('Within tolerance');
    await loaded(container);
    expect(controlById(container, 'check-scaler-comment')).toHaveValue('Within tolerance');
    expect(apiMock.checkScale.updateCheckScale).not.toHaveBeenCalled();
  });

  it('disables Edit for a legacy (LGCS) check scale', async () => {
    apiMock.checkScale.getCheckScale.mockResolvedValue(model({ ckscType: 'LGCS' }));
    renderPage();

    expect(await screen.findByRole('button', { name: 'Edit Check Scale Details' })).toBeDisabled();
  });

  it('surfaces a load failure instead of showing an empty form', async () => {
    apiMock.checkScale.getCheckScale.mockRejectedValue(new Error('Check scale not available.'));
    const { container } = renderPage();

    await waitFor(() => expect(apiMock.checkScale.getCheckScale).toHaveBeenCalled());
    expect(container.textContent ?? '').not.toContain('TM1234');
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

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveValue('TM1234'));
    expect(screen.getByTestId('check-scale-edit-form')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Check Scale Details' })).not.toBeInTheDocument();
  });

  it('Cancel leaves the record without saving and returns to the view address', async () => {
    renderEditRoute();

    const form = await screen.findByTestId('check-scale-edit-form');
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }));

    expect(apiMock.checkScale.updateCheckScale).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/check-scales/view/5', expect.objectContaining({ replace: true }));
  });

  it('opens a legacy (LGCS) record on its values, not in the editor', async () => {
    const { container } = renderEditRoute(model({ ckscType: 'LGCS' }));

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveValue('TM1234'));
    expect(screen.queryByTestId('check-scale-edit-form')).not.toBeInTheDocument();
  });
});
