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

import ScaleSiteRiskAssessmentsPage from './index';

const mockSearch = vi.fn();

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/hooks/useLovOptions', () => ({
  useLovOptions: vi.fn(),
}));

vi.mock('@/services/APIs', () => ({
  default: {
    scaleSiteRiskAssessments: {
      searchScaleSiteRiskAssessmentsPage: (...args: unknown[]) => mockSearch(...args),
    },
    lov: {
      getStaticLov: vi.fn(),
      getScaleMethodTypeLov: vi.fn(),
    },
  },
}));

vi.mock('@/components/core/PageTitle', () => ({
  default: ({ title }: { title: string }) => <div>{title}</div>,
}));

// The owner type-ahead as a plain box reporting what is typed: the page's ClientLocCombo still reads a
// typed client number (and location) out of it, as it does in the app.
vi.mock('@/components/core/ClientCombo', () => ({
  default: ({ id, onTermChange }: { id: string; onTermChange?: (term: string) => void }) => (
    <input id={id} role="combobox" onChange={(e) => onTermChange?.(e.target.value)} />
  ),
}));

describe('ScaleSiteRiskAssessmentsPage', () => {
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
          riskQuestionnaireId: 2822,
          riskRating: 5,
          maxRiskRating: 20,
          riskTypeCode: 'L',
          codeDescription: 'Low',
          scaleSiteIdNmbr: '424',
          versionNo: 2,
          siteName: 'DUNKLEY LUMBER',
          district: 'ROM - Prince George Natural Resource District',
          methodTypeCodeName: 'Weight Scale',
          ownerClientNumber: '00001517',
          ownerClientLocnCode: '00',
        },
      ],
      totalElements: 1,
      totalPages: 1,
      pageNumber: 0,
      pageSize: 20,
    });
    mockUseAuth.mockReturnValue(createAuthContextValue());
    mockUseLovOptions.mockReturnValue({
      data: [{ code: 'W', description: 'Weight Scale' }],
      isLoading: false,
      error: null,
    });
  });

  const renderPage = () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ScaleSiteRiskAssessmentsPage />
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

    fireEvent.change(screen.getByLabelText('Scale Site #'), { target: { value: '424' } });
    fireEvent.change(screen.getByLabelText('Scale Site Name'), { target: { value: 'dunk%' } });
    // A client number typed with its location sets both (picking a suggestion would too).
    fireEvent.change(document.getElementById('ownerClientNumber') as HTMLInputElement, {
      target: { value: '1517-00' },
    });
    fireEvent.click(getSearchButton());

    await waitFor(() =>
      expect(mockSearch).toHaveBeenCalledWith(
        { scaleSiteIdNmbr: '424', siteName: 'dunk%', ownerClientNumber: '1517', ownerClientLocnCode: '00' },
        { pageNumber: 0, pageSize: 20 },
        'token',
      ),
    );
    await waitFor(() => expect(screen.getByText('DUNKLEY LUMBER')).toBeTruthy());
    expect(screen.getByRole('link', { name: '2822' }).getAttribute('href')).toBe(
      '/scale-site-risk-assessments/view/2822',
    );
    expect(screen.getByRole('link', { name: '424' }).getAttribute('href')).toBe('/scale-sites/view/424');
    expect(screen.getByText('00001517 / 00')).toBeTruthy();
    expect(screen.getByText('ROM - Prince George Natural Resource District')).toBeTruthy();
  });

  it('has no primary / secondary sort selects', () => {
    renderPage();

    expect(screen.queryByLabelText('Primary Sort')).toBeNull();
    expect(screen.queryByLabelText('Secondary Sort')).toBeNull();
  });

  it('re-queries the server sorted by the clicked headers, in order', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Scale Site #'), { target: { value: '42%' } });
    fireEvent.click(getSearchButton());
    await waitFor(() => expect(screen.getByText('DUNKLEY LUMBER')).toBeTruthy());

    fireEvent.click(screen.getByTestId('scale-site-risk-assessment-search-sort-SITE_TYPE'));
    await waitFor(() =>
      expect(mockSearch).toHaveBeenLastCalledWith(
        { scaleSiteIdNmbr: '42%' },
        { pageNumber: 0, pageSize: 20, sortBy: ['SITE_TYPE'], sortDirection: ['ASC'] },
        'token',
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId('scale-site-risk-assessment-search-sort-SITE_TYPE')).toBeTruthy(),
    );
    fireEvent.click(screen.getByTestId('scale-site-risk-assessment-search-sort-SITE_TYPE'));
    await waitFor(() =>
      expect(mockSearch).toHaveBeenLastCalledWith(
        { scaleSiteIdNmbr: '42%' },
        { pageNumber: 0, pageSize: 20, sortBy: ['SITE_TYPE'], sortDirection: ['DESC'] },
        'token',
      ),
    );
  });
});
