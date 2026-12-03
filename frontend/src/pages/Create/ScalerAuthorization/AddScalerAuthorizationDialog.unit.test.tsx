import { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { publishTrail } from '@/context/breadcrumbTrail';

import AddScalerAuthorizationDialog from './AddScalerAuthorizationDialog';

const LIST_KEY = ['scaler-authorizations', 'S1234'];

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.lov.getRegionDistrictLov.mockResolvedValue([{ code: '43', description: 'DCK' }]);
  apiMock.lov.getStaticLov.mockImplementation(({ tableKey }: { tableKey: string }) =>
    Promise.resolve(
      tableKey === 'SCALE_METHOD_TYPE_CODE'
        ? [{ code: 'P', description: 'Piece scale' }]
        : [{ code: 'FP1', description: 'Poles' }],
    ),
  );
});

afterEach(() => publishTrail([]));

// The dialog's own buttons (the Scale Sites and Conditions sections carry "Add" buttons of their own).
const actions = (dialog: HTMLElement) => dialog.querySelector<HTMLElement>('.scs-dialog__actions')!;

const renderDialog = (props: { scalerLicenceNo?: string; queryClient?: QueryClient } = {}) => {
  const onClose = vi.fn();
  const utils = renderWithProviders(
    <AddScalerAuthorizationDialog
      open
      onClose={onClose}
      scalerLicenceNo={props.scalerLicenceNo}
      listQueryKey={LIST_KEY}
    />,
    { queryClient: props.queryClient },
  );
  const dialog = screen.getByTestId('add-scaler-authorization-dialog');
  return { ...utils, dialog, onClose };
};

const fillBasics = async (container: HTMLElement) => {
  await waitFor(() =>
    expect(controlById<HTMLSelectElement>(container, 'district').options.length).toBeGreaterThan(1),
  );
  fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
  fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-12-31' } });
  fireEvent.change(controlById(container, 'district'), { target: { value: '43' } });
  fireEvent.change(controlById(container, 'district-wide'), { target: { value: 'Y' } });
};

const pickJobFunction = async (container: HTMLElement) => {
  const toggle = container.querySelector('#job-functions-toggle-button') as HTMLElement;
  fireEvent.click(toggle);
  const menu = container.querySelector('#job-functions__menu') as HTMLElement;
  await waitFor(() => expect(menu.textContent).toContain('Piece scale'));
  fireEvent.click(
    Array.from(menu.querySelectorAll('[role="option"]')).find((o) => o.textContent?.includes('Piece scale'))!,
  );
  fireEvent.click(toggle);
};

describe('AddScalerAuthorizationDialog', () => {
  it('renders nothing while closed', () => {
    renderWithProviders(
      <AddScalerAuthorizationDialog open={false} onClose={vi.fn()} listQueryKey={LIST_KEY} />,
    );

    expect(screen.queryByTestId('add-scaler-authorization-dialog')).not.toBeInTheDocument();
  });

  it('opens headed "Add Scaler Authorization" with the scaler pre-filled and Cancel / Add Conditions', () => {
    const { dialog } = renderDialog({ scalerLicenceNo: 'S1234' });

    expect(within(dialog).getByText('Add Scaler Authorization')).toBeInTheDocument();
    expect(controlById(dialog, 'authorized-scaler-licence')).toHaveValue('S1234');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Add Conditions/i })).toBeInTheDocument();
    // The create page's chrome stays on the page.
    expect(within(dialog).queryByRole('button', { name: /Reset|Back|Save Record/ })).not.toBeInTheDocument();
  });

  it('shows validation errors in the dialog and stays open', async () => {
    const { dialog, onClose } = renderDialog();

    await userEvent.click(within(dialog).getByRole('button', { name: /Add Conditions/i }));

    expect(await within(dialog).findByText('Licence # is required')).toBeInTheDocument();
    expect(within(dialog).getByText('Effective Date is required.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(apiMock.scalerAuthorizations.createScalerAuthorization).not.toHaveBeenCalled();
  });

  it('closes on Cancel with nothing saved', async () => {
    const { dialog, onClose } = renderDialog({ scalerLicenceNo: 'S1234' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalled();
    expect(apiMock.scalerAuthorizations.createScalerAuthorization).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('creates the authorization, refreshes the tab list and opens the record with the breadcrumb trail', async () => {
    apiMock.scalerAuthorizations.createScalerAuthorization.mockResolvedValue({ scalerAuthorizationId: 9 });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    publishTrail([{ name: 'Scaler S1234', path: '/scalers/view/S1234' }]);
    const { dialog, onClose } = renderDialog({ scalerLicenceNo: 'S1234', queryClient });

    await fillBasics(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: /Add Conditions/i }));
    // The later sections are grouped under their own headings.
    expect(await within(dialog).findByText('Job Functions and Special Forest Products')).toBeInTheDocument();
    await pickJobFunction(dialog);
    await userEvent.click(within(actions(dialog)).getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(apiMock.scalerAuthorizations.createScalerAuthorization).toHaveBeenCalled());
    expect(apiMock.scalerAuthorizations.createScalerAuthorization.mock.calls[0][0]).toMatchObject({
      scalerLicenceNo: 'S1234',
      orgUnitNo: 43,
      districtWideInd: 'Y',
      jobFunctions: ['P'],
    });
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/scaler-authorizations/view/9', {
        state: { trail: [{ name: 'Scaler S1234', path: '/scalers/view/S1234' }] },
      }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: LIST_KEY });
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps a refused create in the dialog', async () => {
    apiMock.scalerAuthorizations.createScalerAuthorization.mockRejectedValue(
      new Error('Licence is suspended.'),
    );
    const { dialog, onClose } = renderDialog({ scalerLicenceNo: 'S1234' });

    await fillBasics(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: /Add Conditions/i }));
    await pickJobFunction(dialog);
    await userEvent.click(within(actions(dialog)).getByRole('button', { name: 'Add' }));

    expect(
      (await within(dialog).findAllByText(/Licence is suspended\.|Could not create scaler authorization\./))
        .length,
    ).toBeGreaterThan(0);
    expect(onClose).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
