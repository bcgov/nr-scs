import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ScaleSiteCombo from './index';

const suggestScaleSites = vi.fn();
vi.mock('@/services/APIs', () => ({
  default: { scaleSites: { suggestScaleSites: (...args: unknown[]) => suggestScaleSites(...args) } },
}));
vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: vi.fn().mockResolvedValue('token') }),
}));

const BARRETT = { scaleSiteIdNmbr: '6SL', siteName: 'BARRETT', district: 'RCB' };

const Harness = ({ initial = '', onChange }: { initial?: string; onChange: (value: string) => void }) => {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ScaleSiteCombo
        id="scale-site-number"
        titleText="Scale Site #"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
      <output data-testid="value">{value}</output>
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

describe('ScaleSiteCombo (type-ahead for a scale site #)', () => {
  beforeEach(() => {
    suggestScaleSites.mockReset();
    suggestScaleSites.mockResolvedValue([BARRETT]);
  });

  it('suggests sites for what is typed, labelled site # · name · district', async () => {
    const { input } = renderCombo();
    fireEvent.change(input, { target: { value: '6s' } });

    expect(await screen.findByText('6SL · BARRETT · RCB')).toBeInTheDocument();
    expect(suggestScaleSites).toHaveBeenCalledWith('6s', 'token');
  });

  it('fills the site # with the picked site', async () => {
    const { input, onChange } = renderCombo();
    fireEvent.change(input, { target: { value: 'barr' } });
    fireEvent.click(await screen.findByText('6SL · BARRETT · RCB'));

    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith('6SL'));
    expect(screen.getByTestId('value')).toHaveTextContent('6SL');
  });

  it('takes a site # typed in full without a pick', () => {
    const { input, onChange } = renderCombo();
    fireEvent.change(input, { target: { value: 'SS-1' } });
    expect(onChange).toHaveBeenLastCalledWith('SS-1');
  });

  it('shows the site # a record opens with', () => {
    const { input } = renderCombo('SS-1');
    expect(input).toHaveValue('SS-1');
  });
});
