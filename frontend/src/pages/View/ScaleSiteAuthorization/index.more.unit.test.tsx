import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';

import ViewScaleSiteAuthorization from './index';

const authorization = (overrides: Record<string, unknown> = {}) => ({
  scaleSiteAuthorizationId: 5,
  scaleSiteIdNmbr: 'SS-1',
  authorizationEffectiveDate: '2026-01-01',
  authorizationExpiryDate: '2026-12-31',
  expectedScaleVolume: 100,
  status: 'Active',
  conditions: [],
  ...overrides,
});

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.scaleSiteAuthorizations.getScaleSiteAuthorization.mockResolvedValue(authorization());
  apiMock.scaleSiteAuthorizations.deleteScaleSiteAuthorization.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

const renderPage = (route = '/scale-site-authorizations/5') =>
  renderWithProviders(<ViewScaleSiteAuthorization />, { route, path: '/scale-site-authorizations/:scaleSiteAuthorizationId' });
const ready = () => waitFor(() => expect(screen.getByRole('button', { name: /Delete$/i })).toBeInTheDocument());

describe('View Scale Site Authorization — more', () => {
  it('refuses an id that is not a number', async () => {
    renderPage('/scale-site-authorizations/abc');

    expect(await screen.findByText('Invalid ID')).toBeInTheDocument();
    expect(apiMock.scaleSiteAuthorizations.getScaleSiteAuthorization).not.toHaveBeenCalled();
  });

  it('will not delete an authorization that has a letter, and says why', async () => {
    apiMock.scaleSiteAuthorizations.getScaleSiteAuthorization.mockResolvedValue(authorization({ letterExists: true }));
    renderPage();
    await ready();

    await userEvent.click(screen.getByRole('button', { name: /Delete$/i }));

    // Said on the page (it was a browser alert), and no confirm is offered.
    expect(await screen.findByText(/Designation Letter associated to it and cannot be deleted/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(apiMock.scaleSiteAuthorizations.deleteScaleSiteAuthorization).not.toHaveBeenCalled();
  });

  it('will not start a letter for a cancelled authorization', async () => {
    apiMock.scaleSiteAuthorizations.getScaleSiteAuthorization.mockResolvedValue(authorization({ status: 'Cancelled' }));
    renderPage();
    await ready();

    await userEvent.click(screen.getByRole('button', { name: /Letter/i }));

    expect(await screen.findByText('This authorization is cancelled and cannot have a letter created.')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalledWith(expect.stringMatching(/letter/));
  });

  it('has no Back button (the breadcrumb leads back) and puts a tertiary-danger Delete last', async () => {
    renderPage();
    await ready();

    expect(screen.queryByRole('button', { name: /^Back$/i })).not.toBeInTheDocument();
    const del = screen.getByRole('button', { name: /Delete$/i });
    expect(del).toHaveClass('cds--btn--danger--tertiary');
    expect(del.closest('.page-title-actions')?.lastElementChild).toBe(del);
    expect(screen.getByRole('button', { name: /Create Letter/i })).toHaveClass('cds--btn--tertiary');
  });

  it('after a delete lands on the scale site authorizations tab, or back in history without a site', async () => {
    const deleteAndConfirm = async () => {
      await userEvent.click(screen.getAllByRole('button', { name: /Delete$/i }).at(-1)!);
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(within(dialog).getByRole('button', { name: /Delete$/i }));
    };
    const first = renderPage();
    await ready();
    await deleteAndConfirm();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/scale-sites/view/SS-1?tab=authorizations'));
    first.unmount();

    navigate.mockClear();
    apiMock.scaleSiteAuthorizations.getScaleSiteAuthorization.mockResolvedValue(authorization({ scaleSiteIdNmbr: null }));
    renderPage();
    await ready();
    await deleteAndConfirm();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(-1));
  });

  it('still shows the authorization when the scale site lookup fails', async () => {
    apiMock.scaleSites.searchScaleSites.mockRejectedValue(new Error('down'));
    renderPage();

    await ready();
    expect(apiMock.scaleSites.searchScaleSites).toHaveBeenCalled();
  });
});
