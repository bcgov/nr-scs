import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ClientCombo from './index';

const suggestClients = vi.fn();
vi.mock('@/services/APIs', () => ({
  default: { client: { suggestClients: (...args: unknown[]) => suggestClients(...args) } },
}));
vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: vi.fn().mockResolvedValue('token') }),
}));

const renderCombo = (props: Partial<Parameters<typeof ClientCombo>[0]> = {}) => {
  const onSelect = vi.fn();
  const onTermChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ClientCombo
        id="client"
        titleText="Client"
        selectedLabel=""
        onSelect={onSelect}
        onTermChange={onTermChange}
        clientLocnCode="00"
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onSelect, onTermChange, input: screen.getByRole('combobox') };
};

describe('ClientCombo (nr-cbr type-ahead)', () => {
  beforeEach(() => {
    suggestClients.mockReset();
    suggestClients.mockResolvedValue([
      { client: '00001009 / 00', clientNumber: '00001009', clientLocnCode: '00', companyName: 'AINSWORTH LUMBER', city: 'VICTORIA' },
    ]);
  });

  it('does not look anything up for fewer than 3 characters', async () => {
    const { input } = renderCombo();
    fireEvent.change(input, { target: { value: 'lu' } });
    await new Promise((r) => setTimeout(r, 450));
    expect(suggestClients).not.toHaveBeenCalled();
  });

  it('suggests clients for a term, once typing pauses, for the given location', async () => {
    const { input } = renderCombo();
    fireEvent.change(input, { target: { value: 'lumber' } });

    expect(await screen.findByText('AINSWORTH LUMBER · VICTORIA · 00001009-00')).toBeInTheDocument();
    expect(suggestClients).toHaveBeenCalledTimes(1);
    expect(suggestClients).toHaveBeenCalledWith('lumber', '00', 'token');
  });

  it('hands back the picked client', async () => {
    const { input, onSelect } = renderCombo();
    fireEvent.change(input, { target: { value: 'lumber' } });

    fireEvent.click(await screen.findByText('AINSWORTH LUMBER · VICTORIA · 00001009-00'));

    await waitFor(() =>
      expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ clientNumber: '00001009' })),
    );
  });

  it('reports what is typed, for text that matches no suggestion', () => {
    const { input, onTermChange } = renderCombo();
    fireEvent.change(input, { target: { value: '00001009' } });
    expect(onTermChange).toHaveBeenLastCalledWith('00001009');
  });
});
