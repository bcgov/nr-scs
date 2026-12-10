import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';
import type { ClientContactSearchResult } from '@/services/scaleSiteContacts.types';

import ContactCombo from './ContactCombo';
import { contactLabel } from './contactSuggestions';

const mockSearchClientContacts = vi.fn();

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: () => Promise.resolve('token') }),
}));

vi.mock('@/services/APIs', () => ({
  default: {
    scaleSiteContacts: {
      searchClientContacts: (...args: unknown[]) => mockSearchClientContacts(...args),
    },
  },
}));

/** The host's wiring, as ScaleSiteContactForm / ContactsCreate do it: the typed text is the ID. */
const Harness = ({ clientNumber = '00012345' }: { clientNumber?: string }) => {
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ContactCombo
        id="contact-client-contact-id"
        titleText="Client Contact ID"
        clientNumber={clientNumber}
        selectedLabel={label}
        onSelect={(contact: ClientContactSearchResult | null) => {
          setLabel(contact ? contactLabel(contact) : '');
          setValue(contact?.clientContactId != null ? String(contact.clientContactId) : '');
        }}
        onTermChange={(term) => {
          setLabel('');
          setValue(term);
        }}
      />
      <output data-testid="value">{value}</output>
      <button type="button">Next field</button>
    </QueryClientProvider>
  );
};

const input = () => document.getElementById('contact-client-contact-id') as HTMLInputElement;

describe('ContactCombo', () => {
  beforeEach(() => {
    mockSearchClientContacts.mockReset();
    mockSearchClientContacts.mockResolvedValue([
      { clientContactId: 2504, contactName: 'Pat Jones', clientNumber: '00012345', clientLocnCode: '00' },
    ]);
  });

  it("suggests the owner's contacts by part of a name and shows the pick in the field", async () => {
    render(<Harness />);

    fireEvent.change(input(), { target: { value: 'jone' } });
    fireEvent.click(await screen.findByText('Pat Jones · 00012345/00 · ID 2504'));

    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('2504'));
    expect(input()).toHaveValue('Pat Jones · 00012345/00 · ID 2504');
    expect(mockSearchClientContacts).toHaveBeenCalledTimes(1);
    expect(mockSearchClientContacts).toHaveBeenCalledWith({ clientNumber: '00012345' }, 'token');
  });

  it('takes the highlighted suggestion when tabbing away from it', async () => {
    render(<Harness />);

    await userEvent.type(input(), '2504');
    await screen.findByText('Pat Jones · 00012345/00 · ID 2504');
    await userEvent.tab();

    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent(/^2504$/));
  });

  it('keeps a typed ID as the value when nothing is picked', async () => {
    render(<Harness />);

    fireEvent.change(input(), { target: { value: '2504' } });

    expect(screen.getByTestId('value')).toHaveTextContent('2504');
  });

  it('looks nothing up without an owner client', async () => {
    render(<Harness clientNumber="" />);

    fireEvent.change(input(), { target: { value: 'jone' } });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(mockSearchClientContacts).not.toHaveBeenCalled();
    expect(screen.getByTestId('value')).toHaveTextContent('jone');
  });
});
