import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import SuggestCombo from './index';

type Item = { id: string; name: string };
const items: Item[] = [{ id: '0001', name: 'WENTZEL' }];
const useSuggestions = (term: string) => ({ data: term ? items : [], isFetching: false });

const renderCombo = (onSelect = vi.fn(), onTermChange = vi.fn()) => {
  render(
    <SuggestCombo<Item>
      id="scaler"
      titleText="Scaler"
      selectedLabel=""
      onSelect={onSelect}
      onTermChange={onTermChange}
      useSuggestions={useSuggestions}
      itemToString={(item) => `${item.id} · ${item.name}`}
      searchingDescription="Searching"
    />,
  );
  return { onSelect, onTermChange };
};

describe('SuggestCombo', () => {
  it('reports a picked suggestion', async () => {
    const { onSelect } = renderCombo();
    await userEvent.type(screen.getByRole('combobox'), 'WEN');
    await userEvent.click(await screen.findByText('0001 · WENTZEL'));

    expect(onSelect).toHaveBeenLastCalledWith(items[0]);
  });

  it('keeps a value typed in full when the field loses focus, rather than clearing it as an empty pick', async () => {
    const { onSelect, onTermChange } = renderCombo();
    const input = screen.getByRole('combobox');
    await userEvent.type(input, '00012345');
    fireEvent.blur(input);

    expect(onTermChange).toHaveBeenLastCalledWith('00012345');
    expect(onSelect).not.toHaveBeenCalledWith(null);
  });
});
