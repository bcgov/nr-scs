import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';
import type { AuthContextType } from '@/context/auth/AuthContext';
import { SYS_ADMIN_ROLE } from '@/context/auth/types';
import * as authModule from '@/context/auth/useAuth';

import CheckScaleViewPage from './index';

const mockGetCheckScale = vi.fn();
const mockGetStaticLov = vi.fn();
const mockDeleteCheckScale = vi.fn();
const mockNavigate = vi.fn();

vi.mock('@/context/auth/useAuth', () => ({ useAuth: vi.fn() }));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('@/services/APIs', () => ({
  BackendApiConfig: { BASE: '/api' },
  default: {
    checkScale: {
      getCheckScale: (...args: unknown[]) => mockGetCheckScale(...args),
      deleteCheckScale: (...args: unknown[]) => mockDeleteCheckScale(...args),
    },
    lov: { getStaticLov: (...args: unknown[]) => mockGetStaticLov(...args) },
  },
}));

// The page's actions sit beside its title (PageTitle's children), so the stand-in keeps them.
vi.mock('@/components/core/PageTitle', () => ({
  default: ({ title, children }: { title: string; children?: ReactNode }) => (
    <div>
      {title}
      {children}
    </div>
  ),
}));

const checkScale = {
  checkScaleId: 42,
  ckscType: 'CKSC',
  checkScaleTypeCode: 'CKSC',
  speciesSummary: [],
};

/**
 * Renders the check-scale view for `roles`. The action row is what these tests are about: the route
 * itself only requires CHECK_SCALE_QUERY, so each control names its own permission from matrix §I.
 */
const renderPage = (roles: string[], backTo?: string) => {
  vi.mocked(authModule.useAuth).mockReturnValue({
    // A forest client is always supplied: a client-scoped role held without one grants *nothing*, so
    // every negative assertion below would pass for the wrong reason. See the RBAC note's testing
    // gotcha, which caught eight fixtures doing exactly that.
    user: {
      roles,
      privileges: Object.fromEntries(roles.map((role) => [role, null])),
      clientNumbers: ['00001074'],
    },
    isLoggedIn: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    userToken: vi.fn().mockResolvedValue('token'),
  } as AuthContextType);

  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter
        initialEntries={[
          backTo ? { pathname: '/check-scales/view/42', state: { backTo } } : '/check-scales/view/42',
        ]}
      >
        <Routes>
          <Route path="/check-scales/view/:checkScaleId" element={<CheckScaleViewPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

/**
 * The title's action row, once the record has loaded (its details card is on screen). There is no
 * Back button: as nr-cbr, the breadcrumb is the way back.
 *
 * Scoped to the row rather than queried off `screen`, and matched on text rather than by role, for
 * two reasons that both bite on the Delete button: the confirmation dialog has a "Delete" of its
 * own once open, and Carbon prefixes a danger button's label with a
 * visually-hidden "danger" span, so neither its accessible name nor its own `textContent` is
 * "Delete". Reading the row's text is what stays true regardless of how Carbon composes the button.
 */
const actionRow = async () => {
  await screen.findByTestId('check-scale-summary');
  return document.querySelector<HTMLElement>('.page-title-actions')!;
};

const rowHas = (row: HTMLElement, label: string) => (row.textContent ?? '').includes(label);

describe('CheckScaleViewPage — action row gating', () => {
  beforeEach(() => {
    mockGetCheckScale.mockReset();
    mockGetStaticLov.mockReset();
    mockGetCheckScale.mockResolvedValue(checkScale);
    mockGetStaticLov.mockResolvedValue([]);
  });

  /**
   * §I gives the Check Scaler `CR` on create and `RU` on the record, and the `D` only to `ADM`'s
   * `RUD`. So this role edits and issues the advisory letter — and the Delete stays hidden. That last
   * assertion is what pins the CHECK_SCALE_DELETE decision. Recording another check scale is the
   * Scaler's Check Scales tab's and the Create menu's, so no role gets Add Check Scale here.
   */
  it('gives a Check Scaler Edit and Create Letter — but not Delete, and no Add Check Scale', async () => {
    renderPage(['SCS_CHECK_SCALER']);
    const row = await actionRow();

    // Edit covers the whole page, so it is this row's first action.
    const edit = screen.getByRole('button', { name: 'Edit Check Scale' });
    expect(row.firstElementChild).toBe(edit);
    expect(rowHas(row, 'Create Letter')).toBe(true);
    expect(rowHas(row, 'Add Check Scale')).toBe(false);
    expect(rowHas(row, 'Delete')).toBe(false);
  });

  it('gives an administrator the whole row, Delete included', async () => {
    renderPage([SYS_ADMIN_ROLE]);
    const row = await actionRow();

    expect(rowHas(row, 'Delete')).toBe(true);
    // nr-cbr: no Back button, and Delete is tertiary-danger and last.
    expect(rowHas(row, 'Back')).toBe(false);
    const del = row.lastElementChild as HTMLElement;
    expect(del.textContent).toContain('Delete');
    expect(del.classList.contains('cds--btn--danger--tertiary')).toBe(true);
    expect(rowHas(row, 'Add Check Scale')).toBe(false);
  });

  it('offers even an administrator no Edit or Delete on a legacy (LGCS) record, and says why', async () => {
    mockGetCheckScale.mockResolvedValue({ ...checkScale, ckscType: 'LGCS' });
    renderPage([SYS_ADMIN_ROLE]);
    const row = await actionRow();

    expect(rowHas(row, 'Edit')).toBe(false);
    expect(rowHas(row, 'Delete')).toBe(false);
    expect(rowHas(row, 'Create Letter')).toBe(true);
    expect(screen.getByTestId('check-scale-legacy-tag')).toHaveTextContent('Legacy record');
    expect(screen.getByTestId('check-scale-legacy-notice')).toBeInTheDocument();
  });

  /**
   * §I is `-` throughout for the Scale Site Owner: the site record's Check Scales *tab* is granted,
   * the check-scale record is not. Such a caller cannot route here at all, but the page must not rely
   * on that — every control disappears; the breadcrumb is still the way off the page.
   */
  it('leaves the action row empty for a role holding no check-scale verbs', async () => {
    renderPage(['SCS_OWNER']);
    const row = await actionRow();

    for (const hidden of ['Edit', 'Create Letter', 'Add Check Scale', 'Delete']) {
      expect(rowHas(row, hidden), `${hidden} should be hidden`).toBe(false);
    }
    expect(screen.queryByRole('button', { name: 'Edit Check Scale' })).not.toBeInTheDocument();
  });
});

describe('CheckScaleViewPage — delete', () => {
  beforeEach(() => {
    mockGetCheckScale.mockReset();
    mockGetStaticLov.mockReset();
    mockDeleteCheckScale.mockReset();
    mockNavigate.mockReset();
    mockGetCheckScale.mockResolvedValue(checkScale);
    mockGetStaticLov.mockResolvedValue([]);
    mockDeleteCheckScale.mockResolvedValue(undefined);
  });

  // Opens the confirm modal via the action-row Delete button (found by row text, not accessible name:
  // Carbon prefixes a danger button's label with a visually-hidden "danger" span).
  const openConfirmModal = async () => {
    const row = await actionRow();
    const deleteButton = within(row)
      .getAllByRole('button')
      .find((b) => (b.textContent ?? '').includes('Delete'))!;
    fireEvent.click(deleteButton);
  };

  it('deletes the record and navigates back on confirm', async () => {
    renderPage([SYS_ADMIN_ROLE]);
    await openConfirmModal();

    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Delete$/ }));

    await waitFor(() => expect(mockDeleteCheckScale).toHaveBeenCalledWith('42', 'token'));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(-1));
  });

  it('returns to the backTo list on confirm when route state supplies one', async () => {
    renderPage([SYS_ADMIN_ROLE], '/scalers/view/167Y?tab=check-scales');
    await openConfirmModal();

    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Delete$/ }));

    await waitFor(() => expect(mockDeleteCheckScale).toHaveBeenCalledWith('42', 'token'));
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/scalers/view/167Y?tab=check-scales'),
    );
  });

  it('does not delete when the confirmation is cancelled', async () => {
    renderPage([SYS_ADMIN_ROLE]);
    await openConfirmModal();

    fireEvent.click(await screen.findByRole('button', { name: /cancel/i }));

    expect(mockDeleteCheckScale).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows an error and stays on the page when the delete fails', async () => {
    mockDeleteCheckScale.mockRejectedValue(new Error('boom'));
    renderPage([SYS_ADMIN_ROLE]);
    await openConfirmModal();

    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Delete$/ }));

    expect(await screen.findByText('Delete failed')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
