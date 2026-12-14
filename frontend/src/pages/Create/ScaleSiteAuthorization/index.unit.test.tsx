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

import CreateScaleSiteAuthorization from './index';

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
});

const renderPage = () => renderWithProviders(<CreateScaleSiteAuthorization />);
const save = async () => userEvent.click(screen.getByRole('button', { name: /^Save$/i }));

describe('Create Scale Site Authorization', () => {
  it('renders the authorization fields', () => {
    const { container } = renderPage();

    expect(controlById(container, 'scale-site-number')).toBeInTheDocument();
    expect(controlById(container, 'effective-date')).toBeInTheDocument();
    expect(controlById(container, 'expiry-date')).toBeInTheDocument();
    expect(controlById(container, 'expected-annual-scale-volume')).toBeInTheDocument();
  });

  it('is one step: titled Add Scale Site Authorization, with the conditions on the page and no Add Conditions', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Add Scale Site Authorization' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Save$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Conditions/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('scale-site-authorization-form')).toBeInTheDocument();
    expect(screen.getByTestId('authorization-conditions')).toBeInTheDocument();
    // Its mandatory conditions load with the page.
    await waitFor(() =>
      expect(apiMock.scaleSiteAuthorizations.searchActiveScaleSiteAuthConditions).toHaveBeenCalled(),
    );
  });

  it('prefills the scale site from ?scaleSiteIdNmbr=, as the record tab sends it', () => {
    const { container } = renderWithProviders(<CreateScaleSiteAuthorization />, {
      route: '/scale-site-authorizations/create?scaleSiteIdNmbr=ss-1',
    });

    expect(controlById(container, 'scale-site-number')).toHaveValue('SS-1');
  });

  it('reports every required field on an empty form in one Save, inline with no banner', async () => {
    const { container } = renderPage();

    await save();

    expect(await screen.findByText('Scale Site # is required.')).toBeInTheDocument();
    expect(screen.getByText('Effective Date is required.')).toBeInTheDocument();
    expect(screen.getByText('Expiry Date is required.')).toBeInTheDocument();
    expect(screen.getByText('Expected Annual Scale Volume is required.')).toBeInTheDocument();
    expect(container.querySelector('.cds--inline-notification--error')).toBeNull();
  });

  it('rejects a non-numeric expected volume', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scale-site-number'), { target: { value: 'SS-1' } });
    fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
    fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-12-31' } });
    fireEvent.change(controlById(container, 'expected-annual-scale-volume'), {
      target: { value: 'lots' },
    });
    await save();

    expect(
      await screen.findByText('Expected Annual Scale Volume must be a number.'),
    ).toBeInTheDocument();
  });

  it('rejects an expiry date that is not after the effective date', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scale-site-number'), { target: { value: 'SS-1' } });
    fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-12-31' } });
    fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-01-01' } });
    fireEvent.change(controlById(container, 'expected-annual-scale-volume'), {
      target: { value: '100' },
    });
    await save();

    expect(
      await screen.findByText('Expiry Date must be after Effective Date.'),
    ).toBeInTheDocument();
  });

  it('creates nothing while the form is invalid', async () => {
    renderPage();

    await save();

    await waitFor(() =>
      expect(
        apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization,
      ).not.toHaveBeenCalled(),
    );
  });

  it('saves once the fields are valid', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scale-site-number'), { target: { value: 'SS-1' } });
    fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
    fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-12-31' } });
    fireEvent.change(controlById(container, 'expected-annual-scale-volume'), {
      target: { value: '100' },
    });
    await save();

    await waitFor(() =>
      expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).toHaveBeenCalled(),
    );
  });

  it('accepts a zero expected volume', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scale-site-number'), { target: { value: 'SS-1' } });
    fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
    fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-12-31' } });
    fireEvent.change(controlById(container, 'expected-annual-scale-volume'), {
      target: { value: '0' },
    });
    await save();

    await waitFor(() =>
      expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).toHaveBeenCalled(),
    );
    expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mock.calls[0][0]).toMatchObject({
      expectedScaleVolume: 0,
    });
  });

  it('cancels back through history without saving, with no Back or Reset', async () => {
    renderPage();

    expect(screen.queryByRole('button', { name: /^(Back|Reset)$/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(navigate).toHaveBeenCalledWith(-1);
    expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).not.toHaveBeenCalled();
  });
});

describe('Create Scale Site Authorization — through to save', () => {
  const fill = (container: HTMLElement) => {
    fireEvent.change(controlById(container, 'scale-site-number'), { target: { value: 'ss-1' } });
    fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
    fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-12-31' } });
    fireEvent.change(controlById(container, 'expected-annual-scale-volume'), { target: { value: '100' } });
  };

  it('creates the authorization and opens the new record', async () => {
    apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mockResolvedValue({ scaleSiteAuthorizationId: 9 });
    const { container } = renderPage();

    fill(container);
    await save();

    await waitFor(() => expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).toHaveBeenCalled());
    const [payload] = apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mock.calls[0];
    // The site number is upper-cased and the volume sent as a number, not the typed string.
    expect(payload).toMatchObject({ scaleSiteIdNmbr: 'SS-1', expectedScaleVolume: 100, authorizationEffectiveDate: '2026-01-01' });
    expect(navigate).toHaveBeenCalledWith('/scale-site-authorizations/view/9');
  });

  it('stays on the form when the create returns no id', async () => {
    apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mockResolvedValue({});
    const { container } = renderPage();

    fill(container);
    await save();

    await waitFor(() => expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).toHaveBeenCalled());
    expect(navigate).not.toHaveBeenCalled();
  });

  it('reports a failed create and keeps the entered values', async () => {
    apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mockRejectedValue(new Error('Create refused.'));
    const { container } = renderPage();

    fill(container);
    await save();

    expect((await screen.findAllByText(/Create refused\./i)).length).toBeGreaterThan(0);
    // An API failure is the banner's.
    expect(screen.getByText('Unable to save scale site authorization')).toBeInTheDocument();
    expect(controlById(container, 'expected-annual-scale-volume')).toHaveValue('100');
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('Create Scale Site Authorization — inline validation', () => {
  it("shows a field's error once it is left, before any Save, and follows the correction", async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'expected-annual-scale-volume'), { target: { value: 'abc' } });
    expect(screen.queryByText('Expected Annual Scale Volume must be a number.')).not.toBeInTheDocument();
    fireEvent.focusOut(controlById(container, 'expected-annual-scale-volume'));

    expect(await screen.findByText('Expected Annual Scale Volume must be a number.')).toBeInTheDocument();
    // A field not yet visited stays quiet until Save.
    expect(screen.queryByText('Effective Date is required.')).not.toBeInTheDocument();

    fireEvent.change(controlById(container, 'expected-annual-scale-volume'), { target: { value: '10' } });
    await waitFor(() =>
      expect(screen.queryByText('Expected Annual Scale Volume must be a number.')).not.toBeInTheDocument(),
    );
    expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).not.toHaveBeenCalled();
  });
});
