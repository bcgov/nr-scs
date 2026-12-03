import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));
vi.mock('@/context/theme/useTheme', () => ({
  useTheme: () => ({ theme: 'white', setTheme: () => undefined }),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mockNavigate,
}));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';

import ScalerViewPage from './index';

const renderPage = (roles?: string[]) =>
  renderWithProviders(<ScalerViewPage />, {
    route: '/scalers/S1234',
    path: '/scalers/:scalerLicenceNo',
    ...(roles ? { roles } : {}),
  });

/** The record's title-bar Delete (danger--tertiary, last in `page-title-actions`). */
const titleDelete = async () => {
  await waitFor(() => expect(document.querySelector('.page-title-actions')).not.toBeNull());
  return within(document.querySelector('.page-title-actions') as HTMLElement).getByRole('button', {
    // Carbon prefixes a danger button's name with a visually hidden "danger".
    name: /Delete$/,
  });
};

const confirmDialog = () => screen.getByTestId('scaler-delete-dialog');

beforeEach(() => {
  resetApiMock();
  mockNavigate.mockReset();
  apiMock.scalers.getScalerSummary.mockResolvedValue({
    scalerLicenceNo: 'S1234',
    legalFirstName: 'Jane',
    legalLastName: 'Smith',
  });
  apiMock.scalers.getScalerTombstone.mockResolvedValue({ scalerLicenceNo: 'S1234' });
});

describe('Scaler record — title Delete', () => {
  it('shows Delete in the title bar to a role holding SCALER_DELETE', async () => {
    renderPage();
    expect(await titleDelete()).toBeEnabled();
  });

  it('hides Delete from a role that may edit the scaler but not delete it', async () => {
    // A scaling manager: §C's "Summary – Edit" is RU for it, RUD only for the administrator.
    renderPage(['SCS_DIST_SCALING_MANAGER']);

    await waitFor(() => expect(screen.getAllByText('Scaler S1234').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByRole('button', { name: /Edit Summary/ })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Delete$/ })).not.toBeInTheDocument();
  });

  it('is not part of the Summary card edit', async () => {
    apiMock.scalers.getScaler.mockResolvedValue({ scalerLicenceNo: 'S1234', licenceTypes: ['SCS'] });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /Edit Summary/ }));
    const form = await screen.findByTestId('scaler-edit-form');
    expect(within(form).queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });

  it('asks first, and cancelling deletes nothing', async () => {
    renderPage();

    await userEvent.click(await titleDelete());
    expect(within(confirmDialog()).getByText('Are you sure you want to delete this record?')).toBeInTheDocument();
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByTestId('scaler-delete-dialog')).not.toBeInTheDocument());
    expect(apiMock.scalers.deleteScaler).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('deletes once confirmed and goes to the create form', async () => {
    apiMock.scalers.deleteScaler.mockResolvedValue(undefined);
    renderPage();

    await userEvent.click(await titleDelete());
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: /Delete$/ }));

    await waitFor(() => expect(apiMock.scalers.deleteScaler).toHaveBeenCalledWith('S1234', 'test-token'));
    expect(apiMock.scalers.deleteScaler).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/scalers/create'));
  });

  it('stays on the record with the child-record banner when the delete is blocked (400)', async () => {
    const message =
      'Database Exception: The record can not be deleted because there are associated records that exist.';
    apiMock.scalers.deleteScaler.mockRejectedValue({ response: { data: { code: 'BAD_REQUEST', message } } });
    renderPage();

    await userEvent.click(await titleDelete());
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: /Delete$/ }));

    await waitFor(() => expect(screen.getByTestId('scaler-delete-error')).toHaveTextContent(message));
    expect(screen.queryByTestId('scaler-delete-dialog')).not.toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalledWith('/scalers/create');
  });
});
