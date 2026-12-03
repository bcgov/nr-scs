import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { parseTypedClient } from '@/utils/clientSearch';

import ClientLocCombo from './index';

const suggestClients = vi.fn();
vi.mock('@/services/APIs', () => ({
  default: { client: { suggestClients: (...args: unknown[]) => suggestClients(...args) } },
}));
vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: vi.fn().mockResolvedValue('token') }),
}));

type Values = { clientNumber: string; clientLocnCode: string };

/** The field inside a caller that owns the values, as the forms and search pages do. */
const Host = ({
  initial,
  fixedLocnCode,
  defaultLocnCode,
  onValues,
}: {
  initial: Values;
  fixedLocnCode?: string;
  defaultLocnCode?: string;
  onValues: (values: Values) => void;
}) => {
  const [values, setValues] = useState(initial);
  return (
    <>
      <ClientLocCombo
        id="client"
        titleText="Owner (Client / Loc)"
        clientNumber={values.clientNumber}
        clientLocnCode={values.clientLocnCode}
        fixedLocnCode={fixedLocnCode}
        defaultLocnCode={defaultLocnCode}
        onChange={(clientNumber, clientLocnCode) => {
          setValues({ clientNumber, clientLocnCode });
          onValues({ clientNumber, clientLocnCode });
        }}
      />
      <button type="button" onClick={() => setValues(initial)}>
        Reset
      </button>
    </>
  );
};

const renderHost = (props: Partial<Parameters<typeof Host>[0]> = {}) => {
  const onValues = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Host initial={{ clientNumber: '', clientLocnCode: '00' }} onValues={onValues} {...props} />
    </QueryClientProvider>,
  );
  return { onValues, input: screen.getByRole('combobox') as HTMLInputElement };
};

describe('parseTypedClient', () => {
  it('reads a client number, with or without its location', () => {
    expect(parseTypedClient(' 00012345 ')).toEqual({ clientNumber: '00012345', clientLocnCode: undefined });
    expect(parseTypedClient('00012345-01')).toEqual({ clientNumber: '00012345', clientLocnCode: '01' });
    expect(parseTypedClient('00012345 / 01')).toEqual({ clientNumber: '00012345', clientLocnCode: '01' });
    expect(parseTypedClient('acme')).toBeNull();
  });
});

describe('ClientLocCombo', () => {
  beforeEach(() => {
    suggestClients.mockReset();
    suggestClients.mockResolvedValue([
      {
        client: '00001009 / 01',
        clientNumber: '00001009',
        clientLocnCode: '01',
        companyName: 'AINSWORTH LUMBER',
        city: 'VICTORIA',
      },
    ]);
  });

  it('sets both the number and the location from a picked client', async () => {
    const { input, onValues } = renderHost();
    fireEvent.change(input, { target: { value: 'lumber' } });
    fireEvent.click(await screen.findByText('AINSWORTH LUMBER · VICTORIA · 00001009-01'));

    await waitFor(() =>
      expect(onValues).toHaveBeenLastCalledWith({ clientNumber: '00001009', clientLocnCode: '01' }),
    );
  });

  it('takes a typed client number, with the default location when none is typed', () => {
    const { input, onValues } = renderHost({ defaultLocnCode: '00' });
    fireEvent.change(input, { target: { value: '00105328' } });
    expect(onValues).toHaveBeenLastCalledWith({ clientNumber: '00105328', clientLocnCode: '00' });

    fireEvent.change(input, { target: { value: '00105328-02' } });
    expect(onValues).toHaveBeenLastCalledWith({ clientNumber: '00105328', clientLocnCode: '02' });
  });

  it('keeps a typed client number when the field is left', () => {
    const { input, onValues } = renderHost();
    fireEvent.change(input, { target: { value: '00105328' } });
    fireEvent.blur(input);
    expect(onValues).toHaveBeenLastCalledWith({ clientNumber: '00105328', clientLocnCode: '' });
    expect(input.value).toBe('00105328');
  });

  it('sets neither for text that is not a client number', () => {
    const { input, onValues } = renderHost({ defaultLocnCode: '00' });
    fireEvent.change(input, { target: { value: 'acm' } });
    expect(onValues).toHaveBeenLastCalledWith({ clientNumber: '', clientLocnCode: '' });
  });

  it('holds a fixed location, and suggests only that location', async () => {
    const { input, onValues } = renderHost({ fixedLocnCode: '00' });
    fireEvent.change(input, { target: { value: '00105328' } });
    expect(onValues).toHaveBeenLastCalledWith({ clientNumber: '00105328', clientLocnCode: '00' });

    fireEvent.change(input, { target: { value: '00105328-01' } });
    expect(onValues).toHaveBeenLastCalledWith({ clientNumber: '', clientLocnCode: '00' });

    await waitFor(() => expect(suggestClients).toHaveBeenCalledWith('00105328-01', '00', 'token'));
  });

  it('shows the values it is given, and re-reads them when the caller resets them', async () => {
    const { input } = renderHost({ initial: { clientNumber: '00012345', clientLocnCode: '00' } });
    expect(input.value).toBe('00012345-00');

    fireEvent.change(input, { target: { value: '00099999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    await waitFor(() => expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('00012345-00'));
  });

  it('keeps the given values when the field is left untouched', () => {
    const { input, onValues } = renderHost({ initial: { clientNumber: '00012345', clientLocnCode: '00' } });
    fireEvent.focus(input);
    fireEvent.blur(input);
    expect(onValues).not.toHaveBeenCalled();
    expect(input.value).toBe('00012345-00');
  });
});
