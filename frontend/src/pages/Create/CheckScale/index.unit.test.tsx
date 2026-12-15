import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';

import CreateCheckScale from './index';

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.lov.getStaticLov.mockResolvedValue([{ code: 'F', description: 'Field' }]);
});

const renderPage = () => renderWithProviders(<CreateCheckScale />);
const next = async () => userEvent.click(screen.getByRole('button', { name: /^Next$/i }));

describe('Create Check Scale — step one', () => {
  it('renders the return type choices', () => {
    const { container } = renderPage();

    expect(controlById(container, 'rt-log')).toBeInTheDocument();
    expect(controlById(container, 'rt-sample')).toBeInTheDocument();
  });

  it('renders the check and original tally fields', () => {
    const { container } = renderPage();

    expect(controlById(container, 'ddn-check')).toBeInTheDocument();
    expect(controlById(container, 'ddv-check')).toBeInTheDocument();
    expect(controlById(container, 'ddn-orig')).toBeInTheDocument();
    expect(controlById(container, 'ddv-orig')).toBeInTheDocument();
  });

  it('offers Cancel and Next, with no Reset', () => {
    renderPage();

    expect(screen.getByRole('button', { name: /^Cancel$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Next$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reset$/i })).not.toBeInTheDocument();
  });

  it('labels each tally field', () => {
    renderPage();

    expect(screen.getByLabelText(/Check Scale DDN/)).toHaveAttribute('id', 'ddn-check');
    expect(screen.getByLabelText(/Check Scale DDV/)).toHaveAttribute('id', 'ddv-check');
    expect(screen.getByLabelText(/Original Scale DDN/)).toHaveAttribute('id', 'ddn-orig');
    expect(screen.getByLabelText(/Original Scale DDV/)).toHaveAttribute('id', 'ddv-orig');
  });

  it('requires a return type before validating', async () => {
    renderPage();

    await next();

    await waitFor(() => {
      expect(apiMock.checkScale.validateCheckScale).not.toHaveBeenCalled();
    });
  });

  it('caps the tally inputs at the legacy lengths (DDN 13, DDV 9)', () => {
    const { container } = renderPage();

    expect(controlById(container, 'ddn-check')).toHaveAttribute('maxlength', '13');
    expect(controlById(container, 'ddn-orig')).toHaveAttribute('maxlength', '13');
    expect(controlById(container, 'ddv-check')).toHaveAttribute('maxlength', '9');
    expect(controlById(container, 'ddv-orig')).toHaveAttribute('maxlength', '9');
  });

  it('keeps typed tally values', () => {
    const { container } = renderPage();

    const ddn = controlById(container, 'ddn-check');
    fireEvent.change(ddn, { target: { value: 'C123' } });

    expect(ddn).toHaveValue('C123');
  });

  it('shows a tally field\'s error once the field is left, before Next', () => {
    const { container } = renderPage();

    // Untouched fields stay quiet.
    expect(screen.queryByText('Required.')).not.toBeInTheDocument();
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: 'abc' } });
    expect(screen.queryByText(/Check Scale DDV must be a number\./i)).not.toBeInTheDocument();

    fireEvent.focusOut(controlById(container, 'ddv-check'));

    expect(screen.getByText(/Check Scale DDV must be a number\./i)).toBeInTheDocument();
    // Only the field left shows its error; the others wait for Next.
    expect(screen.queryByText('Required.')).not.toBeInTheDocument();

    // From then on it follows corrections live.
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: '1' } });
    expect(screen.queryByText(/Check Scale DDV must be a number\./i)).not.toBeInTheDocument();
    expect(apiMock.checkScale.validateCheckScale).not.toHaveBeenCalled();
  });

  it('validates once a return type and tally numbers are supplied', async () => {
    apiMock.checkScale.validateCheckScale.mockResolvedValue({ ok: true, checkScale: {} });
    const { container } = renderPage();

    fireEvent.click(controlById(container, 'rt-log'));
    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: '1' } });
    fireEvent.change(controlById(container, 'ddn-orig'), { target: { value: 'O123' } });
    fireEvent.change(controlById(container, 'ddv-orig'), { target: { value: '2' } });
    await next();

    await waitFor(() => expect(apiMock.checkScale.validateCheckScale).toHaveBeenCalled());
  });

  it('rejects a non-numeric DDV before calling the backend', async () => {
    const { container } = renderPage();

    fireEvent.click(controlById(container, 'rt-log'));
    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: 'abc' } });
    fireEvent.change(controlById(container, 'ddn-orig'), { target: { value: 'O123' } });
    fireEvent.change(controlById(container, 'ddv-orig'), { target: { value: 'x9' } });
    await next();

    expect(await screen.findByText(/Check Scale DDV must be a number\./i)).toBeInTheDocument();
    expect(screen.getByText(/Original Scale DDV must be a number\./i)).toBeInTheDocument();
    expect(apiMock.checkScale.validateCheckScale).not.toHaveBeenCalled();
  });

  it('shows the field errors a failed validation returns', async () => {
    apiMock.checkScale.validateCheckScale.mockResolvedValue({
      ok: false,
      errors: [{ field: 'checkScaleDdn', message: 'Tally not found.' }],
    });
    const { container } = renderPage();

    fireEvent.click(controlById(container, 'rt-log'));
    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: '1' } });
    fireEvent.change(controlById(container, 'ddn-orig'), { target: { value: 'O123' } });
    fireEvent.change(controlById(container, 'ddv-orig'), { target: { value: '2' } });
    await next();

    expect(await screen.findByText(/Tally not found\./i)).toBeInTheDocument();
  });

  it('surfaces a validation request that fails outright', async () => {
    apiMock.checkScale.validateCheckScale.mockRejectedValue(new Error('Validation unavailable.'));
    const { container } = renderPage();

    fireEvent.click(controlById(container, 'rt-log'));
    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: '1' } });
    fireEvent.change(controlById(container, 'ddn-orig'), { target: { value: 'O123' } });
    fireEvent.change(controlById(container, 'ddv-orig'), { target: { value: '2' } });
    await next();

    expect(await screen.findByText(/Validation unavailable\./i)).toBeInTheDocument();
  });

  it('leaves the way the user came on Cancel, validating nothing', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    await userEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(navigate).toHaveBeenCalledWith(-1);
    expect(apiMock.checkScale.validateCheckScale).not.toHaveBeenCalled();
  });

  it('does not create anything before validation succeeds', async () => {
    renderPage();

    await next();

    await waitFor(() => expect(apiMock.checkScale.createCheckScale).not.toHaveBeenCalled());
  });
});

describe('Create Check Scale — step two', () => {
  const toStepTwo = async (container: HTMLElement) => {
    apiMock.checkScale.validateCheckScale.mockResolvedValue({
      ok: true,
      checkScale: {
        checkScaleId: null,
        checkScalerLicenceNo: 'C1234',
        originalScalerLicenceNo: 'O1234',
        timberMark: 'TM1234',
        scaleSiteIdNmbr: 'SS-1',
        originalScaleDate: '2026-01-01',
        chkScaleDate: '2026-01-02',
        speciesSummary: [],
      },
    });
    fireEvent.click(controlById(container, 'rt-log'));
    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: '1' } });
    fireEvent.change(controlById(container, 'ddn-orig'), { target: { value: 'O123' } });
    fireEvent.change(controlById(container, 'ddv-orig'), { target: { value: '2' } });
    await next();
    await waitFor(() => expect(container.querySelector('#check-scale-type')).not.toBeNull());
  };

  const fillStepTwo = async (container: HTMLElement) => {
    await waitFor(() =>
      expect(controlById<HTMLSelectElement>(container, 'check-scale-type').options.length).toBeGreaterThan(1),
    );
    fireEvent.change(controlById(container, 'check-scale-type'), { target: { value: 'F' } });
    fireEvent.change(controlById(container, 'followed-good-practices'), { target: { value: 'Yes' } });
    fireEvent.change(controlById(container, 'original-within-standard'), { target: { value: 'No' } });
    fireEvent.change(controlById(container, 'orig-net'), { target: { value: '1000' } });
    fireEvent.change(controlById(container, 'check-net'), { target: { value: '1010' } });
  };

  it('shows the enriched preview from validation', async () => {
    const { container } = renderPage();

    await toStepTwo(container);
    expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234');
    expect(controlById(container, 'scale-site')).toHaveTextContent('SS-1');
  });

  it('refuses to create while the step two fields are incomplete', async () => {
    const { container } = renderPage();

    await toStepTwo(container);
    await userEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    expect((await screen.findAllByText(/is required/i)).length).toBeGreaterThan(0);
    expect(apiMock.checkScale.createCheckScale).not.toHaveBeenCalled();
  });

  it('shows a step two field\'s error once the field is left, before Save', async () => {
    const { container } = renderPage();

    await toStepTwo(container);
    expect(screen.queryByText(/is required/i)).not.toBeInTheDocument();

    fireEvent.focusOut(controlById(container, 'followed-good-practices'));

    expect(screen.getByText('Followed Good Practices is required.')).toBeInTheDocument();
    expect(screen.queryByText('Original within Standard is required.')).not.toBeInTheDocument();
    expect(apiMock.checkScale.createCheckScale).not.toHaveBeenCalled();
  });

  it('creates the check scale once step two is complete', async () => {
    apiMock.checkScale.createCheckScale.mockResolvedValue({ checkScaleId: 77 });
    const { container } = renderPage();

    await toStepTwo(container);
    await fillStepTwo(container);
    await userEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    await waitFor(() => expect(apiMock.checkScale.createCheckScale).toHaveBeenCalled());
    const [payload] = apiMock.checkScale.createCheckScale.mock.calls[0];
    expect(payload).toMatchObject({
      checkScaleTypeCode: 'F',
      followedGoodPracticeInd: 'Y',
      originalWithinStandardInd: 'N',
      originalScaleNetValue: 1000,
      checkScaleNetValue: 1010,
      chkLogTallyDocNo: 'C123',
      orgLogTallyDocNo: 'O123',
    });
  });

  it('routes a Sample Log Tally to the sample tally fields', async () => {
    apiMock.checkScale.createCheckScale.mockResolvedValue({ checkScaleId: 78 });
    const { container } = renderPage();

    apiMock.checkScale.validateCheckScale.mockResolvedValue({ ok: true, checkScale: { speciesSummary: [] } });
    fireEvent.click(controlById(container, 'rt-sample'));
    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: '1' } });
    fireEvent.change(controlById(container, 'ddn-orig'), { target: { value: 'O123' } });
    fireEvent.change(controlById(container, 'ddv-orig'), { target: { value: '2' } });
    await next();
    await waitFor(() => expect(container.querySelector('#check-scale-type')).not.toBeNull());
    await fillStepTwo(container);
    await userEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    await waitFor(() => expect(apiMock.checkScale.createCheckScale).toHaveBeenCalled());
    const [payload] = apiMock.checkScale.createCheckScale.mock.calls[0];
    expect(payload).toMatchObject({ chkSampleLogTallyDocNo: 'C123', orgSampleLogTallyDocNo: 'O123' });
    expect(payload.chkLogTallyDocNo).toBeUndefined();
  });

  it('reports a failed create and keeps step two on screen', async () => {
    apiMock.checkScale.createCheckScale.mockRejectedValue(new Error('Create refused.'));
    const { container } = renderPage();

    await toStepTwo(container);
    await fillStepTwo(container);
    await userEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    expect((await screen.findAllByText(/Create refused\./i)).length).toBeGreaterThan(0);
    expect(container.querySelector('#check-scale-type')).not.toBeNull();
  });

  it('offers Cancel and Save, with no Back or Reset', async () => {
    const { container } = renderPage();

    await toStepTwo(container);

    expect(screen.getByRole('button', { name: /^Cancel$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Save$/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Back$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reset$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Next$/i })).not.toBeInTheDocument();
  });

  it('lays the original and check scale values out as labelled fields', async () => {
    const { container } = renderPage();

    await toStepTwo(container);

    expect(screen.getByTestId('check-scale-comparison').querySelector('table')).toBeNull();
    // Read-only values (ReadOnlyField), not read-only inputs: only what can change is an input.
    const comparison = screen.getByTestId('check-scale-comparison');
    expect(within(comparison).getByText('Original Date of Scale')).toHaveClass('read-only-field__label');
    expect(controlById(container, 'orig-date')).toHaveTextContent('2026-01-01');
    expect(controlById(container, 'check-date')).toHaveTextContent('2026-01-02');
    expect(controlById(container, 'orig-return').tagName).toBe('SPAN');
    expect(controlById(container, 'check-return').tagName).toBe('SPAN');
    expect(comparison.querySelectorAll('input')).toHaveLength(2);
    expect(controlById(container, 'orig-net').tagName).toBe('INPUT');
    expect(controlById(container, 'check-net').tagName).toBe('INPUT');
  });
});

describe('Create Check Scale — leaving', () => {
  const toStepTwo = async (container: HTMLElement) => {
    apiMock.checkScale.validateCheckScale.mockResolvedValue({ ok: true, checkScale: { timberMark: 'TM1234', speciesSummary: [] } });
    fireEvent.click(controlById(container, 'rt-log'));
    fireEvent.change(controlById(container, 'ddn-check'), { target: { value: 'C123' } });
    fireEvent.change(controlById(container, 'ddv-check'), { target: { value: '1' } });
    fireEvent.change(controlById(container, 'ddn-orig'), { target: { value: 'O123' } });
    fireEvent.change(controlById(container, 'ddv-orig'), { target: { value: '2' } });
    await next();
    await waitFor(() => expect(container.querySelector('#check-scale-type')).not.toBeNull());
  };

  it('leaves from step two on Cancel without creating anything', async () => {
    const { container } = renderPage();

    await toStepTwo(container);
    fireEvent.change(controlById(container, 'check-scaler-comment'), { target: { value: 'Looked fine' } });
    await userEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(navigate).toHaveBeenCalledWith(-1);
    expect(apiMock.checkScale.createCheckScale).not.toHaveBeenCalled();
  });
});
