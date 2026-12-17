import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';
import type { AuthContextType } from '@/context/auth/AuthContext';
import * as authModule from '@/context/auth/useAuth';
import { PageTitleProvider } from '@/context/pageTitle/PageTitleProvider';

import LetterOptionsPage from './LetterOptionsPage';

const mockGetRegionDistrictRollupLov = vi.fn();
const mockSearchSignatureBlocks = vi.fn();

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/services/APIs', () => ({
  default: {
    lov: {
      getRegionDistrictRollupLov: (...args: unknown[]) => mockGetRegionDistrictRollupLov(...args),
    },
    signatureBlocks: {
      searchLetterSignatureBlocks: (...args: unknown[]) => mockSearchSignatureBlocks(...args),
    },
  },
}));

type Overrides = Partial<Parameters<typeof LetterOptionsPage>[0]>;

const LETTER_PATH = '/scaler-authorizations/149316/letter';

/** The record page Cancel returns to: shows where it landed and the trail it was handed. */
const RecordStub = () => {
  const location = useLocation();
  const trail = (location.state as { trail?: Array<{ name: string }> } | null)?.trail ?? [];
  return (
    <div data-testid="record-page">
      {location.pathname}
      {location.search}|{trail.map((crumb) => crumb.name).join(' / ')}
    </div>
  );
};

const renderPage = (overrides: Overrides = {}, state?: unknown) => {
  const createLetter =
    overrides.createLetter ??
    vi
      .fn()
      .mockResolvedValue({ blob: new Blob(['pdf'], { type: 'application/pdf' }), filename: 'letter.pdf' });
  const onBack = overrides.onBack ?? vi.fn();

  render(
    <MemoryRouter initialEntries={[{ pathname: LETTER_PATH, state }]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PageTitleProvider>
          <Routes>
            <Route
              path={LETTER_PATH}
              element={
                <LetterOptionsPage
                  recordLabel="Scaler Authorization 149316"
                  recordPath="/scaler-authorizations/view/149316"
                  reportBaseName="Scaler-Authorization-Letter-149316"
                  letterId={149316}
                  onBack={onBack}
                  createLetter={createLetter}
                  {...overrides}
                />
              }
            />
            <Route path="*" element={<RecordStub />} />
          </Routes>
        </PageTitleProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );

  return { createLetter, onBack };
};

/** The trail the Scaler Authorization record passes on when its Create Letter is clicked. */
const RECORD_TRAIL = [
  { name: 'Queries', path: '/client' },
  { name: 'Scaler Search', path: '/scalers' },
  { name: 'Scaler 0001', path: '/scalers/view/0001?tab=authorizations' },
  { name: 'Scaler Authorization 149316', path: '/scaler-authorizations/view/149316' },
];

describe('LetterOptionsPage', () => {
  const mockUseAuth = vi.mocked(authModule.useAuth);

  const authContext = (): AuthContextType => ({
    user: undefined,
    isLoggedIn: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    userToken: vi.fn().mockResolvedValue('token'),
  });

  beforeEach(() => {
    mockGetRegionDistrictRollupLov.mockReset();
    mockSearchSignatureBlocks.mockReset();
    mockGetRegionDistrictRollupLov.mockResolvedValue([]);
    mockSearchSignatureBlocks.mockResolvedValue([]);
    mockUseAuth.mockReturnValue(authContext());
  });

  // ── The create-page layout: title and breadcrumb, title-bar actions, cards ──

  it('titles the page after the record, its default crumb leading to the record', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Scaler Authorization 149316 Letter' }),
    ).toBeInTheDocument();
    const crumb = screen.getByRole('link', { name: 'Scaler Authorization 149316' });
    expect(crumb).toHaveAttribute('href', '/scaler-authorizations/view/149316');
  });

  it('shows the trail the record page passed on', async () => {
    renderPage({}, { trail: RECORD_TRAIL });

    await screen.findByRole('heading', { level: 1, name: 'Scaler Authorization 149316 Letter' });
    for (const crumb of RECORD_TRAIL) {
      expect(screen.getByRole('link', { name: crumb.name })).toHaveAttribute('href', crumb.path);
    }
  });

  it('names a mark site designation letter after its record', async () => {
    renderPage({
      recordLabel: 'Mark Site Designation 77',
      recordPath: '/mark-site-designations/view?haulingMarkAuthorizationId=77',
      showSignatureBlockToggle: false,
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mark Site Designation 77 Letter' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mark Site Designation 77' })).toHaveAttribute(
      'href',
      '/mark-site-designations/view?haulingMarkAuthorizationId=77',
    );
  });

  it('puts Cancel and Send / View Letter in the title bar, with no Back or Reset', async () => {
    renderPage();

    const heading = await screen.findByRole('heading', { level: 1 });
    const actions = heading.parentElement?.querySelector('.page-title-actions') as HTMLElement;
    expect(actions).not.toBeNull();
    const buttons = within(actions).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Cancel', 'Send / View Letter']);
    expect(buttons[0]).toHaveClass('cds--btn--secondary');
    expect(buttons[1]).toHaveClass('cds--btn--primary');
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();
  });

  it('sends from the title bar and returns to the host page', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 744, fullName: 'Zoe Allard', signatureTitle: 'Checkscaler' },
    ]);
    const { createLetter, onBack } = renderPage();

    const signatorySelect = (await screen.findByLabelText(/^Select Letter Signature/)) as HTMLSelectElement;
    await waitFor(() => expect(signatorySelect.value).toBe('744'));
    const heading = screen.getByRole('heading', { level: 1 });
    const actions = heading.parentElement?.querySelector('.page-title-actions') as HTMLElement;
    fireEvent.click(within(actions).getByRole('button', { name: 'Send / View Letter' }));

    await waitFor(() => expect(createLetter).toHaveBeenCalledWith(149316, expect.any(Object), 'token'));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
  });

  it('tells the host the letter was created before going back, so its lists show "View Letter"', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 744, fullName: 'Zoe Allard', signatureTitle: 'Checkscaler' },
    ]);
    const order: string[] = [];
    const onCreated = vi.fn(() => order.push('created'));
    renderPage({ onCreated, onBack: vi.fn(() => order.push('back')) });

    const signatorySelect = (await screen.findByLabelText(/^Select Letter Signature/)) as HTMLSelectElement;
    await waitFor(() => expect(signatorySelect.value).toBe('744'));
    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    await waitFor(() => expect(order).toEqual(['created', 'back']));
  });

  it('does not report a letter as created when the send fails', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 744, fullName: 'Zoe Allard', signatureTitle: 'Checkscaler' },
    ]);
    const onCreated = vi.fn();
    renderPage({ onCreated, createLetter: vi.fn().mockRejectedValue(new Error('Letter service unavailable.')) });

    const signatorySelect = (await screen.findByLabelText(/^Select Letter Signature/)) as HTMLSelectElement;
    await waitFor(() => expect(signatorySelect.value).toBe('744'));
    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    expect(await screen.findByText('Letter service unavailable.')).toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('Cancel returns to the record the trail came from, with the trail as it stood there', async () => {
    const { onBack } = renderPage({}, { trail: RECORD_TRAIL });

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(await screen.findByTestId('record-page')).toHaveTextContent(
      '/scaler-authorizations/view/149316|Queries / Scaler Search / Scaler 0001',
    );
    expect(onBack).not.toHaveBeenCalled();
  });

  it("Cancel goes to the caller's backTo when one is given", async () => {
    renderPage({}, { backTo: '/scalers/view/0001?tab=authorizations' });

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(await screen.findByTestId('record-page')).toHaveTextContent(
      '/scalers/view/0001?tab=authorizations',
    );
  });

  it('shows the options as cards on the grey pane, with no dividers', async () => {
    renderPage({ signatureLabel: 'Show Scaler Authorization Signature' });

    const options = await screen.findByTestId('letter-options');
    const output = screen.getByTestId('letter-output-options');
    expect(options).toHaveClass('record-card');
    expect(output).toHaveClass('record-card');
    expect(options.closest('.record-page__pane')).not.toBeNull();
    expect(within(options).getByRole('heading', { name: 'Letter Options' })).toBeInTheDocument();
    expect(within(output).getByRole('heading', { name: 'Output Options' })).toBeInTheDocument();
    expect(within(options).getByLabelText('Org. Unit Signature Block')).toBeInTheDocument();
    expect(within(options).getByLabelText(/^Select Letter Signature/)).toBeInTheDocument();
    expect(within(options).getByLabelText('Show Scaler Authorization Signature')).toBeInTheDocument();
    expect(within(options).getByLabelText('CC Text').closest('.criteria-grid__wide')).not.toBeNull();
    expect(within(output).getByLabelText('Email Recipient')).toBeInTheDocument();
    expect(within(output).getByRole('group', { name: 'Preview Report' })).toBeInTheDocument();
    expect(document.querySelector('hr, .scs__form__divider')).toBeNull();
  });

  it('hides the show-signature toggle when showSignatureBlockToggle is false (R004 / MSD)', async () => {
    renderPage({ showSignatureBlockToggle: false });

    // The always-present CC Text field confirms the form rendered.
    expect(await screen.findByLabelText('CC Text')).toBeInTheDocument();
    // The show-signature Select (default label) must not be present.
    expect(screen.queryByLabelText('Show Signature')).not.toBeInTheDocument();
  });

  it('renders the show-signature toggle with the provided label when shown', async () => {
    renderPage({ signatureLabel: 'Show Scaler Authorization Signature' });

    expect(await screen.findByLabelText('Show Scaler Authorization Signature')).toBeInTheDocument();
  });

  it('allows an empty signatory and delegates to createLetter (UC-RPT-002-S05)', async () => {
    const createLetter = vi
      .fn()
      .mockResolvedValue({ blob: new Blob(['pdf'], { type: 'application/pdf' }), filename: 'letter.pdf' });

    renderPage({ showSignatureBlockToggle: false, allowEmptySignatory: true, createLetter });

    fireEvent.click(await screen.findByRole('button', { name: 'Send / View Letter' }));

    await waitFor(() => expect(createLetter).toHaveBeenCalled());
    const payload = createLetter.mock.calls[0][1];
    expect(payload.scaleSignatoryBlockId).toBeUndefined();
    expect(payload.showSignatureBlockInd).toBeUndefined();
  });

  it('requires an email when preview is No (AC-5)', async () => {
    const createLetter = vi.fn();
    renderPage({ showSignatureBlockToggle: false, allowEmptySignatory: true, createLetter });

    fireEvent.click(await screen.findByLabelText('No'));
    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    expect(
      await screen.findByText('If Preview Report has been set to No then the Email Recipient is required.'),
    ).toBeInTheDocument();
    expect(createLetter).not.toHaveBeenCalled();
  });

  it('lets the user clear a signatory and still submit when allowEmptySignatory (AC-11)', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 88, fullName: 'Jane Doe', signatureTitle: 'Manager' },
    ]);
    const createLetter = vi
      .fn()
      .mockResolvedValue({ blob: new Blob(['pdf'], { type: 'application/pdf' }), filename: 'letter.pdf' });

    renderPage({ showSignatureBlockToggle: false, allowEmptySignatory: true, createLetter });

    // The first block auto-selects once the list loads; then the user clears it.
    const signatorySelect = (await screen.findByLabelText(/^Select Letter Signature/)) as HTMLSelectElement;
    await waitFor(() => expect(signatorySelect.value).toBe('88'));
    fireEvent.change(signatorySelect, { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    await waitFor(() => expect(createLetter).toHaveBeenCalled());
    expect(screen.queryByText('Signature block is required.')).not.toBeInTheDocument();
    expect(createLetter.mock.calls[0][1].scaleSignatoryBlockId).toBeUndefined();
  });

  // ── Scaler-authorization letter config: toggle shown, allowEmptySignatory FALSE (the default) ──

  it('requires a signature block when blocks exist and the selection is cleared', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 744, fullName: 'Zoe Allard', signatureTitle: 'Checkscaler' },
    ]);
    const createLetter = vi.fn();

    renderPage({ signatureLabel: 'Show Scaler Authorization Signature', createLetter });

    const signatorySelect = (await screen.findByLabelText(/^Select Letter Signature/)) as HTMLSelectElement;
    await waitFor(() => expect(signatorySelect.value).toBe('744'));
    fireEvent.change(signatorySelect, { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    // Under the select, which is marked invalid; a client-side validation failure raises no banner.
    expect(await screen.findByText('Signature block is required.')).toBeInTheDocument();
    expect(signatorySelect).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('Unable to submit report')).not.toBeInTheDocument();
    expect(createLetter).not.toHaveBeenCalled();
  });

  it('shows a failed send from the API in the banner', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 744, fullName: 'Zoe Allard', signatureTitle: 'Checkscaler' },
    ]);
    const createLetter = vi.fn().mockRejectedValue(new Error('Letter service unavailable.'));

    renderPage({ signatureLabel: 'Show Scaler Authorization Signature', createLetter });

    const signatorySelect = (await screen.findByLabelText(/^Select Letter Signature/)) as HTMLSelectElement;
    await waitFor(() => expect(signatorySelect.value).toBe('744'));
    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    expect(await screen.findByText('Unable to submit report')).toBeInTheDocument();
    expect(screen.getByText('Letter service unavailable.')).toBeInTheDocument();
  });

  it('includes showSignatureBlockInd=Y and the selected block in the payload', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 744, fullName: 'Zoe Allard', signatureTitle: 'Checkscaler' },
    ]);
    const createLetter = vi
      .fn()
      .mockResolvedValue({ blob: new Blob(['pdf'], { type: 'application/pdf' }), filename: 'letter.pdf' });

    renderPage({ signatureLabel: 'Show Scaler Authorization Signature', createLetter });

    const signatorySelect = (await screen.findByLabelText(/^Select Letter Signature/)) as HTMLSelectElement;
    await waitFor(() => expect(signatorySelect.value).toBe('744'));

    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    await waitFor(() => expect(createLetter).toHaveBeenCalled());
    const payload = createLetter.mock.calls[0][1];
    expect(payload.showSignatureBlockInd).toBe('Y');
    expect(payload.scaleSignatoryBlockId).toBe(744);
  });

  // ── Nr-scs #286 follow-up: the lookup failing, or finding nothing, must never yield an unsigned letter ──

  it('shows a lookup failure and disables Send', async () => {
    mockSearchSignatureBlocks.mockRejectedValue(new Error('Request failed with status code 403'));
    const createLetter = vi.fn();

    renderPage({ signatureLabel: 'Show Scaler Authorization Signature', createLetter });

    expect(await screen.findByText('Unable to load signature blocks')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send / View Letter' })).toBeDisabled();
    expect(createLetter).not.toHaveBeenCalled();
  });

  it('requires a signature block on an authorization letter when none exist', async () => {
    mockSearchSignatureBlocks.mockResolvedValue([]);
    const createLetter = vi.fn();

    renderPage({ signatureLabel: 'Show Scaler Authorization Signature', createLetter });

    await waitFor(() => expect(mockSearchSignatureBlocks).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Send / View Letter' }));

    // The picker is disabled (nothing to pick), so the rule shows beside it rather than as a banner.
    expect(await screen.findByTestId('letter-signature-error')).toHaveTextContent(
      'Signature block is required.',
    );
    expect(screen.queryByText('Unable to submit report')).not.toBeInTheDocument();
    expect(createLetter).not.toHaveBeenCalled();
  });
});
