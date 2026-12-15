// @vitest-environment happy-dom

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '../../../config/tests/setup-env';
import { ActiveClientContext } from '@/context/activeClient/ActiveClientContext';
import type { AuthContextType } from '../../../context/auth/AuthContext';
import * as authModule from '../../../context/auth/useAuth';
import { SYS_ADMIN_ROLE } from '@/context/auth/types';
import { clearAllPersistentState } from '../../../hooks/usePersistentState';
import * as lovOptionsModule from '../../../hooks/useLovOptions';

import ScalersSearchPage from './index';

const mockNavigate = vi.fn();
const mockSearchScalers = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return Object.assign({}, actual, {
    useNavigate: () => mockNavigate,
  });
});

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/hooks/useLovOptions', () => ({
  useLovOptions: vi.fn(),
}));

vi.mock('@/services/APIs', () => ({
  default: {
    scalers: {
      searchScalers: (...args: unknown[]) => mockSearchScalers(...args),
    },
    // The locked client's name lookup (LockedClientField); no name found, so the number stands alone.
    client: {
      searchClients: vi.fn().mockResolvedValue({ content: [] }),
    },
    lov: {
      getAppointmentTypeLov: vi.fn(),
      getScalerTrainingTypeLov: vi.fn(),
      getStaticLov: vi.fn(),
    },
  },
}));

vi.mock('@/components/core/PageTitle', () => ({
  default: ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <div>
      {title}
      {subtitle ? <p>{subtitle}</p> : null}
    </div>
  ),
}));

vi.mock('@/components/core/DistrictSelect', () => ({
  default: () => <div>District Select</div>,
}));

// The client type-ahead (internal users); an external user gets a read-only box instead.
vi.mock('@/components/core/ClientCombo', () => ({
  default: ({ selectedLabel }: { selectedLabel: string }) => (
    <div data-testid="client-combo">{selectedLabel}</div>
  ),
}));

/** A page of results, as GET /scalers/search returns it. */
const pageOf = (content: unknown[]) => ({ content, totalElements: content.length, totalPages: 1, pageNumber: 0, pageSize: 20 });

/** The read-only client box an external (client-restricted) user sees in place of the type-ahead. */
/** A restricted user's client, shown as read-only text (LockedClientField), not an input. */
const lockedClient = () => document.querySelector<HTMLElement>('span#scalerClient');

/**
 * Focused on the permission gating of this page's two entry points, which are separate matrix rows:
 * the parameter search (Queries – Scalers), the Create Scaler button (Scaler – Create), and the
 * "OR enter check scale #" search, which legacy gated on the `checkScaleView` action.
 */
describe('ScalersSearchPage — permission gating', () => {
  const mockUseAuth = vi.mocked(authModule.useAuth);
  const mockUseLovOptions = vi.mocked(lovOptionsModule.useLovOptions);

  const createAuthContextValue = (): AuthContextType => ({
    user: { roles: [SYS_ADMIN_ROLE], privileges: { [SYS_ADMIN_ROLE]: null } },
    isLoggedIn: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    userToken: vi.fn().mockResolvedValue('token'),
    forceRefreshSession: vi.fn(),
  });

  const signInAs = (roles: string[]) =>
    mockUseAuth.mockReturnValue({
      ...createAuthContextValue(),
      user: { roles, privileges: {}, clientNumbers: ['00001074'] },
    });

  beforeEach(() => {
    clearAllPersistentState();
    mockNavigate.mockReset();
    mockSearchScalers.mockReset();
    mockSearchScalers.mockResolvedValue(pageOf([]));
    mockUseAuth.mockReturnValue(createAuthContextValue());
    mockUseLovOptions.mockReturnValue({
      data: [{ code: 'A', description: 'Acting' }],
      isLoading: false,
      error: null,
    });
  });

  const renderPage = (activeClient?: string, clientNumbers: string[] = []) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <ActiveClientContext.Provider
          value={{
            clientNumbers,
            activeClient,
            setActiveClient: vi.fn(),
            canSwitch: clientNumbers.length > 1,
          }}
        >
          <MemoryRouter>
            <ScalersSearchPage />
          </MemoryRouter>
        </ActiveClientContext.Provider>
      </QueryClientProvider>,
    );
  };

  it('offers an administrator both the parameter search and the check scale # search', () => {
    renderPage();

    expect(screen.getByLabelText('Check Scale #')).toBeInTheDocument();
  });

  /**
   * Legacy parity: `scalerSearch.jsp:85-105` wraps the Check Scale # field in
   * `webade:ifUserCanPerformAction action="checkScaleView"`, and matrix §I is `-` on every Check
   * Scale row for this role. It matters beyond tidiness — the check-scale branch of legacy's search
   * carried no client override, so hiding the field is what kept a client-restricted user from
   * reaching another client's check scale by number.
   */
  it('hides the check scale # search from an Industry Scaler', () => {
    signInAs(['SCS_INDUSTRY_SCALER']);

    renderPage();

    // The parameter search is still there — this role holds SCALER_QUERY.
    expect(screen.getByText('Scaler Search')).toBeInTheDocument();
    expect(screen.queryByLabelText('Check Scale #')).not.toBeInTheDocument();
  });

  it('hides the Create Scaler entry point from an Industry Scaler', () => {
    signInAs(['SCS_INDUSTRY_SCALER']);

    renderPage();

    expect(screen.queryByRole('button', { name: /create scaler/i })).not.toBeInTheDocument();
  });

  /**
   * The client filter has to follow the client switcher, not simply the first client the user holds —
   * otherwise a multi-client user's search would be seeded with one client while the API scoped the
   * same request to another, and the results would silently contradict the form.
   */
  describe('client filter follows the active client', () => {
    const restrictedUser = (clientNumbers: string[]) =>
      mockUseAuth.mockReturnValue({
        ...createAuthContextValue(),
        user: {
          roles: ['SCS_INDUSTRY_SCALER'],
          privileges: {},
          clientNumbers,
          isClientRestricted: true,
        },
      });

    // An Industry Scaler is listed its own client's scaler straight away: no form (as on Clients), and
    // the header names the switched-to client, not the first one held.
    it('names the switched-to client in the header, not the first one held, with no search form', () => {
      restrictedUser(['00001074', '00002000', '00003111']);

      renderPage('00002000', ['00001074', '00002000', '00003111']);

      expect(screen.getByText('Scaler record of: 00002000')).toBeInTheDocument();
      expect(lockedClient()).toBeNull();
      expect(screen.queryByTestId('client-combo')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Licence #')).not.toBeInTheDocument();
    });

    it('lists a single-client user their scaler straight away, linked', async () => {
      restrictedUser(['00001074']);
      mockSearchScalers.mockResolvedValue(pageOf([{ scalerLicenceNo: 'IB60', scalerClientLoc: '00001074 / 00' }]));

      renderPage('00001074', ['00001074']);

      expect(screen.getByText('Scaler record of: 00001074')).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: 'IB60' })).toHaveAttribute('href', '/scalers/view/IB60');
    });

    it('leaves the filter free for an internal user', () => {
      renderPage();

      // The type-ahead, nothing picked, and no locked box.
      expect(screen.getByTestId('client-combo')).toHaveTextContent('');
      expect(lockedClient()).toBeNull();
    });

    /**
     * A Scale Site Owner sees scalers as licence numbers only — those authorized at its sites — and
     * searches by licence # alone (business decision, 2026-12-15): no client field, no name or code
     * criteria, and a results table with the Licence # column alone, as plain text (no scaler record).
     */
    describe('Scale Site Owner', () => {
      const signInAsOwner = () =>
        mockUseAuth.mockReturnValue({
          ...createAuthContextValue(),
          user: {
            roles: ['SCS_OWNER'],
            privileges: {},
            clientNumbers: ['00001074'],
            isClientRestricted: true,
          },
        });

      it('has no search form: the header names the client whose sites are listed', () => {
        signInAsOwner();

        renderPage('00001074', ['00001074']);

        expect(screen.getByText('Scaler')).toBeInTheDocument();
        expect(screen.queryByText('Scaler Search')).not.toBeInTheDocument();
        // The header names the owner's client, whose sites the listed scalers are authorized at.
        expect(
          screen.getByText('Scalers currently authorized at the scale sites of: 00001074'),
        ).toBeInTheDocument();
        expect(screen.queryByLabelText('Licence #')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Search$/ })).not.toBeInTheDocument();
        expect(lockedClient()).toBeNull();
        expect(screen.queryByTestId('client-combo')).not.toBeInTheDocument();
        for (const label of ['Last Name', 'First Name', 'Licence Type', 'Appointment Type', 'Exam / Upgrade']) {
          expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
        }
        expect(screen.queryByText('District Select')).not.toBeInTheDocument();
      });

      // The owner's own client's scaler comes back in full and is the one row that opens (2026-12-15).
      it("links the owner's own scaler record, and no other", async () => {
        signInAsOwner();
        mockSearchScalers.mockResolvedValue(
          pageOf([{ scalerLicenceNo: 'IB60', scalerClientLoc: '00001074 / 00' }, { scalerLicenceNo: '554D' }]),
        );

        renderPage('00001074', ['00001074']);

        expect(await screen.findByRole('link', { name: 'IB60' })).toHaveAttribute('href', '/scalers/view/IB60');
        expect(screen.getByText('554D')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: '554D' })).toBeNull();
      });

      it('lists every column straight away, with "—" for another person\'s scaler, unlinked', async () => {
        signInAsOwner();
        mockSearchScalers.mockResolvedValue(pageOf([{ scalerLicenceNo: '554D' }]));

        renderPage('00001074', ['00001074']);

        await waitFor(() => expect(screen.getByText('554D')).toBeInTheDocument());
        expect(mockSearchScalers.mock.calls[0][0]).toEqual({});
        expect(screen.queryByRole('link', { name: '554D' })).toBeNull();
        // Every column, but another person's scaler is a licence number: the rest of its row reads "—".
        const row = screen.getByText('554D').closest('tr') as HTMLElement;
        expect(within(row).getAllByText('—')).toHaveLength(6);
        // Only the licence # sorts: the other headers are plain, with no sort control.
        expect(screen.getByText('Last Name').closest('button')).toBeNull();
        expect(screen.getByText('Scaler (Client / Loc)').closest('button')).toBeNull();
      });
    });
  });

  /**
   * `scalarTrainingType` is a SCALER_TRAINING_TYPE LOV code, not a number: legacy `scalerSearch.jsp`
   * renders this field from that LOV, and the package's `p_scalar_training_type` is a VARCHAR2. The
   * page previously hardcoded Exam/Upgrade as "E"/"U" and sent `Number(value)`, so every selection
   * put `NaN` on the wire and the search came back 500.
   */
  describe('Exam / Upgrade filter', () => {
    it('offers the training-type LOV rather than a hardcoded Exam/Upgrade pair', () => {
      renderPage();

      const select = screen.getByLabelText('Exam / Upgrade');
      expect(select).toContainHTML('Acting');
      expect(select).not.toContainHTML('>Upgrade<');
    });

    it('sends the selected training type as a code, not a number', async () => {
      renderPage();

      await userEvent.selectOptions(screen.getByLabelText('Exam / Upgrade'), 'A');
      await userEvent.click(screen.getAllByRole('button', { name: /^search$/i })[0]);

      await waitFor(() =>
        expect(mockSearchScalers).toHaveBeenCalledWith(
          expect.objectContaining({ scalarTrainingType: 'A' }),
          expect.anything(),
          expect.anything(),
        ),
      );
    });
  });

  /**
   * Regression: an invalid search submitted after a valid one used to leave the prior results on
   * screen with no error shown. TableResource only surfaces its error state when it has no content
   * to fall back to, so the previous run's rows kept displaying. The page now derives a `serverError`
   * from the failed mutation and renders an error banner with the backend's description.
   */
  describe('invalid search after a valid one', () => {
    it('replaces stale results with an error banner when the follow-up search fails', async () => {
      mockSearchScalers.mockReset();
      mockSearchScalers.mockResolvedValueOnce(
        pageOf([{ scalerLicenceNo: '12345', clientName: 'Smith', legalFirstName: 'John' }]),
      );

      renderPage();

      await userEvent.click(screen.getAllByRole('button', { name: /^search$/i })[0]);

      // Valid search: rows show, no error banner.
      await waitFor(() => expect(screen.getByText('12345')).toBeInTheDocument());
      expect(screen.queryByText('Search failed')).not.toBeInTheDocument();

      // Follow-up search rejects with the backend's { message } error shape.
      mockSearchScalers.mockRejectedValueOnce({
        response: { data: { message: 'Licence number must be numeric.' } },
      });

      await userEvent.click(screen.getAllByRole('button', { name: /^search$/i })[0]);

      // The error banner appears with the backend description — the stale-results-instead-of-error fix.
      await waitFor(() => expect(screen.getByText('Search failed')).toBeInTheDocument());
      expect(screen.getByText('Licence number must be numeric.')).toBeInTheDocument();

      // The prior run's rows are cleared so they can't be read as the failed query's results.
      expect(screen.queryByText('12345')).not.toBeInTheDocument();
    });
  });
});
