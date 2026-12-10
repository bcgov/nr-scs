import { screen, waitFor, within } from '@testing-library/react';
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

import ViewMarkSiteDesignation from './index';

const record = (overrides: Record<string, unknown> = {}) => ({
  haulingMarkAuthorizationId: 5,
  timberMark: 'TM1234',
  markHolderName: 'Acme Forestry',
  markStatus: 'ACTIVE',
  effectiveDate: '2026-01-01',
  expiryDate: '2026-12-31',
  geographicLocation: 'Somewhere',
  estimatedVolume: 100,
  estimatedTruckLoads: 10,
  exceptions: [],
  conditions: [],
  scaleSites: [],
  speciesContent: [],
  ...overrides,
});

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.markSiteDesignation.getMarkSiteDesignation.mockResolvedValue(record());
});

const renderPage = (id = '5') =>
  renderWithProviders(<ViewMarkSiteDesignation />, {
    route: `/?haulingMarkAuthorizationId=${id}`,
  });

describe('View Mark Site Designation', () => {
  it('loads the designation named in the query string', async () => {
    renderPage();

    await waitFor(() =>
      expect(apiMock.markSiteDesignation.getMarkSiteDesignation).toHaveBeenCalled(),
    );
  });

  it('shows the timber mark and mark holder', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    expect(controlById(container, 'mark-holder-name')).toHaveTextContent('Acme Forestry');
  });

  it('shows the authorization dates and location', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'effective-date')).toBeInTheDocument());
    expect(controlById(container, 'expiry-date')).toBeInTheDocument();
    expect(controlById(container, 'geographic-location')).toBeInTheDocument();
  });

  it('renders each detail section', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    const text = container.textContent ?? '';
    ['MSD Authorization', 'Scale Sites', 'Species Content', 'Exemptions', 'Conditions'].forEach(
      (section) => expect(text).toContain(section),
    );
  });

  it('offers the record actions, Edit first in the title bar', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Edit Mark Site Designation/i })).toBeInTheDocument(),
    );
    // The edit covers the whole page, so Edit is the title bar's first action, not a card's.
    const edit = screen.getByRole('button', { name: 'Edit Mark Site Designation' });
    expect(edit).toHaveClass('cds--btn--tertiary');
    expect(edit.closest('.page-title-actions')?.firstElementChild).toBe(edit);
    expect(
      within(screen.getByTestId('msd-authorization')).queryByRole('button', { name: /^Edit/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Letter/i })).toHaveClass('cds--btn--tertiary');
    // nr-cbr: no Back button (the breadcrumb leads back), and Delete is tertiary-danger and last.
    expect(screen.queryByRole('button', { name: /^Back$/i })).not.toBeInTheDocument();
    const del = screen.getByRole('button', { name: /Delete$/ });
    expect(del).toHaveClass('cds--btn--danger--tertiary');
    expect(del.closest('.page-title-actions')?.lastElementChild).toBe(del);
  });

  it('opens the record for editing in place', async () => {
    const { container } = renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Edit Mark Site Designation/i })).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: /Edit Mark Site Designation/i }));

    // No separate page: the cards turn into the form, and the Edit button goes while it is open.
    expect(navigate).not.toHaveBeenCalled();
    expect(await screen.findByTestId('msd-edit-form')).toBeInTheDocument();
    expect(container.querySelector('input#expiry-date')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Edit Mark Site Designation/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Save changes/i })).toBeInTheDocument();
  });

  it('saves in place, then shows the record read again', async () => {
    apiMock.markSiteDesignation.updateMarkSiteDesignation.mockResolvedValue({});
    // A record that passes the form's validation as loaded (district and District Wide set).
    apiMock.markSiteDesignation.getMarkSiteDesignation.mockResolvedValue(
      record({ orgUnitNo: 43, districtWideInd: 'Y' }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: /Edit Mark Site Designation/i }));
    await userEvent.click(await screen.findByRole('button', { name: /Save changes/i }));

    await waitFor(() => expect(screen.queryByTestId('msd-edit-form')).toBeNull());
    expect(apiMock.markSiteDesignation.updateMarkSiteDesignation).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(apiMock.markSiteDesignation.getMarkSiteDesignation).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: /Edit Mark Site Designation/i })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows only Cancel and Save changes in the title bar while editing', async () => {
    const { container } = renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Mark Site Designation' }));
    await screen.findByTestId('msd-edit-form');

    const titleActions = container.querySelector('.page-title-actions') as HTMLElement;
    expect(within(titleActions).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Cancel',
      'Save changes',
    ]);
    // The letter and Delete are hidden while editing; no actions are left under the form.
    expect(screen.queryByRole('button', { name: /Create Letter/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete$/ })).not.toBeInTheDocument();
    expect(within(screen.getByTestId('msd-edit-form')).queryByRole('button', { name: /Save changes/i })).toBeNull();
  });

  it('validates before saving from the title bar', async () => {
    // As loaded, the record has no district or District Wide, which the form requires.
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Mark Site Designation' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Under the fields, with no banner.
    expect(await screen.findByText('District Wide is required.')).toBeInTheDocument();
    expect(screen.queryByText('Please fix the errors below.')).not.toBeInTheDocument();
    expect(apiMock.markSiteDesignation.updateMarkSiteDesignation).not.toHaveBeenCalled();
    expect(screen.getByTestId('msd-edit-form')).toBeInTheDocument();
  });

  it('restores the view and its record actions on Cancel', async () => {
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Mark Site Designation' }));
    await screen.findByTestId('msd-edit-form');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByTestId('msd-edit-form')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Mark Site Designation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Letter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Delete$/ })).toBeInTheDocument();
    expect(apiMock.markSiteDesignation.updateMarkSiteDesignation).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('deletes nothing without confirmation', async () => {
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Edit Mark Site Designation/i })).toBeInTheDocument(),
    );

    expect(apiMock.markSiteDesignation.removeMarkSiteDesignationFromWorkbench).not.toHaveBeenCalled();
  });

  it('shows a scale site attached to the designation', async () => {
    apiMock.markSiteDesignation.getMarkSiteDesignation.mockResolvedValue(
      record({ scaleSites: [{ scaleSiteIdNmbr: 'SS-77', siteName: 'North Yard' }] }),
    );
    renderPage();

    expect(await screen.findByText('SS-77')).toBeInTheDocument();
  });

  it('surfaces a load failure', async () => {
    apiMock.markSiteDesignation.getMarkSiteDesignation.mockRejectedValue(
      new Error('Designation not available.'),
    );
    const { container } = renderPage();

    await waitFor(() =>
      expect(apiMock.markSiteDesignation.getMarkSiteDesignation).toHaveBeenCalled(),
    );
    expect(container.textContent ?? '').not.toContain('TM1234');
  });
});

describe('View Mark Site Designation — delete and letter', () => {
  const ready = async () =>
    waitFor(() => expect(screen.getByRole('button', { name: /Edit Mark Site Designation/i })).toBeInTheDocument());

  const confirmDialog = () => screen.getByRole('dialog');

  it('does nothing when the delete confirmation is declined', async () => {
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Delete$/i }));
    expect(within(confirmDialog()).getByText('Are you sure you want to delete this record?')).toBeInTheDocument();
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Cancel' }));

    expect(apiMock.markSiteDesignation.removeMarkSiteDesignationFromWorkbench).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('removes the designation once confirmed and returns to welcome', async () => {
    apiMock.markSiteDesignation.removeMarkSiteDesignationFromWorkbench.mockResolvedValue(undefined);
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Delete$/i }));
    expect(apiMock.markSiteDesignation.removeMarkSiteDesignationFromWorkbench).not.toHaveBeenCalled();
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: /Delete$/ }));

    await waitFor(() =>
      expect(apiMock.markSiteDesignation.removeMarkSiteDesignationFromWorkbench).toHaveBeenCalledWith(5, expect.anything()),
    );
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('reports a failed delete and stays on the record', async () => {
    apiMock.markSiteDesignation.removeMarkSiteDesignationFromWorkbench.mockRejectedValue(new Error('Delete refused.'));
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Delete$/i }));
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: /Delete$/ }));

    expect((await screen.findAllByText(/Delete refused\./i)).length).toBeGreaterThan(0);
    expect(navigate).not.toHaveBeenCalledWith('/dashboard');
  });

  it('goes to the letter options when no letter exists yet', async () => {
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /Create Letter/i }));

    // Carrying the breadcrumb trail (context/breadcrumbTrail) in its state; the destination is the point.
    expect(navigate.mock.lastCall?.[0]).toBe('/mark-site-designations/5/letter');
    expect(apiMock.markSiteDesignation.getMarkSiteDesignationLetter).not.toHaveBeenCalled();
  });

  it('downloads the existing letter instead of creating another', async () => {
    apiMock.markSiteDesignation.getMarkSiteDesignation.mockResolvedValue(record({ letterExists: true }));
    apiMock.markSiteDesignation.getMarkSiteDesignationLetter.mockResolvedValue({ blob: new Blob(['pdf']), filename: 'msd.pdf' });
    renderPage();

    await ready();
    // Once a letter exists the same button reads "View Letter" and downloads instead of creating.
    await userEvent.click(screen.getByRole('button', { name: /View Letter/i }));

    await waitFor(() =>
      expect(apiMock.markSiteDesignation.getMarkSiteDesignationLetter).toHaveBeenCalledWith(5, expect.anything()),
    );
    expect(navigate).not.toHaveBeenCalledWith('/mark-site-designations/5/letter');
  });

  it('reports a failed letter download', async () => {
    apiMock.markSiteDesignation.getMarkSiteDesignation.mockResolvedValue(record({ letterExists: true }));
    apiMock.markSiteDesignation.getMarkSiteDesignationLetter.mockRejectedValue(new Error('Letter unavailable.'));
    renderPage();

    await ready();
    await userEvent.click(screen.getByRole('button', { name: /View Letter/i }));

    expect((await screen.findAllByText(/Letter unavailable\./i)).length).toBeGreaterThan(0);
  });
});

describe('View Mark Site Designation — sparse and fully populated records', () => {
  it('renders a designation with every optional field absent', async () => {
    apiMock.markSiteDesignation.getMarkSiteDesignation.mockResolvedValue({
      haulingMarkAuthorizationId: 5,
      timberMark: 'TM1234',
      markHolderName: null,
      markHolderClient: null,
      markHolderLoc: null,
      markStatus: null,
      effectiveDate: null,
      expiryDate: null,
      geographicLocation: null,
      estimatedVolume: null,
      estimatedTruckLoads: null,
      population: null,
      timberDescription: null,
      otherRequirements: null,
      transportationDateDesc: null,
      exceptions: null,
      conditions: null,
      scaleSites: null,
      speciesContent: null,
      letterExists: false,
    });
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    expect(controlById(container, 'mark-holder-name')).toHaveTextContent('—');
  });

  it('renders a designation carrying every collection', async () => {
    apiMock.markSiteDesignation.getMarkSiteDesignation.mockResolvedValue(
      record({
        markHolderClient: '00012345',
        markHolderLoc: '01',
        population: 'P1',
        timberDescription: 'Cedar and fir',
        otherRequirements: 'Daylight hauling',
        transportationDateDesc: 'Year round',
        exceptions: ['EX1'],
        conditions: [{ scaleAuthConditionId: 12, scaleAuthConditionTitle: 'No night hauling', scaleAuthConditionDesc: 'Daylight only', ministryStandardInd: 'Y' }],
        scaleSites: [{ scaleSiteIdNmbr: 'SS-77', siteName: 'North Yard' }],
        speciesContent: [{ speciesCode: 'FIR', contentPercent: 60 }],
      }),
    );
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    expect(container.textContent ?? '').toContain('SS-77');
    expect(container.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
  });
});
