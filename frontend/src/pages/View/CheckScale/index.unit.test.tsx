import { screen, waitFor, within } from '@testing-library/react';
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

import ViewCheckScale from './index';

const checkScale = (overrides: Record<string, unknown> = {}) => ({
  checkScaleId: 5,
  ckscType: 'LTSCS',
  checkScaleTypeCode: 'F',
  checkScalerLicenceNo: 'C1234',
  originalScalerLicenceNo: 'O1234',
  timberMark: 'TM1234',
  scaleSiteIdNmbr: 'SS-1',
  originalScaleDate: '2026-01-01',
  chkScaleDate: '2026-01-02',
  followedGoodPracticeInd: 'Y',
  originalWithinStandardInd: 'N',
  speciesSummary: [],
  ...overrides,
});

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.checkScale.getCheckScale.mockResolvedValue(checkScale());
});

const renderPage = () =>
  renderWithProviders(<ViewCheckScale />, {
    route: '/check-scales/5',
    path: '/check-scales/:checkScaleId',
  });

/** Cell text of a Check Scale Summary row, by its label cell ("Check:", "Variance %:", ...). */
const summaryRow = async (label: string): Promise<string[]> => {
  const labelCell = await screen.findByText(label);
  const cells = Array.from(labelCell.closest('tr')?.querySelectorAll('td') ?? []);
  return cells.slice(1).map((cell) => cell.textContent ?? '');
};

const totals = {
  originalScaleTotalTops: 120,
  originalScaleTotalButts: 90,
  originalScaleTotalLength: 150,
  originalScaleTotalVolume: 75,
  originalScaleTotalPieces: 8,
  originalScaleNetValue: 1200,
  chkScaleTotalTops: 100,
  chkScaleTotalButts: 100,
  chkScaleTotalLength: 200,
  chkScaleTotalVolume: 50,
  chkScaleTotalPieces: 10,
  checkScaleNetValue: 1000,
};

describe('View Check Scale', () => {
  it('loads the check scale named in the route', async () => {
    renderPage();

    await waitFor(() => expect(apiMock.checkScale.getCheckScale).toHaveBeenCalled());
  });

  it('renders the scaler licence fields', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    // Links to the scaler, inside the read-only value.
    const checkLicence = within(controlById(container, 'check-scaler-licence'));
    expect(checkLicence.getByRole('link', { name: 'C1234' })).toHaveAttribute('href', '/scalers/view/C1234');
    const originalLicence = within(controlById(container, 'original-scaler-licence'));
    expect(originalLicence.getByRole('link', { name: 'O1234' })).toBeInTheDocument();
  });

  it('shows every value as a read-only field, not a read-only input, with "—" for an empty one', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    const details = screen.getByTestId('check-scale-details');
    const comparison = screen.getByTestId('check-scale-comparison');
    expect(details.querySelectorAll('input, select, textarea')).toHaveLength(0);
    expect(comparison.querySelectorAll('input, select, textarea')).toHaveLength(0);
    expect(details.querySelector('.record-card__fields')).not.toBeNull();
    expect(comparison.querySelector('.record-card__fields')).not.toBeNull();
    // Decoded and in order, each a ReadOnlyField.
    expect(controlById(container, 'followed-good-practices')).toHaveTextContent('Yes');
    expect(controlById(container, 'original-within-standard')).toHaveTextContent('No');
    expect(controlById(container, 'orig-date')).toHaveTextContent('2026-01-01');
    expect(controlById(container, 'check-date')).toHaveTextContent('2026-01-02');
    // No value: an em dash, as every ReadOnlyField shows one.
    for (const id of ['load-arrival', 'weigh-slip', 'population', 'stratum', 'year', 'second-scaler-licence']) {
      expect(controlById(container, id)).toHaveClass('read-only-field__value');
      expect(controlById(container, id)).toHaveTextContent('—');
    }
    // The comment reads across the card.
    const comment = controlById(container, 'check-scaler-comment');
    expect(comment.closest('.record-card__field--wide')).toHaveClass('record-card__comment');
  });

  it('shows the timber mark and scale site', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    expect(controlById(container, 'scale-site')).toHaveTextContent('SS-1');
  });

  it('renders the summary sections', async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText('Check Scale Summary')).toBeInTheDocument());
    expect(screen.getByText('Species Product Grade Summary')).toBeInTheDocument();
  });

  it('offers the record actions, Edit first in the title bar', async () => {
    renderPage();

    // The edit covers the whole page, so Edit is the title bar's first action, not the details card's.
    const edit = await screen.findByRole('button', { name: 'Edit Check Scale' });
    expect(edit).toHaveClass('cds--btn--tertiary');
    expect(edit.closest('.page-title-actions')?.firstElementChild).toBe(edit);
    expect(
      within(screen.getByTestId('check-scale-details')).queryByRole('button', { name: 'Edit Check Scale' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Record/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Letter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Letter/i })).toHaveClass('cds--btn--tertiary');
    // nr-cbr: no Back button (the breadcrumb leads back), and Delete is tertiary-danger and last.
    expect(screen.queryByRole('button', { name: /^Back$/i })).not.toBeInTheDocument();
    const del = screen.getByRole('button', { name: /Delete$/ });
    expect(del).toHaveClass('cds--btn--danger--tertiary');
    expect(del.closest('.page-title-actions')?.lastElementChild).toBe(del);
    expect(del).toBeEnabled();
    expect(edit).toBeEnabled();
    // Add Check Scale belongs on the scaler's Check Scales tab and the Create menu, not on a check scale.
    expect(screen.queryByRole('button', { name: 'Add Check Scale' })).not.toBeInTheDocument();
    // Not a legacy record: no tag, no notice.
    expect(screen.queryByTestId('check-scale-legacy-tag')).not.toBeInTheDocument();
    expect(screen.queryByTestId('check-scale-legacy-notice')).not.toBeInTheDocument();
  });

  it('says a legacy (LGCS) record is read-only, rather than offering Edit and Delete', async () => {
    apiMock.checkScale.getCheckScale.mockResolvedValue(checkScale({ ckscType: 'LGCS' }));
    renderPage();

    const tag = await screen.findByTestId('check-scale-legacy-tag');
    expect(tag).toHaveTextContent('Legacy record');
    expect(tag).toHaveClass('cds--tag--gray');
    expect(tag.closest('.title-container')).not.toBeNull();
    expect(screen.getByTestId('check-scale-legacy-notice')).toHaveTextContent(
      "This check scale was imported from the previous system and can't be edited or deleted.",
    );
    expect(screen.queryByRole('button', { name: 'Edit Check Scale' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete$/ })).not.toBeInTheDocument();
    // The other record action stays.
    expect(screen.getByRole('button', { name: /Create Letter/i })).toBeInTheDocument();
  });

  it('says so in a sentence when there are no species rows', async () => {
    renderPage();

    const species = await screen.findByTestId('check-scale-species');
    expect(within(species).getByText('This check scale has no species product grade rows.')).toHaveClass(
      'record-card__empty',
    );
    expect(species.querySelector('table')).toBeNull();
  });

  it('edits in place rather than navigating to an edit screen', async () => {
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Check Scale' }));

    expect(screen.getByTestId('check-scale-edit-form')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('asks for confirmation before deleting, and deletes nothing until then', async () => {
    renderPage();

    await screen.findByRole('button', { name: 'Edit Check Scale' });
    // The confirm dialog is mounted only once Delete is pressed.
    expect(screen.queryByText('Are you sure you want to delete this record?')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^danger Delete$/ }));
    expect(screen.getByText('Are you sure you want to delete this record?')).toBeInTheDocument();
    expect(apiMock.checkScale.deleteCheckScale).not.toHaveBeenCalled();
  });

  it('shows the good-practice and standard indicators', async () => {
    const { container } = renderPage();

    await waitFor(() =>
      expect(controlById(container, 'followed-good-practices')).toBeInTheDocument(),
    );
    expect(controlById(container, 'original-within-standard')).toBeInTheDocument();
  });

  it('does not render record values when the load fails', async () => {
    apiMock.checkScale.getCheckScale.mockRejectedValue(new Error('Check scale not available.'));
    const { container } = renderPage();

    await waitFor(() => expect(apiMock.checkScale.getCheckScale).toHaveBeenCalled());
    expect(container.textContent).not.toContain('TM1234');
  });

  it('leaves Net Value unmarked — the read-only view has nothing to require', async () => {
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'timber-mark')).toHaveTextContent('TM1234'));
    // Two matches — the comparison row header and the Check Scale Summary column header.
    const netValueLabels = screen.getAllByText('Net Value');
    expect(netValueLabels.length).toBeGreaterThan(0);
    netValueLabels.forEach((label) => expect(label.querySelector('.scs__required')).toBeNull());
  });

  it('shows net volume at its stored precision, not rounded to one decimal', async () => {
    apiMock.checkScale.getCheckScale.mockResolvedValue(
      checkScale({ originalScaleTotalVolume: 20.845, chkScaleTotalVolume: 20.4 }),
    );
    const { container } = renderPage();

    await waitFor(() => expect(controlById(container, 'orig-net-volume')).toHaveTextContent('20.845'));
    expect(controlById(container, 'check-net-volume')).toHaveTextContent('20.4');
  });

  it('renders the species summary rows it is given', async () => {
    apiMock.checkScale.getCheckScale.mockResolvedValue(
      checkScale({
        speciesSummary: [
          {
            speciesCode: 'FIR',
            speciesGrade: '1',
            productCode: 'XM',
            orgPieces: 10,
            orgNetVolume: 1.5,
            chkPieces: 11,
            chkNetVolume: 1.6,
          },
        ],
      }),
    );
    renderPage();

    expect(await screen.findByText('FIR')).toBeInTheDocument();
  });

  it('divides the difference by the CHECK total for Variance %', async () => {
    // Legacy TallyBo.getVariance(checkScale, difference): difference / check x 100.
    // Dividing by the original instead would give 16.7 / -11.1 / -33.3 / 33.3 / -25.0 / 16.7.
    apiMock.checkScale.getCheckScale.mockResolvedValue(checkScale(totals));
    renderPage();

    expect(await summaryRow('Difference:')).toEqual(['20', '-10', '-50.0', '25.0', '-2', '200']);
    expect(await summaryRow('Variance %:')).toEqual([
      '20.0',
      '-10.0',
      '-25.0',
      '50.0',
      '-20.0',
      '20.0',
    ]);
  });

  it('shows a zero variance where the check total is zero', async () => {
    apiMock.checkScale.getCheckScale.mockResolvedValue(
      checkScale({ ...totals, chkScaleTotalVolume: 0 }),
    );
    renderPage();

    const variance = await summaryRow('Variance %:');
    expect(variance[3]).toBe('0.0');
  });
});
