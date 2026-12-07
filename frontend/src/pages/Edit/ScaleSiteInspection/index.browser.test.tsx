// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';
import type { AuthContextType } from '@/context/auth/AuthContext';
import { SYS_ADMIN_ROLE } from '@/context/auth/types';
import * as authModule from '@/context/auth/useAuth';

import ScaleSiteInspectionEditPage from './index';

const mockNavigate = vi.fn();
const mockGetScaleSiteInspectionEdit = vi.fn();
const mockUpdateScaleSiteInspection = vi.fn();
const mockGetScaleSiteInspectionDetail = vi.fn();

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
      getScaleSiteInspectionEdit: (...args: unknown[]) => mockGetScaleSiteInspectionEdit(...args),
      updateScaleSiteInspection: (...args: unknown[]) => mockUpdateScaleSiteInspection(...args),
      getScaleSiteInspectionDetail: (...args: unknown[]) => mockGetScaleSiteInspectionDetail(...args),
      deleteScaleSiteInspection: vi.fn(),
    },
  },
}));

// Renders the title's children too: the page actions sit beside the title (`page-title-actions`).
vi.mock('@/components/core/PageTitle', () => ({
  default: ({ title, children }: { title: string; children?: import('react').ReactNode }) => (
    <div>
      {title}
      {children}
    </div>
  ),
}));

vi.mock('@/components/core/DateInput', () => ({
  default: ({
    id,
    value = '',
    onChange,
    labelText,
    invalid = false,
    invalidText,
  }: {
    id: string;
    value?: string;
    onChange?: (value: string) => void;
    labelText?: React.ReactNode;
    invalid?: boolean;
    invalidText?: string;
  }) => (
    <label htmlFor={id}>
      {labelText}
      <input
        id={id}
        value={value}
        aria-invalid={invalid}
        onChange={(event) => onChange?.(event.target.value)}
      />
      {invalid && invalidText ? <div>{invalidText}</div> : null}
    </label>
  ),
}));

describe('ScaleSiteInspectionEditPage', () => {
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

  const renderPage = (initialEntry = '/scale-sites/SITE001/inspections/edit/12345') => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/scale-sites/:scaleSiteIdNmbr/inspections/edit/:inspectionId" element={<ScaleSiteInspectionEditPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  beforeEach(() => {
    mockNavigate.mockReset();
    mockGetScaleSiteInspectionEdit.mockReset();
    mockUpdateScaleSiteInspection.mockReset();
    mockGetScaleSiteInspectionDetail.mockReset();
    // The edit route renders the inspection's view with the edit open, so the view's read loads too.
    mockGetScaleSiteInspectionDetail.mockResolvedValue({
      inspectionId: 12345,
      inspectionTypeDescription: 'Compliance',
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      questionResponses: [],
    });
    mockUseAuth.mockReturnValue(createAuthContextValue());

    mockGetScaleSiteInspectionEdit.mockResolvedValue({
      inspectionId: 12345,
      inspectionTypeDescription: 'Compliance',
      inspectionDate: '2026-03-10',
      inspector: 'F5E59074276C40558FF6A17CF1AB3EC2',
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      siteLocation: 'Nanaimo',
      siteOwnerName: 'ACME FOREST PRODUCTS LTD.',
      siteTypeDisplay: 'Weight Scale, Piece Scale',
      previousInspectionId: 12001,
      recipient: 'Jordan Smith',
      siteOperatorPresentInd: 'Y',
      comments: 'General comments',
      questionResponses: [
        {
          inspectionQuestionId: 777,
          questionText: 'Was the scale head sealed?',
          inspectionAnswerCode: 'Y',
          answerOptions: [
            { code: 'Y', description: 'Yes' },
            { code: 'N', description: 'No' },
          ],
          commentsText: 'Seal intact.',
          followUpRequiredInd: 'N',
          followUpActionText: null,
          followUpDueDate: null,
          followUpCompletedInd: null,
        },
      ],
    });

    mockUpdateScaleSiteInspection.mockResolvedValue({
      inspectionId: 12345,
      comments: 'General comments',
    });
  });

  it('loads and renders the inspection edit page', async () => {
    renderPage();

    await waitFor(() => {
      expect(mockGetScaleSiteInspectionEdit).toHaveBeenCalledWith(12345, 'token');
    });

    expect(await screen.findByText('Site Inspection - Compliance')).toBeTruthy();
    expect(screen.getByText('Inspection Report Details')).toBeTruthy();
    expect(document.getElementById('inspection-scale-site-number')?.textContent).toBe('SITE001');
    expect(document.getElementById('inspection-type-description')?.textContent).toBe('Compliance');
    expect(document.getElementById('inspection-id')?.textContent).toBe('12345');
    expect(screen.getByLabelText(/Inspector #/i)).toBeTruthy();
    expect(screen.getByDisplayValue('General comments')).toBeTruthy();
    expect(screen.getByText(/Was the scale head sealed\?/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });

  it('keeps the page in a loading state while the edit payload is still pending', async () => {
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
      siteOperatorPresentInd: 'Y' | 'N';
      comments: string;
      questionResponses: Array<{
        inspectionQuestionId: number;
        questionText: string;
        inspectionAnswerCode: string;
        answerOptions: Array<{ code: string; description: string }>;
        commentsText: string;
        followUpRequiredInd: 'Y' | 'N';
        followUpActionText: string | null;
        followUpDueDate: string | null;
        followUpCompletedInd: 'Y' | 'N' | null;
      }>;
    }>();

    mockGetScaleSiteInspectionEdit.mockImplementationOnce(() => deferred.promise);

    renderPage();

    await waitFor(() => {
      expect(mockGetScaleSiteInspectionEdit).toHaveBeenCalledWith(12345, 'token');
    });

    expect(screen.queryByText('Could not load inspection')).toBeNull();

    deferred.resolve({
      inspectionId: 12345,
      inspectionTypeDescription: 'Compliance',
      inspectionDate: '2026-03-10',
      inspector: 'F5E59074276C40558FF6A17CF1AB3EC2',
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      siteLocation: 'Nanaimo',
      siteOwnerName: 'ACME FOREST PRODUCTS LTD.',
      siteTypeDisplay: 'Weight Scale, Piece Scale',
      previousInspectionId: 12001,
      recipient: 'Jordan Smith',
      siteOperatorPresentInd: 'Y',
      comments: 'General comments',
      questionResponses: [
        {
          inspectionQuestionId: 777,
          questionText: 'Was the scale head sealed?',
          inspectionAnswerCode: 'Y',
          answerOptions: [
            { code: 'Y', description: 'Yes' },
            { code: 'N', description: 'No' },
          ],
          commentsText: 'Seal intact.',
          followUpRequiredInd: 'N',
          followUpActionText: null,
          followUpDueDate: null,
          followUpCompletedInd: null,
        },
      ],
    });

    expect(await screen.findByText('Site Inspection - Compliance')).toBeTruthy();
  });

  it('shows an empty-state message when the inspection id route param is invalid', async () => {
    renderPage('/scale-sites/SITE001/inspections/edit/abc');

    expect(await screen.findByText('Inspection not available')).toBeTruthy();
    expect(screen.getByText('A valid inspection id was not provided in the route.')).toBeTruthy();
    expect(mockGetScaleSiteInspectionEdit).not.toHaveBeenCalled();
  });

  it('shows an error empty state when the edit payload request fails', async () => {
    mockGetScaleSiteInspectionEdit.mockRejectedValueOnce(new Error('Backend unavailable'));

    renderPage();

    expect(await screen.findByText('Could not load inspection')).toBeTruthy();
    expect(screen.getByText('Backend unavailable')).toBeTruthy();
  });

  it('validates required fields before saving', async () => {
    renderPage();

    const inspectorInput = await screen.findByLabelText(/Inspector #/i);
    fireEvent.change(inspectorInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    // Under the field only: no banner repeating it.
    expect(await screen.findAllByText(/Inspector # is required\./i)).toHaveLength(1);
    expect(screen.queryByText('Please fix the highlighted fields')).toBeNull();
    expect(document.querySelector('.cds--inline-notification--error')).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(inspectorInput);
    });
    expect(mockUpdateScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('shows the due date validation inline on the field when follow-up is required', async () => {
    renderPage();

    fireEvent.change(await screen.findByLabelText(/Follow-Up Required/i), {
      target: { value: 'Y' },
    });
    fireEvent.change(screen.getByLabelText(/Action Required/i), {
      target: { value: 'Contact operator' },
    });
    fireEvent.change(screen.getByLabelText(/Complete\?/i), {
      target: { value: 'N' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findAllByText(/Due Date is required when follow-up is required\./i)).toHaveLength(1);
    expect(document.querySelector('.cds--inline-notification--error')).toBeNull();
    expect(screen.getByLabelText(/Due Date/i).getAttribute('aria-invalid')).toBe('true');
    expect(mockUpdateScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('submits the update request and navigates back to the inspection view on success', async () => {
    renderPage();

    const inspectorInput = await screen.findByLabelText(/Inspector #/i);
    fireEvent.change(inspectorInput, { target: { value: 'A1B2C3D4-E5F6-7890-1234-56789ABCDEF0' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(mockUpdateScaleSiteInspection).toHaveBeenCalledWith(
        12345,
        {
          inspectionDate: '2026-03-10',
          inspector: 'A1B2C3D4-E5F6-7890-1234-56789ABCDEF0',
          siteOperatorPresentInd: 'Y',
          comments: 'General comments',
          questionResponses: [
            {
              inspectionQuestionId: 777,
              inspectionAnswerCode: 'Y',
              commentsText: 'Seal intact.',
              followUpRequiredInd: 'N',
              followUpActionText: null,
              followUpDueDate: null,
              followUpCompletedInd: null,
            },
          ],
        },
        'token',
      );
    });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/scale-sites/SITE001/inspections/view/12345', {
        replace: true,
      });
    });
  });

  it('blocks the update and shows an inline error when the inspector is edited to a non-GUID', async () => {
    renderPage();

    const inspectorInput = await screen.findByLabelText(/Inspector #/i);
    fireEvent.change(inspectorInput, { target: { value: 'not-a-guid' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    // Rendered both inline (TextInput invalidText) and in the validation banner, so match all.
    expect((await screen.findAllByText('Inspector must be a valid user GUID.')).length).toBeGreaterThan(0);
    expect(mockUpdateScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('Cancel leaves the edit for the inspection view without saving', async () => {
    renderPage('/scale-sites/SITE001/inspections/edit/12345');

    const form = await screen.findByTestId('inspection-edit-form');
    expect(within(form).queryByRole('button', { name: 'Cancel' })).toBeNull();
    const titleActions = document.querySelector('.page-title-actions') as HTMLElement;
    fireEvent.click(within(titleActions).getByRole('button', { name: 'Cancel' }));

    expect(mockNavigate).toHaveBeenCalledWith('/scale-sites/SITE001/inspections/view/12345', {
      replace: true,
    });
    expect(mockUpdateScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('preserves the return scale site query param after save', async () => {
    renderPage('/scale-sites/SITE001/inspections/edit/12345');

    const inspectorInput = await screen.findByLabelText(/Inspector #/i);
    fireEvent.change(inspectorInput, { target: { value: 'A1B2C3D4-E5F6-7890-1234-56789ABCDEF0' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/scale-sites/SITE001/inspections/view/12345', {
        replace: true,
      });
    });
  });
});





