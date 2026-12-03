import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';
import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';

import AuthorizationConditionsSection from './index';

const condition = (scaleAuthConditionId: number | null, text = `Condition ${scaleAuthConditionId}`) =>
  ({ scaleAuthConditionId, scaleAuthConditionTitle: text, scaleAuthConditionDesc: text, ministryStandardInd: 'N' }) as ScaleAuthCondition;

const searchConditions = vi.fn();
const getTemplateConditions = vi.fn();

const setup = (overrides: Record<string, unknown> = {}) => {
  const setConditions = vi.fn();
  const result = renderWithProviders(
    <AuthorizationConditionsSection
      conditionClassCode="SA"
      templateFilterField="scalerAuthInd"
      conditions={[]}
      setConditions={setConditions}
      searchConditions={searchConditions}
      getTemplateConditions={getTemplateConditions}
      loadDefaults={false}
      {...(overrides as object)}
    />,
  );
  return { ...result, setConditions };
};

beforeEach(() => {
  resetApiMock();
  searchConditions.mockReset().mockResolvedValue([]);
  getTemplateConditions.mockReset().mockResolvedValue([]);
});

describe('AuthorizationConditionsSection — the message of a failed default load', () => {
  it.each([
    ['the backend message', { response: { data: { message: 'Mandatory list unavailable.' } } }, 'Mandatory list unavailable.'],
    ['the backend error field', { response: { data: { error: 'Service error.' } } }, 'Service error.'],
    ['the thrown message', new Error('Network down.'), 'Network down.'],
    ['a fallback', {}, 'Could not load mandatory conditions.'],
  ])('shows %s', async (_label, failure, expected) => {
    apiMock.lov.getTemplates.mockRejectedValue(failure);
    searchConditions.mockRejectedValue(failure);
    setup({ loadDefaults: true });

    expect((await screen.findAllByText(expected)).length).toBeGreaterThan(0);
  });
});

describe('AuthorizationConditionsSection — picking from the condition type-ahead', () => {
  const typeAndPick = async (term: string, label: string) => {
    await userEvent.type(document.getElementById('condition-id') as HTMLInputElement, term);
    await userEvent.click(await screen.findByText(label));
  };

  it('adds the picked condition straight to the list', async () => {
    searchConditions.mockResolvedValue([condition(20, 'Findable'), condition(21, 'Other')]);
    const { setConditions } = setup();

    await typeAndPick('find', '20 · Findable');

    await waitFor(() => expect(setConditions).toHaveBeenCalled());
    const updater = setConditions.mock.calls.at(-1)![0];
    const next = typeof updater === 'function' ? updater([]) : updater;
    expect(next.map((c: ScaleAuthCondition) => c.scaleAuthConditionId)).toEqual([20]);
  });

  it('clears the field after a pick, ready for the next condition', async () => {
    searchConditions.mockResolvedValue([condition(20, 'Findable')]);
    setup();

    await typeAndPick('find', '20 · Findable');

    await waitFor(() => expect(document.getElementById('condition-id')).toHaveValue(''));
    expect(screen.getByRole('button', { name: /^Add$/i })).toBeDisabled();
  });

  it('leaves conditions already in the list out of the suggestions', async () => {
    searchConditions.mockResolvedValue([condition(20, 'Findable one'), condition(21, 'Findable two')]);
    setup({ conditions: [condition(20, 'Findable one')] });

    await userEvent.type(document.getElementById('condition-id') as HTMLInputElement, 'findable');

    expect(await screen.findByText('21 · Findable two')).toBeInTheDocument();
    expect(screen.queryByText('20 · Findable one')).toBeNull();
  });
});
