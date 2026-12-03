// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '../../../config/tests/setup-env';
import type { AuthContextType } from '../../../context/auth/AuthContext';
import * as authModule from '../../../context/auth/useAuth';
import { SYS_ADMIN_ROLE } from '@/context/auth/types';
import { clearAllPersistentState } from '../../../hooks/usePersistentState';
import * as lovOptionsModule from '../../../hooks/useLovOptions';

import ScalerRiskAssessmentsPage from './index';

const mockSearch = vi.fn();

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/hooks/useLovOptions', () => ({
  useLovOptions: vi.fn(),
}));

vi.mock('@/services/APIs', () => ({
  default: {
    scalerRiskAssessments: {
      searchScalerRiskAssessmentsPage: (...args: unknown[]) => mockSearch(...args),
    },
    lov: {
      getStaticLov: vi.fn(),
    },
  },
}));

vi.mock('@/components/core/PageTitle', () => ({
  default: ({ title }: { title: string }) => <div>{title}</div>,
}));

// The client type-ahead as a plain box reporting what is typed: the page's ClientLocCombo still reads a
// typed client number out of it, as it does in the app.
vi.mock('@/components/core/ClientCombo', () => ({
  default: ({ id, onTermChange }: { id: string; onTermChange?: (term: string) => void }) => (
    <input id={id} role="combobox" onChange={(e) => onTermChange?.(e.target.value)} />
  ),
}));

describe('ScalerRiskAssessmentsPage', () => {
  const mockUseAuth = vi.mocked(authModule.useAuth);
  const mockUseLovOptions = vi.mocked(lovOptionsModule.useLovOptions);

  const createAuthContextValue = (): AuthContextType => ({
    // An administrator, so permission-gated links render: these tests are about the component.
    user: { roles: [SYS_ADMIN_ROLE], privileges: { [SYS_ADMIN_ROLE]: null } },
    isLoggedIn: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    userToken: vi.fn().mockResolvedValue('token'),
  });

  beforeEach(() => {
    clearAllPersistentState();
    mockSearch.mockReset();
    mockSearch.mockResolvedValue({
      content: [
        {
          riskQuestionnaireId: 723,
          riskRating: 9,
          maxRiskRating: 63,
          numResp: 1,
          questCount: 7,
          riskTypeCode: 'L',
          codeDescription: 'Low',
          rangeLowValue: 0,
          rangeHighValue: 11,
          versionNo: 1,
          scalerLicenceNo: '9710',
          scalerClientLoc: '00047212 / 00',
          orgUnitName: 'Prince George Natural Resource District',
          clientName: 'CARDANI, FRIEDRICH',
        },
      ],
      totalElements: 1,
      totalPages: 1,
      pageNumber: 0,
      pageSize: 20,
    });
    mockUseAuth.mockReturnValue(createAuthContextValue());
    mockUseLovOptions.mockReturnValue({
      data: [{ code: 'SCS', description: 'Scaler Licence' }],
      isLoading: false,
      error: null,
    });
  });

  const renderPage = () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ScalerRiskAssessmentsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  const getSearchButton = (): HTMLButtonElement => {
    const buttons = screen.getAllByRole('button', { name: 'Search' });
    return buttons[buttons.length - 1] as HTMLButtonElement;
  };

  it('submits the search and renders one page of results', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Assessment ID'), { target: { value: '7%' } });
    fireEvent.change(screen.getByLabelText('Licence #'), { target: { value: '9710' } });
    fireEvent.click(getSearchButton());

    await waitFor(() =>
      expect(mockSearch).toHaveBeenCalledWith(
        { riskQuestionnaireId: '7%', scalerLicenceNo: '9710' },
        { pageNumber: 0, pageSize: 20 },
        'token',
      ),
    );
    await waitFor(() => expect(screen.getByText('CARDANI, FRIEDRICH')).toBeTruthy());
    expect(screen.getByRole('link', { name: '723' }).getAttribute('href')).toBe(
      '/scaler-risk-assessments/view/723',
    );
    expect(screen.getByRole('link', { name: '9710' }).getAttribute('href')).toBe('/scalers/view/9710');
    expect(screen.getByText('00047212 / 00')).toBeTruthy();
    expect(screen.getByText('0-11')).toBeTruthy();
  });

  it('has no primary / secondary sort selects', () => {
    renderPage();

    expect(screen.queryByLabelText('Primary Sort')).toBeNull();
    expect(screen.queryByLabelText('Secondary Sort')).toBeNull();
  });

  it('re-queries the server sorted by the clicked headers, in order', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Licence #'), { target: { value: '97%' } });
    fireEvent.click(getSearchButton());
    await waitFor(() => expect(screen.getByText('CARDANI, FRIEDRICH')).toBeTruthy());

    fireEvent.click(screen.getByTestId('scaler-risk-assessment-search-sort-LEVEL'));
    await waitFor(() =>
      expect(mockSearch).toHaveBeenLastCalledWith(
        { scalerLicenceNo: '97%' },
        { pageNumber: 0, pageSize: 20, sortBy: ['LEVEL'], sortDirection: ['ASC'] },
        'token',
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId('scaler-risk-assessment-search-sort-REG_DIST')).toBeTruthy(),
    );
    fireEvent.click(screen.getByTestId('scaler-risk-assessment-search-sort-REG_DIST'));
    await waitFor(() =>
      expect(mockSearch).toHaveBeenLastCalledWith(
        { scalerLicenceNo: '97%' },
        { pageNumber: 0, pageSize: 20, sortBy: ['LEVEL', 'REG_DIST'], sortDirection: ['ASC', 'ASC'] },
        'token',
      ),
    );
  });
});
