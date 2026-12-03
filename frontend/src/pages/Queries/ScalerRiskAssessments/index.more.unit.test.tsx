import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearAllPersistentState } from '@/hooks/usePersistentState';

import QueriesScalerRiskAssessments from './index';

const search = () => apiMock.scalerRiskAssessments.searchScalerRiskAssessmentsPage;
const pageOf = (content: unknown[]) =>
  ({ content, totalElements: content.length, totalPages: 1, pageNumber: 0, pageSize: 20 }) as never;

beforeEach(() => {
  resetApiMock();
  clearAllPersistentState();
  apiMock.lov.getStaticLov.mockImplementation(async ({ tableKey }: { tableKey: string }) =>
    tableKey === 'SCALER_LICENCE_TYPE_CODE'
      ? [{ code: 'SCS', description: 'Scaling' }, { code: '', description: 'Blank' }, { code: 'WA' }]
      : [{ code: 'H', description: 'High' }],
  );
});

const renderPage = () => renderWithProviders(<QueriesScalerRiskAssessments />);
const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);
const searchFor = (container: HTMLElement, licence: string) => {
  fireEvent.change(controlById(container, 'scalerLicenceNo'), { target: { value: licence } });
  submit(container);
};

describe('Queries — Scaler Risk Assessments — more', () => {
  // useLovOptions caches a LOV module-wide after its first success, so the option check runs first.
  it('offers only the licence types that have a code', async () => {
    const { container } = renderPage();
    const select = controlById<HTMLSelectElement>(container, 'scalerLicenceTypeCode');

    await waitFor(() => expect(select.options.length).toBeGreaterThan(1));
    const texts = Array.from(select.options).map((o) => o.textContent);
    expect(texts).toContain('Scaling');
    expect(texts).not.toContain('Blank');
  });

  it('treats a reply without rows as no rows', async () => {
    search().mockResolvedValue({ unexpected: true } as never);
    const { container } = renderPage();

    searchFor(container, 'S1');

    await waitFor(() => expect(search()).toHaveBeenCalled());
    expect(await screen.findByText('No scaler risk assessments found.')).toBeInTheDocument();
  });

  it('lets a failed search be dismissed', async () => {
    search().mockRejectedValue(new Error('Search exploded.'));
    const { container } = renderPage();

    searchFor(container, 'S1');
    await screen.findAllByText(/Search failed|Search exploded/);

    fireEvent.click(screen.getAllByRole('button', { name: /close notification/i })[0]);

    await waitFor(() => expect(screen.queryByText(/Search exploded/)).not.toBeInTheDocument());
  });

  it('sends the licence type and the licence number together', async () => {
    search().mockResolvedValue(pageOf([]));
    const { container } = renderPage();
    const select = controlById<HTMLSelectElement>(container, 'scalerLicenceTypeCode');
    await waitFor(() => expect(select.options.length).toBeGreaterThan(1));

    fireEvent.change(select, { target: { value: 'SCS' } });
    searchFor(container, 'S1');

    await waitFor(() => expect(search()).toHaveBeenCalled());
    expect(search().mock.calls[0][0]).toMatchObject({ scalerLicenceNo: 'S1', scalerLicenceTypeCode: 'SCS' });
  });

  it('shows the level as its description, the ratios and the range', async () => {
    search().mockResolvedValue(
      pageOf([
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
          scalerClientLoc: '00047212 / 00',
          orgUnitName: 'Prince George Natural Resource District',
        },
      ]),
    );
    const { container } = renderPage();

    searchFor(container, '9710');

    expect(await screen.findByText('Low')).toBeInTheDocument();
    expect(screen.getByText('0-11')).toBeInTheDocument();
    expect(screen.getByText('00047212 / 00')).toBeInTheDocument();
    expect(screen.getByText('Prince George Natural Resource District')).toBeInTheDocument();
  });

  it('starts again at the first page when the sort changes', async () => {
    search().mockResolvedValue({
      content: [{ riskQuestionnaireId: 1 }],
      totalElements: 60,
      totalPages: 3,
      pageNumber: 0,
      pageSize: 20,
    } as never);
    const { container } = renderPage();
    submit(container);

    fireEvent.click(await screen.findByRole('button', { name: /next page/i }));
    await waitFor(() => expect(search().mock.lastCall?.[1]).toMatchObject({ pageNumber: 1 }));

    fireEvent.click(await screen.findByTestId('scaler-risk-assessment-search-sort-REG_DIST'));
    await waitFor(() =>
      expect(search().mock.lastCall?.[1]).toEqual({
        pageNumber: 0,
        pageSize: 20,
        sortBy: ['REG_DIST'],
        sortDirection: ['ASC'],
      }),
    );
  });
});
