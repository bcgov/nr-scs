import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

// The restricted client comes from the active-client hook rather than the auth user.
vi.mock('@/context/activeClient/useActiveClient', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/context/activeClient/useActiveClient');
  return { ...actual, useActiveClient: () => ({ activeClient: '00012345' }) };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';

import QueriesScalers from './index';

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  sessionStorage.clear();
  apiMock.lov.getAppointmentTypeLov.mockResolvedValue([
    { code: 'O', description: 'Official' },
    { code: '', description: 'Blank code' },
    { description: 'No code' },
  ] as never);
  apiMock.lov.getScalerTrainingTypeLov.mockResolvedValue([{ code: '1', description: 'Basic' }, { code: '', description: 'Blank' }] as never);
});

const renderPage = (options: Record<string, unknown> = {}) => renderWithProviders(<QueriesScalers />, options);
const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);
const optionTexts = (container: HTMLElement, id: string) =>
  Array.from(controlById<HTMLSelectElement>(container, id).options).map((o) => o.textContent);

// useLovOptions caches each LOV module-wide after its first success, so the option checks run first.
describe('Queries — Scalers — lookups', () => {
  it('offers only appointment and training types that have a code', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(optionTexts(container, 'scalerAppointmentType')).toContain('Official'));
    expect(optionTexts(container, 'scalerAppointmentType')).not.toContain('Blank code');
    expect(optionTexts(container, 'scalerAppointmentType')).not.toContain('No code');
    await waitFor(() => expect(optionTexts(container, 'scalarTrainingType')).toContain('Basic'));
    expect(optionTexts(container, 'scalarTrainingType')).not.toContain('Blank');
  });
});

describe('Queries — Scalers — a client-restricted user', () => {
  it('is listed their own client\'s scaler straight away, with no search form', async () => {
    apiMock.client.searchClients.mockResolvedValue({
      content: [{ clientNumber: '00012345', clientLocnCode: '00', companyName: 'ACME LOGGING LTD.' }],
      totalElements: 1,
      totalPages: 1,
      pageNumber: 0,
      pageSize: 1,
    } as never);
    const { container } = renderPage({ roles: ['SCS_INDUSTRY_SCALER'], clientNumbers: ['00012345'] });

    // The header names their client; there are no criteria and no Search, as on the Clients page.
    expect(await screen.findByText('Scaler record of: 00012345 · ACME LOGGING LTD.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Scaler' })).toBeInTheDocument();
    expect(container.querySelector('#scalerClient')).toBeNull();
    expect(container.querySelector('#scalerLicenceNo')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Search$/i })).not.toBeInTheDocument();
    // Their scaler is listed straight away; the API binds their client.
    await waitFor(() => expect(apiMock.scalers.searchScalers).toHaveBeenCalled());
  });
});

describe('Queries — Scalers — after a search', () => {
  it('lets a failed search be dismissed', async () => {
    apiMock.scalers.searchScalers.mockRejectedValue(new Error('Search exploded.'));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: 'S1' } });
    submit(container);
    await screen.findAllByText('Search failed');

    fireEvent.click(screen.getAllByRole('button', { name: /close notification/i })[0]);

    await waitFor(() => expect(screen.queryByText('Search failed')).not.toBeInTheDocument());
  });

  it('offers Create Scaler beside the page title, before any search', async () => {
    const { container } = renderPage();

    const create = await screen.findByRole('button', { name: /Create Scaler/i });
    expect(container.querySelector('.title-container .page-title-actions')).toContainElement(create);
    fireEvent.click(create);
    // With the breadcrumb trail, so the create page shows the way it was reached.
    expect(navigate).toHaveBeenCalledWith(
      '/scalers/create',
      expect.objectContaining({ state: expect.objectContaining({ trail: expect.any(Array) }) }),
    );
    const [, options] = navigate.mock.calls.at(-1) as [string, { state: { trail: { path?: string }[] } }];
    expect(options.state.trail.length).toBeGreaterThan(0);
  });
});
