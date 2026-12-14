// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';
import type { AuthContextType } from '@/context/auth/AuthContext';
import { SYS_ADMIN_ROLE } from '@/context/auth/types';
import * as authModule from '@/context/auth/useAuth';

import ScaleSiteInspectionViewPage from './index';

const mockNavigate = vi.fn();
const mockGetScaleSiteInspectionDetail = vi.fn();
const mockDeleteScaleSiteInspection = vi.fn();
const mockGetScaleSiteInspectionEdit = vi.fn();
const mockUpdateScaleSiteInspection = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return Object.assign({}, actual, {
    useNavigate: () => mockNavigate,
  });
});

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/services/APIs', () => ({
  default: {
    scaleSiteInspections: {
      getScaleSiteInspectionDetail: (...args: unknown[]) => mockGetScaleSiteInspectionDetail(...args),
      deleteScaleSiteInspection: (...args: unknown[]) => mockDeleteScaleSiteInspection(...args),
      getScaleSiteInspectionEdit: (...args: unknown[]) => mockGetScaleSiteInspectionEdit(...args),
      updateScaleSiteInspection: (...args: unknown[]) => mockUpdateScaleSiteInspection(...args),
    },
  },
}));

// Renders the title's children too: the page actions sit beside the title (`page-title-actions`),
// and its breadcrumbs as links, which are the way back (there is no Back button).
vi.mock('@/components/core/PageTitle', () => ({
  default: ({
    title,
    breadCrumbs,
    children,
  }: {
    title: string;
    breadCrumbs?: { name: string; path?: string }[];
    children?: import('react').ReactNode;
  }) => (
    <div>
      {breadCrumbs?.map((crumb) =>
        crumb.path ? (
          <a key={crumb.name} href={crumb.path}>
            {crumb.name}
          </a>
        ) : null,
      )}
      {title}
      {children}
    </div>
  ),
}));

describe('ScaleSiteInspectionViewPage', () => {
  const mockUseAuth = vi.mocked(authModule.useAuth);

  const createDeferred = <T,>() => {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;

    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    return { promise, resolve, reject };
  };

  const createAuthContextValue = (): AuthContextType => ({
    // An administrator, so permission-gated controls render: these tests are about the
    // component behaviour, not authorization (see permissions.unit.test.ts for that).
    user: { roles: [SYS_ADMIN_ROLE], privileges: { [SYS_ADMIN_ROLE]: null } },
    isLoggedIn: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    userToken: vi.fn().mockResolvedValue('token'),
  });

  const renderPage = (initialEntry = '/scale-sites/SITE001/inspections/view/12345') => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/scale-sites/:scaleSiteIdNmbr/inspections/view/:inspectionId" element={<ScaleSiteInspectionViewPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  beforeEach(() => {
    mockNavigate.mockReset();
    mockGetScaleSiteInspectionDetail.mockReset();
    mockDeleteScaleSiteInspection.mockReset();
    mockDeleteScaleSiteInspection.mockResolvedValue(undefined);
    mockGetScaleSiteInspectionEdit.mockReset();
    mockUpdateScaleSiteInspection.mockReset();
    mockGetScaleSiteInspectionEdit.mockResolvedValue({
      inspectionId: 12345,
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      inspectionTypeDescription: 'Compliance',
      inspectionDate: '2026-03-10',
      inspector: 'F5E59074276C40558FF6A17CF1AB3EC2',
      siteOperatorPresentInd: 'Y',
      comments: 'General comments',
      questionResponses: [
        {
          inspectionQuestionId: 1,
          questionText: 'Was the scale head sealed?',
          answerOptions: [{ code: 'Y', description: 'Yes' }],
          inspectionAnswerCode: 'Y',
          followUpRequiredInd: 'N',
        },
      ],
    });
    mockUseAuth.mockReturnValue(createAuthContextValue());

    mockGetScaleSiteInspectionDetail.mockResolvedValue({
      inspectionId: 12345,
      inspectionTypeDescription: 'Compliance',
      inspectionDate: '2026-03-10',
      inspector: 'Jordan Smith',
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      siteLocation: 'Nanaimo',
      siteOwnerName: 'ACME FOREST PRODUCTS LTD.',
      siteTypeDisplay: 'Weight Scale, Piece Scale',
      previousInspectionId: 12001,
      recipient: 'Jordan Smith',
      siteOperatorPresentDescription: 'Yes',
      comments: 'General comments',
      questionResponses: [
        {
          questionText: 'Was the scale head sealed?',
          inspectionAnswerDescription: 'Yes',
          commentsText: 'Seal intact.',
          followUpRequiredDescription: 'Yes',
          followUpActionText: 'Document follow-up',
          followUpDueDate: '2026-04-01',
          followUpCompletedDescription: 'No',
        },
      ],
    });
  });

  it('loads and renders the inspection detail page', async () => {
    renderPage();

    await waitFor(() => {
      expect(mockGetScaleSiteInspectionDetail).toHaveBeenCalledWith(12345, 'token');
    });

    expect(await screen.findByText('Site Inspection - Compliance')).toBeTruthy();
    expect(screen.getByText('Inspection Report Details')).toBeTruthy();
    // Label-over-value text (ReadOnlyField), each value under the id its read-only input carried.
    expect(document.getElementById('inspection-scale-site-name')?.textContent).toBe('MAIN YARD');
    expect(document.getElementById('inspection-scale-site-owner')?.textContent).toBe('ACME FOREST PRODUCTS LTD.');
    expect(document.getElementById('site-operator-present')?.textContent).toBe('Yes');
    expect(document.getElementById('inspection-date')?.textContent).toBe('2026-03-10');
    expect(document.getElementById('inspection-comments')?.textContent).toBe('General comments');
    expect(screen.getByText('Questions')).toBeTruthy();
    expect(screen.getByText('Was the scale head sealed?')).toBeTruthy();
    expect(screen.getByText('Document follow-up')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send / View Report' })).toBeTruthy();
    expect((screen.getByText('Delete').closest('button') as HTMLButtonElement | null)?.disabled).toBe(false);
  });

  it('keeps the page in a loading state while the detail request is still pending', async () => {
    const deferred = createDeferred<{
      inspectionId: number;
      inspectionTypeDescription: string;
      inspectionDate: string;
      inspector: string;
      scaleSiteIdNmbr: string;
      siteName: string;
      siteLocation: string;
      siteOwnerName: string;
      siteTypeDisplay: string;
      previousInspectionId: number;
      recipient: string;
      siteOperatorPresentDescription: string;
      comments: string;
      questionResponses: Array<{
        questionText: string;
        inspectionAnswerDescription: string;
        commentsText: string;
        followUpRequiredDescription: string;
        followUpActionText: string;
        followUpDueDate: string;
        followUpCompletedDescription: string;
      }>;
    }>();

    mockGetScaleSiteInspectionDetail.mockImplementationOnce(() => deferred.promise);

    renderPage();

    await waitFor(() => {
      expect(mockGetScaleSiteInspectionDetail).toHaveBeenCalledWith(12345, 'token');
    });

    expect(screen.queryByText('Could not load inspection')).toBeNull();

    deferred.resolve({
      inspectionId: 12345,
      inspectionTypeDescription: 'Compliance',
      inspectionDate: '2026-03-10',
      inspector: 'Jordan Smith',
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      siteLocation: 'Nanaimo',
      siteOwnerName: 'ACME FOREST PRODUCTS LTD.',
      siteTypeDisplay: 'Weight Scale, Piece Scale',
      previousInspectionId: 12001,
      recipient: 'Jordan Smith',
      siteOperatorPresentDescription: 'Yes',
      comments: 'General comments',
      questionResponses: [
        {
          questionText: 'Was the scale head sealed?',
          inspectionAnswerDescription: 'Yes',
          commentsText: 'Seal intact.',
          followUpRequiredDescription: 'Yes',
          followUpActionText: 'Document follow-up',
          followUpDueDate: '2026-04-01',
          followUpCompletedDescription: 'No',
        },
      ],
    });

    expect(await screen.findByText('Inspection Report Details')).toBeTruthy();
  });

  it('opens the edit in place from the title bar, which then shows only Cancel / Save changes', async () => {
    renderPage();

    const editButton = await screen.findByRole('button', { name: 'Edit Site Inspection' });
    expect(editButton.closest('.page-title-actions')?.firstElementChild).toBe(editButton);
    fireEvent.click(editButton);

    expect(await screen.findByTestId('inspection-edit-form')).toBeTruthy();
    expect(document.querySelector('select#site-operator-present')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Site Inspection' })).toBeNull();
    const titleActions = document.querySelector('.page-title-actions') as HTMLElement;
    expect(within(titleActions).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Cancel',
      'Save changes',
    ]);
    expect(screen.queryByRole('button', { name: 'Send / View Report' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull();
    await waitFor(() =>
      expect(within(titleActions).getByRole('button', { name: 'Save changes' })).toHaveProperty('disabled', false),
    );
    expect(mockGetScaleSiteInspectionEdit).toHaveBeenCalledWith(12345, 'token');
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('navigates to the scale site compliance report for the inspection', async () => {
    renderPage();

    const reportButton = await screen.findByRole('button', { name: 'Send / View Report' });
    fireEvent.click(reportButton);

    expect(mockNavigate).toHaveBeenCalledWith('/reports/scale-site-compliance/12345');
  });

  it('Save changes returns to the values with the saved record', async () => {
    mockUpdateScaleSiteInspection.mockResolvedValue({
      inspectionId: 12345,
      inspectionTypeDescription: 'Compliance',
      scaleSiteIdNmbr: 'SITE001',
      comments: 'Updated comments',
      questionResponses: [],
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Site Inspection' }));
    await screen.findByTestId('inspection-edit-form');
    const save = screen.getByRole('button', { name: 'Save changes' });
    await waitFor(() => expect(save).toHaveProperty('disabled', false));
    fireEvent.click(save);

    await waitFor(() => expect(mockUpdateScaleSiteInspection).toHaveBeenCalledWith(12345, expect.anything(), 'token'));
    expect(await screen.findByText('Updated comments')).toBeTruthy();
    expect(screen.queryByTestId('inspection-edit-form')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows an edited field\'s error once it is left, before Save changes', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Site Inspection' }));
    await screen.findByTestId('inspection-edit-form');
    const inspectorInput = await screen.findByLabelText(/Inspector #/i);
    fireEvent.change(inspectorInput, { target: { value: 'not-a-guid' } });
    expect(screen.queryByText('Inspector must be a valid user GUID.')).toBeNull();

    fireEvent.focusOut(inspectorInput);

    expect(await screen.findByText('Inspector must be a valid user GUID.')).toBeTruthy();
    expect(mockUpdateScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('Cancel returns to the values without saving', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Site Inspection' }));
    await screen.findByTestId('inspection-edit-form');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByRole('button', { name: 'Edit Site Inspection' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send / View Report' })).toBeTruthy();
    expect(screen.queryByTestId('inspection-edit-form')).toBeNull();
    expect(mockUpdateScaleSiteInspection).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows an empty-state message when the inspection id route param is invalid', async () => {
    renderPage('/scale-sites/SITE001/inspections/view/abc');

    expect(await screen.findByText('Inspection not available')).toBeTruthy();
    expect(screen.getByText('A valid inspection id was not provided in the route.')).toBeTruthy();
    expect(mockGetScaleSiteInspectionDetail).not.toHaveBeenCalled();
  });

  it('shows an error empty state when the detail request fails', async () => {
    mockGetScaleSiteInspectionDetail.mockRejectedValueOnce(new Error('Backend unavailable'));

    renderPage();

    expect(await screen.findByText('Could not load inspection')).toBeTruthy();
    expect(screen.getByText('Backend unavailable')).toBeTruthy();
  });

  it("leads back through the breadcrumb, with no Back button, and puts a tertiary-danger Delete last", async () => {
    renderPage("/scale-sites/SITE001/inspections/view/12345");

    const deleteButton = (await screen.findByText("Delete")).closest("button") as HTMLButtonElement;
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(screen.getByRole("link", { name: "Scale Site SITE001" }).getAttribute("href")).toBe(
      "/scale-sites/view/SITE001?tab=inspections",
    );
    expect(deleteButton.classList.contains("cds--btn--danger--tertiary")).toBe(true);
    expect(deleteButton.closest(".page-title-actions")?.lastElementChild).toBe(deleteButton);
  });

  it('cancels the delete confirm modal without calling the delete API', async () => {
    renderPage();

    const deleteButton = (await screen.findByText('Delete')).closest('button') as HTMLButtonElement;
    fireEvent.click(deleteButton);

    expect(await screen.findByText('Are you sure you want to delete this record?')).toBeTruthy();

    fireEvent.click((screen.getByText('Cancel').closest('button') as HTMLButtonElement));

    expect(mockDeleteScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('navigates to the scale-site inspections tab after a successful delete', async () => {
    renderPage();

    fireEvent.click(((await screen.findByText('Delete')).closest('button') as HTMLButtonElement));
    fireEvent.click((within(await screen.findByRole('dialog')).getByText('Delete').closest('button') as HTMLButtonElement));

    await waitFor(() => {
      expect(mockDeleteScaleSiteInspection).toHaveBeenCalledWith(12345, 'token');
    });
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/scale-sites/view/SITE001?tab=inspections');
    });
  });

  it('shows an error banner when the delete request fails', async () => {
    mockDeleteScaleSiteInspection.mockRejectedValueOnce({
      response: { data: { message: 'Inspection 12345 cannot be deleted.' } },
    });

    renderPage();

    fireEvent.click(((await screen.findByText('Delete')).closest('button') as HTMLButtonElement));
    fireEvent.click((within(await screen.findByRole('dialog')).getByText('Delete').closest('button') as HTMLButtonElement));

    expect(await screen.findByText('Inspection 12345 cannot be deleted.')).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});


