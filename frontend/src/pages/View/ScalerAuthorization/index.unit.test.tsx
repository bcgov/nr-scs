import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';

import ViewScalerAuthorization from './index';

const authorization = (overrides: Record<string, unknown> = {}) => ({
  scalerAuthorizationId: 5,
  scalerLicenceNo: 'S1234',
  scalerName: 'Jane Smith',
  effectiveDate: '2026-01-01',
  expiryDate: '2026-12-31',
  districtWideInd: 'Y',
  conditions: [],
  scaleSites: [],
  jobFunctions: [],
  forestProducts: [],
  ...overrides,
});

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.scalerAuthorizations.getScalerAuthorization.mockResolvedValue(authorization());
});

const renderPage = () =>
  renderWithProviders(<ViewScalerAuthorization />, {
    route: '/scaler-authorizations/5',
    path: '/scaler-authorizations/:scalerAuthorizationId',
  });

describe('View Scaler Authorization', () => {
  it('loads the authorization named in the route', async () => {
    renderPage();

    await waitFor(() =>
      expect(apiMock.scalerAuthorizations.getScalerAuthorization).toHaveBeenCalled(),
    );
  });

  it('shows the authorized scaler licence', async () => {
    const { container } = renderPage();

    await waitFor(() =>
      expect(controlById(container, 'authorized-scaler-licence')).toHaveTextContent('S1234'),
    );
  });

  it('shows the authorization dates', async () => {
    const { container } = renderPage();

    await waitFor(() =>
      expect(controlById(container, 'authorized-scaler-licence')).toHaveTextContent('S1234'),
    );
    expect(controlById(container, 'effective-date')).toBeInTheDocument();
    expect(controlById(container, 'expiry-date')).toBeInTheDocument();
  });

  it('renders each detail section', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(screen.getByText('Authorized Scaler')).toBeInTheDocument());
    const text = container.textContent ?? '';
    ['Job Functions', 'Special Forest Products', 'Conditions'].forEach((section) => {
      expect(text).toContain(section);
    });
  });

  it('offers the record actions', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Edit Scaler Authorization/i })).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /Create Letter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Letter/i })).toHaveClass('cds--btn--tertiary');
    // nr-cbr: no Back button (the breadcrumb leads back), and Delete is tertiary-danger and last.
    expect(screen.queryByRole('button', { name: /^Back$/i })).not.toBeInTheDocument();
    const del = screen.getByRole('button', { name: /Delete$/ });
    expect(del).toHaveClass('cds--btn--danger--tertiary');
    expect(del.closest('.page-title-actions')?.lastElementChild).toBe(del);
  });

  it('edits in place: the cards turn into the form, and Cancel turns them back', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Edit Scaler Authorization/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /Edit Scaler Authorization/i }));

    expect(screen.getByTestId('scaler-authorization-edit-form')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Scaler Authorization/i })).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /^Cancel$/ }));

    expect(screen.queryByTestId('scaler-authorization-edit-form')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit Scaler Authorization/i })).toBeInTheDocument();
  });

  it('surfaces a load failure', async () => {
    apiMock.scalerAuthorizations.getScalerAuthorization.mockRejectedValue(
      new Error('Authorization not available.'),
    );
    renderPage();

    expect(await screen.findByText(/Authorization not available\./i)).toBeInTheDocument();
  });

  it('shows the cancellation fields', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'cancellation-date')).toBeInTheDocument());
    expect(controlById(container, 'cancellation-reason')).toBeInTheDocument();
  });

  it('does not delete without confirmation', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Edit Scaler Authorization/i })).toBeInTheDocument(),
    );

    expect(apiMock.scalerAuthorizations.deleteScalerAuthorization).not.toHaveBeenCalled();
  });
});

describe('View Scaler Authorization — delete and letter', () => {
  const ready = async () =>
    waitFor(() => expect(screen.getByRole('button', { name: /Edit Scaler Authorization/i })).toBeInTheDocument());

  const confirmDialog = () => screen.getByRole('dialog');

  it('does nothing when the delete confirmation is declined', async () => {
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Delete$/i }));
    expect(within(confirmDialog()).getByText('Are you sure you want to delete this record?')).toBeInTheDocument();
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Cancel' }));

    expect(apiMock.scalerAuthorizations.deleteScalerAuthorization).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deletes the authorization once confirmed', async () => {
    apiMock.scalerAuthorizations.deleteScalerAuthorization.mockResolvedValue(undefined);
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Delete$/i }));
    expect(apiMock.scalerAuthorizations.deleteScalerAuthorization).not.toHaveBeenCalled();
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: /Delete$/ }));

    await waitFor(() =>
      expect(apiMock.scalerAuthorizations.deleteScalerAuthorization).toHaveBeenCalledWith(5, expect.anything()),
    );
  });

  it('reports a failed delete', async () => {
    apiMock.scalerAuthorizations.deleteScalerAuthorization.mockRejectedValue(new Error('Delete refused.'));
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Delete$/i }));
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: /Delete$/ }));

    expect((await screen.findAllByText(/Delete refused\./i)).length).toBeGreaterThan(0);
  });

  it('goes to the letter options when no letter exists yet', async () => {
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Create Letter/i }));

    // With the trail this record passes on, so the letter page leads back here.
    expect(navigate).toHaveBeenCalledWith(
      expect.stringContaining('/letter'),
      expect.objectContaining({ state: expect.objectContaining({ trail: expect.any(Array) }) }),
    );
    expect(apiMock.scalerAuthorizations.getScalerAuthorizationLetter).not.toHaveBeenCalled();
  });

  it('downloads the existing letter instead of creating another', async () => {
    apiMock.scalerAuthorizations.getScalerAuthorization.mockResolvedValue(authorization({ letterExists: true }));
    apiMock.scalerAuthorizations.getScalerAuthorizationLetter.mockResolvedValue({ blob: new Blob(['pdf']), filename: 'auth.pdf' });
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /View Letter/i }));

    await waitFor(() =>
      expect(apiMock.scalerAuthorizations.getScalerAuthorizationLetter).toHaveBeenCalledWith(5, expect.anything()),
    );
  });
});

describe('View Scaler Authorization — sparse and fully populated records', () => {
  it('renders an authorization with every optional field absent', async () => {
    apiMock.scalerAuthorizations.getScalerAuthorization.mockResolvedValue({
      scalerAuthorizationId: 5,
      scalerLicenceNo: 'S1234',
      authorizationEffectiveDate: null,
      authorizationExpiryDate: null,
      cancellationDate: null,
      cancellationReasonTxt: null,
      orgUnitNo: null,
      districtWideInd: null,
      status: null,
      letterExists: false,
      jobFunctions: null,
      authForestProducts: null,
      scaleSites: null,
      conditions: null,
    });
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'authorized-scaler-licence')).toHaveTextContent('S1234'));
    expect(controlById(container, 'cancellation-date')).toHaveTextContent('—');
  });

  it('shows an empty scale-site list as a sentence, and its values as ReadOnlyFields with "—" for empty', async () => {
    apiMock.scalerAuthorizations.getScalerAuthorization.mockResolvedValue({
      scalerAuthorizationId: 5,
      scalerLicenceNo: 'S1234',
      authorizationEffectiveDate: '2026-01-01',
      authorizationExpiryDate: null,
      districtWideInd: 'N',
      letterExists: false,
      scaleSites: [],
      conditions: [],
    });
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'authorized-scaler-licence')).toHaveTextContent('S1234'));
    for (const id of ['authorized-scaler-licence', 'effective-date', 'expiry-date', 'district-wide']) {
      expect(container.querySelector(`input#${id}`)).toBeNull();
      expect(controlById(container, id).closest('.read-only-field')).not.toBeNull();
    }
    expect(controlById(container, 'expiry-date')).toHaveTextContent('—');
    const sites = screen.getByTestId('scaler-authorization-scale-sites');
    expect(within(sites).getByText('No scale sites recorded.')).toHaveClass('record-card__empty');
    expect(within(sites).queryByRole('table')).toBeNull();
    expect(await screen.findByText('No conditions recorded.')).toHaveClass('record-card__empty');
  });

  it('renders an authorization carrying every collection and a cancellation', async () => {
    apiMock.scalerAuthorizations.getScalerAuthorization.mockResolvedValue(
      authorization({
        districtWideInd: 'N',
        orgUnitNo: 43,
        status: 'CANCELLED',
        cancellationDate: '2026-06-01',
        cancellationReasonTxt: 'Licence surrendered',
        jobFunctions: ['A', 'S'],
        authForestProducts: ['CEDAR'],
        scaleSites: [{ scaleSiteIdNmbr: 'SS-77', siteName: 'North Yard' }],
        conditions: [{ scaleAuthConditionId: 12, scaleAuthConditionTitle: 'No night hauling', scaleAuthConditionDesc: 'Daylight only', ministryStandardInd: 'N' }],
      }),
    );
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'authorized-scaler-licence')).toHaveTextContent('S1234'));
    expect(controlById(container, 'cancellation-date')).toHaveTextContent('2026-06-01');
    expect(container.textContent ?? '').toContain('SS-77');
    expect(container.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
  });
});

const titleActions = () => document.querySelector('.page-title-actions') as HTMLElement;
const findTitleActions = () =>
  waitFor(() => {
    const actions = titleActions();
    expect(actions).not.toBeNull();
    return actions;
  });
// Carbon's danger buttons carry a visually-hidden "danger" prefix, so read the label without it.
const titleButtonNames = () =>
  within(titleActions())
    .getAllByRole('button')
    .map((button) => button.textContent?.replace(/^danger/, '').trim());

describe('View Scaler Authorization — title bar edit', () => {
  it('puts Edit first in the title bar in view mode, not in the card', async () => {
    renderPage();

    const edit = await within(await findTitleActions()).findByRole('button', {
      name: /^Edit Scaler Authorization$/,
    });
    expect(edit).toHaveClass('cds--btn--tertiary');
    expect(titleActions().firstElementChild).toBe(edit);
    expect(titleButtonNames()).toEqual(['Edit Scaler Authorization', 'Create Letter', 'Delete']);
    expect(
      within(screen.getByTestId('scaler-authorization-details')).queryByRole('button', { name: /Edit/ }),
    ).not.toBeInTheDocument();
  });

  it('shows only Cancel and Save changes in the title while editing, hiding Letter and Delete', async () => {
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /^Edit Scaler Authorization$/ }));

    expect(titleButtonNames()).toEqual(['Cancel', 'Save changes']);
    expect(within(titleActions()).getByRole('button', { name: 'Cancel' })).toHaveClass('cds--btn--secondary');
    expect(within(titleActions()).getByRole('button', { name: 'Save changes' })).toHaveClass('cds--btn--primary');
    expect(screen.queryByRole('button', { name: /Create Letter/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete$/ })).not.toBeInTheDocument();
    // No second Cancel / Save changes under the form.
    expect(
      within(screen.getByTestId('scaler-authorization-edit-form')).queryByRole('button', { name: /Save changes/ }),
    ).not.toBeInTheDocument();
  });

  it('validates on the title-bar Save changes, keeping the form open without saving', async () => {
    apiMock.scalerAuthorizations.getScalerAuthorization.mockResolvedValue(authorization({ letterExists: true }));
    const { container } = renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /^Edit Scaler Authorization$/ }));
    await userEvent.type(controlById(container, 'cancellation-reason'), 'Surrendered');
    await userEvent.click(within(titleActions()).getByRole('button', { name: 'Save changes' }));

    expect(
      (await screen.findAllByText('If either Cancellation Date or Cancellation Reason is entered then both are required.'))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('scaler-authorization-edit-form')).toBeInTheDocument();
    expect(apiMock.scalerAuthorizations.updateScalerAuthorization).not.toHaveBeenCalled();
  });

  it('restores the view and the record actions on the title-bar Cancel', async () => {
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /^Edit Scaler Authorization$/ }));
    await userEvent.click(within(titleActions()).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByTestId('scaler-authorization-edit-form')).not.toBeInTheDocument();
    expect(titleButtonNames()).toEqual(['Edit Scaler Authorization', 'Create Letter', 'Delete']);
    expect(apiMock.scalerAuthorizations.updateScalerAuthorization).not.toHaveBeenCalled();
  });

  it('opens in the title-bar edit state from the old edit route', async () => {
    renderWithProviders(<ViewScalerAuthorization initialEditing />, {
      route: '/scaler-authorizations/edit/5',
      path: '/scaler-authorizations/edit/:scalerAuthorizationId',
    });

    expect(await screen.findByTestId('scaler-authorization-edit-form')).toBeInTheDocument();
    expect(titleButtonNames()).toEqual(['Cancel', 'Save changes']);
    await userEvent.click(within(titleActions()).getByRole('button', { name: 'Cancel' }));
    expect(navigate).toHaveBeenCalledWith('/scaler-authorizations/view/5');
  });
});

describe('View Scaler Authorization — edit in place', () => {
  const openEdit = async () => {
    await userEvent.click(await screen.findByRole('button', { name: /Edit Scaler Authorization/i }));
    return screen.getByTestId('scaler-authorization-edit-form');
  };

  it('re-seeds the form from the record when Edit is opened again after Cancel', async () => {
    const { container } = renderPage();

    await openEdit();
    await userEvent.clear(controlById(container, 'authorized-scaler-licence'));
    await userEvent.type(controlById(container, 'authorized-scaler-licence'), 'X9');
    await userEvent.click(screen.getByRole('button', { name: /^Cancel$/ }));
    await openEdit();

    expect(controlById(container, 'authorized-scaler-licence')).toHaveValue('S1234');
    expect(apiMock.scalerAuthorizations.updateScalerAuthorization).not.toHaveBeenCalled();
  });

  it('saves, then returns to the values with the record fetched afresh', async () => {
    // A letter leaves only the cancellation pair to validate, so the record saves as it stands.
    apiMock.scalerAuthorizations.getScalerAuthorization.mockResolvedValue(authorization({ letterExists: true }));
    apiMock.scalerAuthorizations.updateScalerAuthorization.mockResolvedValue({ scalerAuthorizationId: 5 });
    renderPage();

    await openEdit();
    await userEvent.click(within(titleActions()).getByRole('button', { name: /^Save changes$/ }));

    await waitFor(() =>
      expect(screen.queryByTestId('scaler-authorization-edit-form')).not.toBeInTheDocument(),
    );
    expect(apiMock.scalerAuthorizations.updateScalerAuthorization).toHaveBeenCalledWith(
      5,
      expect.anything(),
      expect.anything(),
    );
    expect(apiMock.scalerAuthorizations.getScalerAuthorization).toHaveBeenCalledTimes(2);
    expect(navigate).not.toHaveBeenCalled();
  });
});
