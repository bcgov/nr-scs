import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';
import type { AuthContextType } from '@/context/auth/AuthContext';
import { SYS_ADMIN_ROLE } from '@/context/auth/types';
import * as authModule from '@/context/auth/useAuth';

import SummaryCheckScaleUpdatePage from './index';

const mockNavigate = vi.fn();
const mockGetStaticLov = vi.fn();
const mockGetXref = vi.fn();
const mockGet = vi.fn();
const mockUpdate = vi.fn();
const mockAddSpgRow = vi.fn();
const mockDeleteSpgRow = vi.fn();
const mockDeleteRecord = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return Object.assign({}, actual, { useNavigate: () => mockNavigate });
});

vi.mock('@/context/auth/useAuth', () => ({ useAuth: vi.fn() }));

vi.mock('@/services/APIs', () => ({
  default: {
    lov: {
      getStaticLov: (...args: unknown[]) => mockGetStaticLov(...args),
      getSpeciesProductGradeXref: (...args: unknown[]) => mockGetXref(...args),
    },
    summaryCheckScale: {
      getSummaryCheckScale: (...args: unknown[]) => mockGet(...args),
      updateSummaryCheckScale: (...args: unknown[]) => mockUpdate(...args),
      addSpgRow: (...args: unknown[]) => mockAddSpgRow(...args),
      deleteSpgRow: (...args: unknown[]) => mockDeleteSpgRow(...args),
      deleteSummaryCheckScale: (...args: unknown[]) => mockDeleteRecord(...args),
    },
  },
}));

vi.mock('@/components/core/PageTitle', () => ({
  default: ({ title, children }: { title: string; children?: ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

const lovFor = (tableKey: string) => {
  switch (tableKey) {
    case 'CHECK_SCALE_TYPE_CODE':
      return [{ tableKey, code: 'FCS', description: 'First Check Scale' }];
    case 'SCALE_SPECIES_CODE':
      return [
        { tableKey, code: 'FIR', description: 'Fir' },
        { tableKey, code: 'PINE', description: 'Pine' },
      ];
    case 'SCALE_PRODUCT_CODE':
      return [
        { tableKey, code: 'XM', description: 'Christmas Trees' },
        { tableKey, code: 'BG', description: 'Boughs' },
        { tableKey, code: 'ZZ', description: 'Other' },
      ];
    case 'SCALE_GRADE_CODE':
      return [
        { tableKey, code: '1', description: 'Grade 1' },
        { tableKey, code: '2', description: 'Grade 2' },
        { tableKey, code: '9', description: 'Grade 9' },
      ];
    default:
      return [];
  }
};

const XREF = [
  { scaleSpeciesCode: 'FIR', scaleProductCode: 'XM', scaleGradeCode: '1' },
  { scaleSpeciesCode: 'FIR', scaleProductCode: 'XM', scaleGradeCode: '2' },
  { scaleSpeciesCode: 'FIR', scaleProductCode: 'BG', scaleGradeCode: ' ' },
];

const loadedRecord = {
  checkScaleId: 7,
  ckscType: 'SFPSCS',
  checkScaleTypeCode: 'FCS',
  checkScalerLicenceNo: 'L200',
  originalScalerLicenceNo: 'L100',
  loadArrivalNumber: 'LA1',
  weighSlipNumber: null,
  timberMark: 'TM1',
  scaleSiteIdNmbr: 'SITE1',
  followedGoodPracticeInd: 'Y',
  originalWithinStandardInd: 'N',
  checkReplacesOriginalInd: 'N',
  partialInd: 'Y',
  originalScaleDate: '2024-01-01',
  chkScaleDate: '2024-01-02',
  originalScaleReturnNo: 10,
  chkScaleReturnNo: 11,
  chkScalerCommentTxt: 'persisted comment',
  speciesSummary: [
    { speciesCode: 'FIR', productCode: 'XM', speciesGrade: '1', orgPieces: 1, orgNetVolume: 2, orgNetValue: 10, chkPieces: 1, chkNetVolume: 2, chkNetValue: 9 },
    { speciesCode: 'PINE', productCode: 'XM', speciesGrade: '3', orgPieces: 1, orgNetVolume: 2, orgNetValue: 20, chkPieces: 1, chkNetVolume: 2, chkNetValue: 19 },
  ],
};

// A legacy partial-save artifact: header persisted (ckscType set) but no SPG rows.
const zeroRowRecord = { ...loadedRecord, ckscType: 'LTSCS', speciesSummary: [] };

describe('SummaryCheckScaleUpdatePage', () => {
  const mockUseAuth = vi.mocked(authModule.useAuth);

  /**
   * An administrator, so the permission-gated Create Letter renders: these tests are
   * about the page's behaviour, not authorization. It was `user: undefined` — no permissions at all —
   * which was harmless while those controls were ungated and would silently hide them once they were.
   */
  const authContextValue = (roles: string[] = [SYS_ADMIN_ROLE]): AuthContextType => ({
    user: { roles, privileges: Object.fromEntries(roles.map((role) => [role, null])) },
    isLoggedIn: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    userToken: vi.fn().mockResolvedValue('token'),
  });

  /**
   * Opens the page as the Scaler tab's row Edit does (`editing: true`), unless a test passes its own
   * state: the Check Scale # link carries none and opens the record to read.
   */
  const renderPage = (state: { backTo?: string; scalerName?: string; editing?: boolean } = { editing: true }) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[{ pathname: '/summary-check-scales/7/edit', state }]}>
          <Routes>
            <Route path="/summary-check-scales/:checkScaleId/edit" element={<SummaryCheckScaleUpdatePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  beforeEach(() => {
    [mockNavigate, mockGetStaticLov, mockGetXref, mockGet, mockUpdate, mockAddSpgRow, mockDeleteSpgRow, mockDeleteRecord].forEach(
      (m) => m.mockReset(),
    );
    mockGetStaticLov.mockImplementation((params: { tableKey: string }) => Promise.resolve(lovFor(params.tableKey)));
    mockGetXref.mockResolvedValue(XREF);
    mockGet.mockResolvedValue(loadedRecord);
    mockUpdate.mockResolvedValue(loadedRecord);
    mockAddSpgRow.mockResolvedValue(loadedRecord);
    mockUseAuth.mockReturnValue(authContextValue());
  });

  it('loads and hydrates the record', async () => {
    renderPage();
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('7', 'token'));
    expect(await screen.findByDisplayValue('persisted comment')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Summary Check Scale 7' })).toBeInTheDocument();
  });

  it('opens read-only without the editing state (the Check Scale # link)', async () => {
    renderPage({ backTo: '/scalers/123', scalerName: 'JANE DOE' });
    expect(await screen.findByText('persisted comment')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('persisted comment')).not.toBeInTheDocument();
    // Title-bar order: Edit, then Create Letter.
    const edit = screen.getByRole('button', { name: 'Edit Summary Check Scale' });
    const letter = screen.getByRole('button', { name: 'Create Letter' });
    expect(edit.compareDocumentPosition(letter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    // The species table has no add row and no delete actions.
    expect(screen.queryByRole('button', { name: /^Add$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete row/ })).not.toBeInTheDocument();
    expect(screen.getByText('Totals:')).toBeInTheDocument();
  });

  it('Edit turns the page into the form, with only Cancel and Save changes in the title bar', async () => {
    renderPage({});
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Summary Check Scale' }));

    expect(await screen.findByDisplayValue('persisted comment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('cds--btn--secondary');
    expect(screen.getByRole('button', { name: 'Save changes' })).toHaveClass('cds--btn--primary');
    expect(screen.queryByRole('button', { name: 'Create Letter' })).not.toBeInTheDocument();
  });

  it('Save changes saves and returns to the record with the saved values', async () => {
    mockUpdate.mockResolvedValue({ ...loadedRecord, chkScalerCommentTxt: 'saved comment' });
    renderPage();
    await screen.findByDisplayValue('persisted comment');

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(await screen.findByText('saved comment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Summary Check Scale' })).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("offers nr-cbr's Cancel and Save changes in place of Back, Reset and Save Record", async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    for (const gone of [/Back/, /^Reset$/, /Save Record/]) {
      expect(screen.queryByRole('button', { name: gone })).not.toBeInTheDocument();
    }
  });

  it('Cancel returns to the record without saving or leaving the page', async () => {
    renderPage({ backTo: '/scalers/123/check-scales', scalerName: 'JANE DOE', editing: true });
    await screen.findByDisplayValue('persisted comment');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('button', { name: 'Edit Summary Check Scale' })).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('navigates to the advisory-letter flow when Create Letter is clicked (UC-RPT-002)', async () => {
    renderPage({});
    await screen.findByText('persisted comment');

    fireEvent.click(screen.getByRole('button', { name: /Create Letter/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/check-scales/7/advisory-letter');
  });

  it('locks the Return Type when the record has SPG rows', async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');
    // A value that can't change reads as a ReadOnlyField, not as disabled radios.
    expect(screen.queryByLabelText('Special Forest Product')).toBeNull();
    expect(screen.queryByLabelText('Log Tally')).toBeNull();
    expect(document.getElementById('return-type')).toHaveTextContent('Special Forest Product');
  });

  it('leaves the Return Type editable on a zero-row record (legacy parity)', async () => {
    mockGet.mockResolvedValue(zeroRowRecord);
    renderPage();
    await screen.findByDisplayValue('persisted comment');
    expect(screen.getByLabelText('Log Tally')).toBeEnabled();
    expect(screen.getByLabelText('Special Forest Product')).toBeEnabled();
  });

  it('blocks Add until a changed Return Type is saved (zero-row record)', async () => {
    mockGet.mockResolvedValue(zeroRowRecord);
    renderPage();
    await screen.findByDisplayValue('persisted comment');

    // Loaded as LT (non-SFP); crossing to SFP changes the SPG gating -> Add disabled + hint shown.
    fireEvent.click(screen.getByLabelText('Special Forest Product'));

    await waitFor(() =>
      expect(
        screen.getByText('You must save the changed return type before you will be able to add species product grade.'),
      ).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /^Add$/ })).toBeDisabled();
  });

  it('keeps Add enabled when switching between LT and SLT (gating unchanged)', async () => {
    mockGet.mockResolvedValue(zeroRowRecord);
    renderPage();
    await screen.findByDisplayValue('persisted comment');

    fireEvent.click(screen.getByLabelText('Sample Log Tally'));

    // LT -> SLT does not cross the SFP boundary, so Add stays enabled.
    expect(screen.getByRole('button', { name: /^Add$/ })).toBeEnabled();
  });

  it('narrows the add-row Product options once a species is selected', async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');

    const species = screen.getByRole('combobox', { name: /Species/ });
    fireEvent.change(species, { target: { value: 'FIR' } });

    const product = screen.getByRole('combobox', { name: /Product/ });
    await waitFor(() =>
      expect(within(product).getAllByRole('option').map((o) => o.getAttribute('value'))).toEqual(['', 'XM', 'BG']),
    );
  });

  it('shows a totals row summing the SPG rows', async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');
    expect(screen.getByText('Totals:')).toBeInTheDocument();
    // Two rows: pieces 1+1=2, volume 2+2=4.0, original value 10+20=30.00, check value 9+19=28.00.
    expect(screen.getByText('30.00')).toBeInTheDocument();
    expect(screen.getByText('28.00')).toBeInTheDocument();
  });

  it('shows per-row delete actions when more than one SPG row exists', async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');
    const deleteButtons = await screen.findAllByRole('button', { name: /Delete row/ });
    expect(deleteButtons.length).toBe(2);
    deleteButtons.forEach((btn) => expect(btn).toBeEnabled());
  });

  it('blocks Add when the SPG row is empty (validates before calling the API)', async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');

    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));

    await waitFor(() => expect(screen.getByText('Species is required.')).toBeInTheDocument());
    expect(mockAddSpgRow).not.toHaveBeenCalled();
  });

  it('shows a header field\'s error once the field is left, before Save changes', async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');

    fireEvent.change(document.getElementById('timber-mark') as HTMLInputElement, { target: { value: '' } });
    expect(screen.queryByText('Timber Mark is required.')).not.toBeInTheDocument();

    fireEvent.focusOut(document.getElementById('timber-mark') as HTMLElement);

    expect(await screen.findByText('Timber Mark is required.')).toBeInTheDocument();
    // The Add form is its own: its empty row stays quiet.
    expect(screen.queryByText('Species is required.')).not.toBeInTheDocument();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('shows an Add row field\'s error once the field is left, before Add', async () => {
    renderPage();
    await screen.findByDisplayValue('persisted comment');

    fireEvent.focusOut(document.getElementById('original-pieces') as HTMLElement);

    expect(await screen.findByText('Original Pieces is required.')).toBeInTheDocument();
    expect(screen.queryByText('Species is required.')).not.toBeInTheDocument();
    expect(mockAddSpgRow).not.toHaveBeenCalled();
  });

  /**
   * The route requires SUMMARY_CHECK_SCALE_UPDATE, so Cancel / Save changes need no second gate, and
   * the letter is its own capability. Deleting the record is not part of this edit for anyone: it is
   * the row action on the Scaler record's Summary Check Scales tab.
   */
  describe('Delete Record has left the update page', () => {
    it('keeps Edit and Create Letter for a Check Scaler', async () => {
      mockUseAuth.mockReturnValue(authContextValue(['SCS_CHECK_SCALER']));

      renderPage({});
      await screen.findByText('persisted comment');

      expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit Summary Check Scale' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Create Letter/ })).toBeInTheDocument();
    });

    it('shows no Delete Record even to an administrator', async () => {
      renderPage({});
      await screen.findByText('persisted comment');

      expect(screen.queryByRole('button', { name: /Delete Record/ })).not.toBeInTheDocument();
    });
  });
});
