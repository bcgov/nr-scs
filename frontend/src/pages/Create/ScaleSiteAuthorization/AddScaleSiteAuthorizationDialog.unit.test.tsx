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

import AddScaleSiteAuthorizationDialog from './AddScaleSiteAuthorizationDialog';

const LIST_KEY = ['scale-site-authorizations', 'A123'];

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
});

afterEach(() => publishTrail([]));

// The dialog's own buttons (the Scale Sites and Conditions sections carry "Add" buttons of their own).
const actions = (dialog: HTMLElement) => dialog.querySelector<HTMLElement>('.scs-dialog__actions')!;

const renderDialog = (props: { scaleSiteIdNmbr?: string; queryClient?: QueryClient } = {}) => {
  const onClose = vi.fn();
  const utils = renderWithProviders(
    <AddScaleSiteAuthorizationDialog
      open
      onClose={onClose}
      scaleSiteIdNmbr={props.scaleSiteIdNmbr}
      listQueryKey={LIST_KEY}
    />,
    { queryClient: props.queryClient },
  );
  const dialog = screen.getByTestId('add-scale-site-authorization-dialog');
  return { ...utils, dialog, onClose };
};

const fillBasics = (container: HTMLElement) => {
  fireEvent.change(controlById(container, 'effective-date'), { target: { value: '2026-01-01' } });
  fireEvent.change(controlById(container, 'expiry-date'), { target: { value: '2026-12-31' } });
  fireEvent.change(controlById(container, 'expected-annual-scale-volume'), { target: { value: '5000' } });
};

describe('AddScaleSiteAuthorizationDialog', () => {
  it('opens headed "Add Scale Site Authorization" with the site pre-filled', () => {
    const { dialog } = renderDialog({ scaleSiteIdNmbr: 'a123' });

    expect(within(dialog).getByText('Add Scale Site Authorization')).toBeInTheDocument();
    expect(controlById(dialog, 'scale-site-number')).toHaveValue('A123');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Add Conditions/i })).toBeInTheDocument();
  });

  it('shows validation errors in the dialog and stays open', async () => {
    const { dialog, onClose } = renderDialog();

    await userEvent.click(within(dialog).getByRole('button', { name: /Add Conditions/i }));

    expect(await within(dialog).findByText('Scale Site # is required.')).toBeInTheDocument();
    expect(within(dialog).getByText('Expected Annual Scale Volume is required.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Cancel with nothing saved', async () => {
    const { dialog, onClose } = renderDialog({ scaleSiteIdNmbr: 'A123' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalled();
    expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).not.toHaveBeenCalled();
  });

  it('creates the authorization, refreshes the tab list and opens the record with the breadcrumb trail', async () => {
    apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mockResolvedValue({
      scaleSiteAuthorizationId: 7,
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    publishTrail([{ name: 'Scale Site A123', path: '/scale-sites/view/A123' }]);
    const { dialog, onClose } = renderDialog({ scaleSiteIdNmbr: 'A123', queryClient });

    fillBasics(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: /Add Conditions/i }));
    await userEvent.click(await within(actions(dialog)).findByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization).toHaveBeenCalled(),
    );
    expect(apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mock.calls[0][0]).toMatchObject({
      scaleSiteIdNmbr: 'A123',
      authorizationEffectiveDate: '2026-01-01',
      authorizationExpiryDate: '2026-12-31',
      expectedScaleVolume: 5000,
      conditions: [],
    });
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/scale-site-authorizations/view/7', {
        state: { trail: [{ name: 'Scale Site A123', path: '/scale-sites/view/A123' }] },
      }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: LIST_KEY });
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps a refused create in the dialog', async () => {
    apiMock.scaleSiteAuthorizations.createScaleSiteAuthorization.mockRejectedValue(
      new Error('Site is closed.'),
    );
    const { dialog, onClose } = renderDialog({ scaleSiteIdNmbr: 'A123' });

    fillBasics(dialog);
    await userEvent.click(within(dialog).getByRole('button', { name: /Add Conditions/i }));
    await userEvent.click(await within(actions(dialog)).findByRole('button', { name: 'Add' }));

    expect(
      (await within(dialog).findAllByText(/Site is closed\.|Could not create scale site authorization\./))
        .length,
    ).toBeGreaterThan(0);
    expect(onClose).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
