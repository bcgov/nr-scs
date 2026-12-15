import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';

import CreateScalerAuthorization from './index';

beforeEach(() => {
  resetApiMock();
  // The district select is LOV-backed; without options it cannot be set and every form that
  // needs a district stays invalid.
  apiMock.lov.getRegionDistrictLov.mockResolvedValue([{ code: '43', description: 'DCK' }]);
});

const renderPage = () => renderWithProviders(<CreateScalerAuthorization />);
const save = async () => userEvent.click(screen.getByRole('button', { name: /^Save$/i }));

const fillBasics = async (container: HTMLElement) => {
  await waitFor(() =>
    expect(controlById<HTMLSelectElement>(container, 'district').options.length).toBeGreaterThan(1),
  );
  fireEvent.change(controlById(container, 'authorized-scaler-licence'), {
    target: { value: 'S1234' },
  });
  fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
  fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-12-31' } });
  fireEvent.change(controlById(container, 'district'), { target: { value: '43' } });
  fireEvent.change(controlById(container, 'district-wide'), { target: { value: 'Y' } });
};

describe('Create Scaler Authorization', () => {
  it('renders the authorization fields', () => {
    const { container } = renderPage();

    expect(controlById(container, 'authorized-scaler-licence')).toBeInTheDocument();
    expect(controlById(container, 'effective-date')).toBeInTheDocument();
    expect(controlById(container, 'expiry-date')).toBeInTheDocument();
    expect(controlById(container, 'district')).toBeInTheDocument();
    expect(controlById(container, 'district-wide')).toBeInTheDocument();
  });

  it('is one step: titled Add Scaler Authorization, with Save and no Add Conditions', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Add Scaler Authorization' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Save$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Conditions/i })).not.toBeInTheDocument();
  });

  it('shows every section at once, with Scale Sites only while District Wide is No', async () => {
    const { container } = renderPage();

    expect(screen.getByTestId('scaler-authorization-form')).toBeInTheDocument();
    expect(screen.getByTestId('scaler-authorization-job-functions-sfp')).toBeInTheDocument();
    expect(controlById(container, 'job-functions-toggle-button')).toBeInTheDocument();
    expect(screen.getByTestId('authorization-conditions')).toBeInTheDocument();
    // The conditions section loads its mandatory conditions with the page.
    await waitFor(() =>
      expect(apiMock.scalerAuthorizations.searchActiveScaleAuthConditions).toHaveBeenCalled(),
    );
    expect(screen.queryByTestId('scale-sites-section')).not.toBeInTheDocument();

    fireEvent.change(controlById(container, 'district-wide'), { target: { value: 'N' } });
    expect(screen.getByTestId('scale-sites-section')).toBeInTheDocument();

    fireEvent.change(controlById(container, 'district-wide'), { target: { value: 'Y' } });
    expect(screen.queryByTestId('scale-sites-section')).not.toBeInTheDocument();
  });

  it('reports the required fields on an empty form', async () => {
    renderPage();

    await save();

    expect(await screen.findByText('Licence # is required')).toBeInTheDocument();
    expect(screen.getByText('Effective Date is required.')).toBeInTheDocument();
    expect(screen.getByText('Expiry Date is required.')).toBeInTheDocument();
    expect(screen.getByText('Reg / Dist is required.')).toBeInTheDocument();
  });

  it('rejects an expiry date that is not after the effective date', async () => {
    const { container } = renderPage();

    await fillBasics(container);
    fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2025-01-01' } });
    await save();

    expect(
      await screen.findByText('Expiry Date must be after Effective Date.'),
    ).toBeInTheDocument();
  });

  it('creates nothing while the form is invalid', async () => {
    renderPage();

    await save();

    await waitFor(() =>
      expect(apiMock.scalerAuthorizations.createScalerAuthorization).not.toHaveBeenCalled(),
    );
  });

  it('keeps a typed licence number', () => {
    const { container } = renderPage();

    const licence = controlById(container, 'authorized-scaler-licence');
    fireEvent.change(licence, { target: { value: 'S1234' } });

    expect(licence).toHaveValue('S1234');
  });

  it('offers Cancel beside Save, with no Back or Reset', () => {
    renderPage();

    expect(screen.getByRole('button', { name: /^Cancel$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(Back|Reset)$/i })).not.toBeInTheDocument();
  });

  it('requires a district wide choice', async () => {
    const { container } = renderPage();

    await fillBasics(container);
    fireEvent.change(controlById(container, 'district-wide'), { target: { value: '' } });
    await save();

    expect(await screen.findByText('District Wide is required.')).toBeInTheDocument();
  });
});

describe('Create Scaler Authorization — save gate', () => {
  it('reports every rule in one Save, inline and with no banner', async () => {
    const { container } = renderPage();
    await waitFor(() =>
      expect(controlById<HTMLSelectElement>(container, 'district').options.length).toBeGreaterThan(1),
    );
    fireEvent.change(controlById(container, 'district-wide'), { target: { value: 'N' } });

    await save();

    // The authorization's own fields and the later sections' rules, from the one Save.
    expect(await screen.findByText('Licence # is required')).toBeInTheDocument();
    expect(screen.getByText('Effective Date is required.')).toBeInTheDocument();
    expect(screen.getAllByText('At least one Job Function is required.').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('At least one Scale Site is required when District Wide is No.').length,
    ).toBeGreaterThan(0);
    // Client validation shows under the fields: no banner.
    expect(container.querySelector('.cds--inline-notification--error')).toBeNull();
    expect(apiMock.scalerAuthorizations.createScalerAuthorization).not.toHaveBeenCalled();
  });

  it('refuses to save without a job function', async () => {
    const { container } = renderPage();

    await fillBasics(container);
    await save();

    expect((await screen.findAllByText('At least one Job Function is required.')).length).toBeGreaterThan(0);
    expect(apiMock.scalerAuthorizations.createScalerAuthorization).not.toHaveBeenCalled();
  });

  it('requires a scale site when District Wide is No', async () => {
    const { container } = renderPage();

    await fillBasics(container);
    fireEvent.change(controlById(container, 'district-wide'), { target: { value: 'N' } });
    await save();

    expect(
      (await screen.findAllByText('At least one Scale Site is required when District Wide is No.'))
        .length,
    ).toBeGreaterThan(0);
    expect(apiMock.scalerAuthorizations.createScalerAuthorization).not.toHaveBeenCalled();
  });
});

describe('Create Scaler Authorization — inline validation', () => {
  it("shows a field's error once it is left, before any Save, and follows the correction", async () => {
    const { container } = renderPage();

    expect(screen.queryByText('Effective Date is required.')).not.toBeInTheDocument();
    fireEvent.focusOut(controlById(container, 'effective-date'));

    expect(await screen.findByText('Effective Date is required.')).toBeInTheDocument();
    // A field not yet visited stays quiet until Save.
    expect(screen.queryByText('Expiry Date is required.')).not.toBeInTheDocument();
    expect(screen.queryByText('Licence # is required')).not.toBeInTheDocument();

    fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
    await waitFor(() => expect(screen.queryByText('Effective Date is required.')).not.toBeInTheDocument());
  });
});
