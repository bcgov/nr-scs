import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';

import { conditionLabel, filterConditionSuggestions } from './conditionSuggestions';
import ConditionCombo from './index';

const condition = (scaleAuthConditionId: number, scaleAuthConditionTitle: string): ScaleAuthCondition =>
  ({ scaleAuthConditionId, scaleAuthConditionTitle, ministryStandardInd: 'N' }) as ScaleAuthCondition;

const OPTIONS = [
  condition(1194, 'ROAD USE'),
  condition(190, 'TRANSPORTATION CUT-OFF'),
  condition(194, 'ADDITIONAL CONDITIONS'),
  condition(19, 'NIGHT HAULING'),
];

describe('filterConditionSuggestions', () => {
  it('suggests nothing for an empty term or before the list is loaded', () => {
    expect(filterConditionSuggestions(OPTIONS, '  ')).toEqual([]);
    expect(filterConditionSuggestions(null, '19')).toEqual([]);
  });

  it('matches the number or the title, in any case', () => {
    expect(filterConditionSuggestions(OPTIONS, 'cut-off').map((c) => c.scaleAuthConditionId)).toEqual([190]);
    expect(filterConditionSuggestions(OPTIONS, 'Hauling').map((c) => c.scaleAuthConditionId)).toEqual([19]);
  });

  it('puts an exact number first, then numbers starting with the term', () => {
    expect(filterConditionSuggestions(OPTIONS, '194').map((c) => c.scaleAuthConditionId)).toEqual([
      194, 1194,
    ]);
    expect(filterConditionSuggestions(OPTIONS, '19').map((c) => c.scaleAuthConditionId)).toEqual([
      19, 190, 194, 1194,
    ]);
  });

  it('leaves out the conditions already added', () => {
    expect(filterConditionSuggestions(OPTIONS, '19', [19, 190]).map((c) => c.scaleAuthConditionId)).toEqual([
      194, 1194,
    ]);
  });

  it('labels a condition by number and title', () => {
    expect(conditionLabel(condition(194, 'ADDITIONAL CONDITIONS'))).toBe('194 · ADDITIONAL CONDITIONS');
  });
});

describe('ConditionCombo', () => {
  const renderCombo = () => {
    const onPick = vi.fn();
    const onTermChange = vi.fn();
    render(
      <ConditionCombo
        id="condition-id"
        titleText="Condition #"
        options={OPTIONS}
        excludeIds={[190]}
        onPick={onPick}
        onTermChange={onTermChange}
      />,
    );
    return { onPick, onTermChange, input: screen.getByRole('combobox') };
  };

  it('reports what is typed and hands back the picked condition', async () => {
    const { input, onPick, onTermChange } = renderCombo();

    fireEvent.change(input, { target: { value: 'additional' } });
    expect(onTermChange).toHaveBeenLastCalledWith('additional');

    fireEvent.click(await screen.findByText('194 · ADDITIONAL CONDITIONS'));
    await waitFor(() =>
      expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ scaleAuthConditionId: 194 })),
    );
  });

  it('does not offer an excluded condition', async () => {
    const { input } = renderCombo();

    fireEvent.change(input, { target: { value: '19' } });

    expect(await screen.findByText('19 · NIGHT HAULING')).toBeInTheDocument();
    expect(screen.queryByText('190 · TRANSPORTATION CUT-OFF')).toBeNull();
  });
});
