import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));
vi.mock('@/context/theme/useTheme', () => ({
  useTheme: () => ({ theme: 'white', setTheme: () => undefined }),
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

beforeEach(() => {
  resetApiMock();
  apiMock.scalers.getScalerSummary.mockResolvedValue({
    scalerLicenceNo: 'S1234',
    legalFirstName: 'Jane',
    legalLastName: 'Smith',
  });
  apiMock.scalers.getScalerTombstone.mockResolvedValue({ scalerLicenceNo: 'S1234' });
});

describe('Scaler record — no Delete', () => {
  // A scaler is deleted from its Scaler Search result row (nr-cbr's Site Search), not from the record.
  it('has no Delete in the title bar, even for a role holding SCALER_DELETE', async () => {
    renderPage();

    await waitFor(() => expect(screen.getAllByText('Scaler S1234').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByRole('button', { name: /Edit Summary/ })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Delete$/ })).not.toBeInTheDocument();
  });

  it('has no Delete in the Summary card edit', async () => {
    apiMock.scalers.getScaler.mockResolvedValue({ scalerLicenceNo: 'S1234', licenceTypes: ['SCS'] });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /Edit Summary/ }));
    const form = await screen.findByTestId('scaler-edit-form');
    expect(within(form).queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });
});
