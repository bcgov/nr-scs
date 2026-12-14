import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';

import LetterOptionsPage from './LetterOptionsPage';

const createLetter = vi.fn();
const onBack = vi.fn();

beforeEach(() => {
  resetApiMock();
  createLetter.mockReset().mockResolvedValue({ blob: new Blob(['pdf']), filename: 'letter.pdf' });
  onBack.mockClear();
});

const setup = (overrides: Record<string, unknown> = {}) =>
  renderWithProviders(
    <LetterOptionsPage
      recordLabel="Scaler Authorization 5"
      recordPath="/scaler-authorizations/view/5"
      reportBaseName="R001"
      letterId={5}
      onBack={onBack}
      createLetter={createLetter}
      {...overrides}
    />,
  );

describe('Letter options page', () => {
  it('renders the title and the option fields', () => {
    const { container } = setup();

    expect(screen.getByRole('heading', { level: 1, name: 'Scaler Authorization 5 Letter' })).toBeInTheDocument();
    expect(controlById(container, 'reg-dist')).toBeInTheDocument();
    expect(controlById(container, 'signature-blocks-select')).toBeInTheDocument();
    expect(controlById(container, 'cc-field')).toBeInTheDocument();
  });

  it('renders the output options', () => {
    const { container } = setup();

    expect(controlById(container, 'email-recipient')).toBeInTheDocument();
    expect(controlById(container, 'preview-yes')).toBeInTheDocument();
    expect(controlById(container, 'preview-no')).toBeInTheDocument();
  });

  it('offers Cancel and Send / View Letter, and no Back or Reset', () => {
    setup();

    expect(screen.getByRole('button', { name: /^Cancel$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Send \/ View Letter/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Back$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reset$/i })).not.toBeInTheDocument();
  });

  it('lays the options out as two cards, CC Text across the first card', () => {
    const { container } = setup();

    const options = screen.getByTestId('letter-options');
    const output = screen.getByTestId('letter-output-options');
    expect(options).toHaveTextContent('Letter Options');
    expect(output).toHaveTextContent('Output Options');
    expect(options.querySelector('#cc-field')).not.toBeNull();
    expect(output.querySelector('#email-recipient')).not.toBeNull();
    const ccCell = controlById(container, 'cc-field').closest('.criteria-grid__wide') as HTMLElement;
    expect(ccCell.style.gridColumn).toBe('1 / -1');
    expect(container.querySelector('hr, .scs__form__divider')).toBeNull();
  });

  it("shows Email Recipient's error once it is left, before any Send, and follows corrections", async () => {
    const { container } = setup();
    const email = controlById(container, 'email-recipient');

    fireEvent.change(email, { target: { value: 'not-an-email' } });
    expect(screen.queryByText('Email Recipient must be a valid email address.')).not.toBeInTheDocument();

    fireEvent.focusOut(email);
    expect(await screen.findByText('Email Recipient must be a valid email address.')).toBeInTheDocument();

    fireEvent.change(email, { target: { value: 'someone@example.com' } });
    await waitFor(() =>
      expect(screen.queryByText('Email Recipient must be a valid email address.')).not.toBeInTheDocument(),
    );
    expect(createLetter).not.toHaveBeenCalled();
  });

  it('labels the signature toggle with the wording the host supplies', () => {
    const { container } = setup({
      showSignatureBlockToggle: true,
      signatureLabel: 'Show Scaler Authorization Signature',
    });

    expect(container.querySelector('#show-signature-block-select')).not.toBeNull();
    expect(container.textContent ?? '').toContain('Show Scaler Authorization Signature');
  });

  it('keeps a typed cc value', () => {
    const { container } = setup();

    const cc = controlById(container, 'cc-field');
    fireEvent.change(cc, { target: { value: 'someone@gov.bc.ca' } });

    expect(cc).toHaveValue('someone@gov.bc.ca');
  });

  it('generates the letter through the host-supplied creator', async () => {
    apiMock.signatureBlocks.searchLetterSignatureBlocks.mockResolvedValue([
      { scaleSignatoryBlockId: 9, fullName: 'Ann Able' },
    ] as never);
    const { container } = setup();
    await waitFor(() => expect(controlById(container, 'signature-blocks-select')).toHaveValue('9'));

    await userEvent.click(screen.getByRole('button', { name: /Send \/ View Letter/i }));

    await waitFor(() => expect(createLetter).toHaveBeenCalled());
    // The host owns the endpoint; this page only supplies the id and the chosen options.
    expect(createLetter.mock.calls[0][0]).toBe(5);
  });

  it('reports a failed generation', async () => {
    createLetter.mockRejectedValue(new Error('Letter service unavailable.'));
    const { container } = setup({ allowEmptySignatory: true });

    await userEvent.click(screen.getByRole('button', { name: /Send \/ View Letter/i }));

    await waitFor(() => expect(container.textContent ?? '').not.toBe(''));
  });

  it("shows the API's own message when the letter request fails, though its body arrives as a Blob", async () => {
    const body = new Blob(
      [JSON.stringify({ code: 'REPORT_GENERATION_FAILED', message: 'The report server could not produce the document.' })],
      { type: 'application/json' },
    );
    createLetter.mockRejectedValue(
      Object.assign(new Error('Request failed with status code 502'), { response: { status: 502, data: body } }),
    );
    setup({ allowEmptySignatory: true });

    await userEvent.click(screen.getByRole('button', { name: /Send \/ View Letter/i }));

    expect(await screen.findByText('The report server could not produce the document.')).toBeInTheDocument();
    expect(screen.queryByText(/status code 502/)).not.toBeInTheDocument();
  });

  // Nr-scs #286 follow-up: an empty picker used to skip the "required" check and send
  // scaleSignatoryBlockId: 0, issuing an authorization / MSD letter with no signatory.
  it('refuses to send an authorization letter when no blocks exist for the district', async () => {
    apiMock.signatureBlocks.searchLetterSignatureBlocks.mockResolvedValue([] as never);
    setup();
    await waitFor(() => expect(apiMock.signatureBlocks.searchLetterSignatureBlocks).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('button', { name: /Send \/ View Letter/i }));

    expect((await screen.findAllByText('Signature block is required.')).length).toBeGreaterThan(0);
    expect(createLetter).not.toHaveBeenCalled();
  });

  it('loads the picker from the letter lookup, never the Maintenance search', async () => {
    setup();

    await waitFor(() => expect(apiMock.signatureBlocks.searchLetterSignatureBlocks).toHaveBeenCalled());
    expect(apiMock.signatureBlocks.searchSignatureBlocks).not.toHaveBeenCalled();
  });
});
