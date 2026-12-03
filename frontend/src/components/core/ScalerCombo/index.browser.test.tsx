import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ScalerCombo from './index';

const suggestScalers = vi.fn();
vi.mock('@/services/APIs', () => ({
  default: { scalers: { suggestScalers: (...args: unknown[]) => suggestScalers(...args) } },
}));
vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: vi.fn().mockResolvedValue('token') }),
}));

const WENTZEL = {
  scalerLicenceNo: '0001',
  clientName: 'WENTZEL',
  legalFirstName: 'ANASTAS',
  orgUnitName: 'Quesnel Natural Resource District',
};
const WENTZEL_LABEL = '0001 · WENTZEL, ANASTAS · Quesnel Natural Resource District';

/** The form's side: holds the licence # as the plain box did, and can reset it. */
const Harness = ({ initial = '', onChange }: { initial?: string; onChange: (value: string) => void }) => {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ScalerCombo
        id="authorized-scaler-licence"
        titleText="Authorized Scaler Licence #"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
      <output data-testid="value">{value}</output>
      <button type="button" onClick={() => setValue('')}>
        Reset
      </button>
    </>
  );
};

const renderCombo = (initial?: string) => {
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Harness initial={initial} onChange={onChange} />
    </QueryClientProvider>,
  );
  return { onChange, input: screen.getByRole('combobox') };
};

describe('ScalerCombo (type-ahead for a scaler licence #)', () => {
  beforeEach(() => {
    suggestScalers.mockReset();
    suggestScalers.mockResolvedValue([WENTZEL]);
  });

  it('keeps the field id, so labels, focus and tests find it as they found the box', () => {
    const { input } = renderCombo();
    expect(input).toHaveAttribute('id', 'authorized-scaler-licence');
    expect(screen.queryByRole('button', { name: /^Search$/ })).toBeNull();
  });

  it('suggests scalers for what is typed, labelled licence · name · district', async () => {
    const { input } = renderCombo();
    fireEvent.change(input, { target: { value: 'went' } });

    expect(await screen.findByText(WENTZEL_LABEL)).toBeInTheDocument();
    expect(suggestScalers).toHaveBeenCalledWith('went', 'token');
  });

  it('fills the licence # with the picked scaler', async () => {
    const { input, onChange } = renderCombo();
    fireEvent.change(input, { target: { value: 'went' } });
    fireEvent.click(await screen.findByText(WENTZEL_LABEL));

    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('0001'));
    expect(screen.getByTestId('value')).toHaveTextContent('0001');
    expect(input).toHaveValue(WENTZEL_LABEL);
  });

  it('takes a licence # typed in full without a pick, as the box did', () => {
    const { input, onChange } = renderCombo();
    fireEvent.change(input, { target: { value: '8437' } });

    expect(onChange).toHaveBeenLastCalledWith('8437');
    expect(screen.getByTestId('value')).toHaveTextContent('8437');
  });

  it('keeps a typed licence # when the field loses focus (Carbon commits it as custom text)', async () => {
    suggestScalers.mockResolvedValue([]);
    const { input } = renderCombo();
    fireEvent.change(input, { target: { value: '8437' } });
    fireEvent.blur(input);

    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('8437'));
    expect(input).toHaveValue('8437');
  });

  it('keeps the picked licence # when the field loses focus', async () => {
    const { input } = renderCombo();
    fireEvent.change(input, { target: { value: 'went' } });
    fireEvent.click(await screen.findByText(WENTZEL_LABEL));
    fireEvent.blur(input);

    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('0001'));
  });

  it('takes the highlighted suggestion when Tab leaves the field, as a pick would', async () => {
    const { input } = renderCombo();
    fireEvent.change(input, { target: { value: 'went' } });
    await screen.findByText(WENTZEL_LABEL);
    // Carbon puts the highlighted suggestion's label in the input and reports it as typed text.
    fireEvent.change(input, { target: { value: WENTZEL_LABEL } });

    await waitFor(() => expect(screen.getByTestId('value').textContent).toBe('0001'));
  });

  it('shows a licence # the form opens with, and empties when the form resets', async () => {
    const { input } = renderCombo('S1234');
    expect(input).toHaveValue('S1234');
    expect(suggestScalers).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue(''));
  });
});
