import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './index.scss';

import ScaleSitesSection, { type SelectedScaleSite } from './index';

const suggestScaleSites = vi.fn();
vi.mock('@/services/APIs', () => ({
  default: { scaleSites: { suggestScaleSites: (...args: unknown[]) => suggestScaleSites(...args) } },
}));
vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: vi.fn().mockResolvedValue('token') }),
}));

const withQueryClient = (ui: ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>,
  );

const Harness = () => {
  const [scaleSiteInput, setScaleSiteInput] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [scaleSites] = useState<SelectedScaleSite[]>([]);

  return (
    <ScaleSitesSection
      districtWideInd="N"
      scaleSiteInput={scaleSiteInput}
      onScaleSiteInputChange={(value) => {
        setScaleSiteInput(value);
        setFieldError(null);
      }}
      scaleSites={scaleSites}
      onAddScaleSite={() => {
        if (!scaleSiteInput.trim()) {
          setFieldError('Site # is required.');
        }
      }}
      onPickScaleSite={vi.fn()}
      onRemoveScaleSite={vi.fn()}
      labelText="Site #"
      invalid={Boolean(fieldError)}
      invalidText={fieldError ?? undefined}
    />
  );
};

describe('ScaleSitesSection', () => {
  beforeEach(() => {
    suggestScaleSites.mockReset();
    suggestScaleSites.mockResolvedValue([{ scaleSiteIdNmbr: '6SL', siteName: 'BARRETT', district: 'RCB' }]);
  });

  afterEach(() => cleanup());

  it('keeps the Add button in place when validation text appears', async () => {
    const user = userEvent.setup();
    withQueryClient(<Harness />);

    const addButton = screen.getByRole('button', { name: /^Add$/i });
    const initialAddTop = Math.round(addButton.getBoundingClientRect().top);

    await user.click(addButton);

    await waitFor(() => {
      expect(screen.getByText('Site # is required.')).toBeInTheDocument();
    });

    expect(Math.round(addButton.getBoundingClientRect().top)).toBe(initialAddTop);
  });

  const baseProps = {
    districtWideInd: 'N' as '' | 'Y' | 'N',
    scaleSiteInput: '',
    onScaleSiteInputChange: vi.fn(),
    scaleSites: [] as SelectedScaleSite[],
    onAddScaleSite: vi.fn(),
    onPickScaleSite: vi.fn(),
    onRemoveScaleSite: vi.fn(),
    labelText: 'Site #',
  };

  it('renders nothing when District Wide is not No', () => {
    const { container } = withQueryClient(<ScaleSitesSection {...baseProps} districtWideInd="Y" />);
    expect(container.querySelector('.scale-sites-section__input-row')).toBeNull();
  });

  it('lists sites and wires the Add / Remove callbacks, with no Search button', () => {
    const onAddScaleSite = vi.fn();
    const onRemoveScaleSite = vi.fn();
    withQueryClient(
      <ScaleSitesSection
        {...baseProps}
        onAddScaleSite={onAddScaleSite}
        onRemoveScaleSite={onRemoveScaleSite}
        scaleSites={[{ scaleSiteIdNmbr: '520', siteName: 'TEMBEC - CANAL FLATS' }]}
      />,
    );

    expect(screen.getByText('TEMBEC - CANAL FLATS')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Search$/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));
    fireEvent.click(screen.getByRole('button', { name: /Remove/ }));
    expect(onAddScaleSite).toHaveBeenCalled();
    expect(onRemoveScaleSite).toHaveBeenCalledWith('520');
  });

  it('read-only (a letter locks it): lists the sites with no picker, Add or Remove', () => {
    withQueryClient(
      <ScaleSitesSection
        {...baseProps}
        asCard
        readOnly
        scaleSites={[{ scaleSiteIdNmbr: '520', siteName: 'TEMBEC - CANAL FLATS' }]}
      />,
    );

    expect(screen.getByText('TEMBEC - CANAL FLATS')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Add$/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull();
  });

  it('read-only and empty: a sentence, not an empty table', () => {
    withQueryClient(<ScaleSitesSection {...baseProps} asCard readOnly />);

    expect(screen.getByText('No scale sites recorded.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('reports a site # typed in full, for Add', () => {
    const onScaleSiteInputChange = vi.fn();
    withQueryClient(<ScaleSitesSection {...baseProps} onScaleSiteInputChange={onScaleSiteInputChange} />);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '520' } });

    expect(onScaleSiteInputChange).toHaveBeenLastCalledWith('520');
  });

  it('hands a picked suggestion to the host and empties the field for the next', async () => {
    const onPickScaleSite = vi.fn();
    const onScaleSiteInputChange = vi.fn();
    withQueryClient(
      <ScaleSitesSection
        {...baseProps}
        onPickScaleSite={onPickScaleSite}
        onScaleSiteInputChange={onScaleSiteInputChange}
      />,
    );

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '6s' } });
    fireEvent.click(await screen.findByText('6SL · BARRETT · RCB'));

    await waitFor(() =>
      expect(onPickScaleSite).toHaveBeenCalledWith(expect.objectContaining({ scaleSiteIdNmbr: '6SL' })),
    );
    expect(suggestScaleSites).toHaveBeenCalledWith('6s', 'token');
    expect(onScaleSiteInputChange).toHaveBeenLastCalledWith('');
    await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue(''));
  });

  it('shows the section error notification and the Adding... label', () => {
    withQueryClient(<ScaleSitesSection {...baseProps} sectionError="Could not add scale site." isAddingScaleSite />);
    expect(screen.getByText('Could not add scale site.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adding...' })).toBeInTheDocument();
  });
});
