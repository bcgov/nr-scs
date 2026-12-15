import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';
import type { ScaleSiteContact } from '@/services/scaleSiteContacts.types';

import ContactsCreate from './ContactsCreate';
import ContactsEdit from './ContactsEdit';
import ContactsView from './ContactsView';

const SITE = 'SS-1';

const contact = (overrides: Partial<ScaleSiteContact> = {}): ScaleSiteContact =>
  ({
    scaleSiteContactId: 1,
    clientContactId: 1234,
    contactName: 'Pat Jones',
    contactRoleDescription: 'Site manager',
    primaryContactInd: 'Y',
    siteInformationAccessInd: 'Y',
    effectiveDate: '2026-01-01',
    expiryDate: null,
    ...overrides,
  }) as ScaleSiteContact;

const onClose = vi.fn();
const onDone = vi.fn();

beforeEach(() => {
  resetApiMock();
  // The view and edit screens re-fetch the full contact by id rather than trusting the list row,
  // so the detail has to be stubbed or they stay on their skeleton.
  apiMock.scaleSiteContacts.getScaleSiteContact.mockResolvedValue(contact());
  onClose.mockClear();
  onDone.mockClear();
});

describe('ContactsCreate', () => {
  const setup = () =>
    renderWithProviders(
      <ContactsCreate
        scaleSiteIdNmbr={SITE}
        primaryContactInd="N"
        ownerClientNumber="00012345"
        onClose={onClose}
      />,
    );

  it('renders the create form', () => {
    const { container } = setup();

    expect(container.textContent ?? '').not.toBe('');
  });

  it('creates nothing merely by rendering', () => {
    setup();

    expect(apiMock.scaleSiteContacts.createScaleSiteContact).not.toHaveBeenCalled();
  });

  it('refuses to create from an empty form', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(apiMock.scaleSiteContacts.createScaleSiteContact).not.toHaveBeenCalled(),
    );
    // Errors under their fields only: a client-side validation failure raises no banner.
    expect(document.querySelector('[class*="--invalid"]')).not.toBeNull();
    expect(screen.queryByText('Could not save contact.')).not.toBeInTheDocument();
  });

  it('closes without saving from Cancel, beside Save changes', async () => {
    setup();

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(onClose).toHaveBeenCalled();
    expect(apiMock.scaleSiteContacts.createScaleSiteContact).not.toHaveBeenCalled();
  });
});

describe('ContactsEdit', () => {
  const setup = (overrides: Partial<ScaleSiteContact> = {}) =>
    renderWithProviders(
      <ContactsEdit scaleSiteIdNmbr={SITE} contact={contact(overrides)} onDone={onDone} />,
    );

  it('renders the contact it was handed, in the in-card form', async () => {
    const { container } = setup();

    expect(screen.getByTestId('scale-site-contact-edit-form')).toBeTruthy();
    // The role sits in an input, so it is a value rather than text content.
    await waitFor(() => {
      const values = Array.from(container.querySelectorAll('input,textarea')).map(
        (el) => (el as HTMLInputElement).value,
      );
      expect(values.join(' ')).toContain('Site manager');
    });
  });

  it('shows the fixed Client Contact ID as a read-only value, not an input', () => {
    const { container } = setup();

    const value = container.querySelector('#contact-client-contact-id');
    expect(value?.tagName).toBe('SPAN');
    expect(value?.classList.contains('read-only-field__value')).toBe(true);
    expect(value?.textContent).toBe('1234');
    expect(container.querySelector('input#contact-client-contact-id')).toBeNull();
  });

  it('updates nothing merely by rendering', () => {
    setup();

    expect(apiMock.scaleSiteContacts.updateScaleSiteContact).not.toHaveBeenCalled();
  });

  it('renders a contact whose expiry date is set', () => {
    const { container } = setup({ expiryDate: '2026-12-31' });

    expect(container.textContent ?? '').not.toBe('');
  });

  it('ends the edit without saving from Cancel', async () => {
    setup();

    await userEvent.click(await screen.findByRole('button', { name: /^Cancel$/i }));

    expect(onDone).toHaveBeenCalled();
    expect(apiMock.scaleSiteContacts.updateScaleSiteContact).not.toHaveBeenCalled();
  });
});

describe('ContactsView', () => {
  const setup = (overrides: Partial<ScaleSiteContact> = {}) =>
    renderWithProviders(
      <ContactsView scaleSiteIdNmbr={SITE} contact={contact(overrides)} onClose={onClose} />,
    );

  it('shows the contact details read-only', async () => {
    const { container } = setup();

    await waitFor(() => {
      const values = Array.from(container.querySelectorAll('input,textarea')).map(
        (el) => (el as HTMLInputElement).value,
      );
      const shown = `${container.textContent ?? ''} ${values.join(' ')}`;
      expect(shown).toContain('Site manager');
    });
  });

  it('edits the Site Contact card in place from Edit Site Contact; Cancel returns to its values', async () => {
    setup();

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Site Contact' }));

    expect(screen.getByTestId('scale-site-contact-edit-form')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Site Contact' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Back$/i })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    expect(screen.queryByTestId('scale-site-contact-edit-form')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Site Contact' })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(apiMock.scaleSiteContacts.updateScaleSiteContact).not.toHaveBeenCalled();
  });

  it('opens with the Site Contact card in edit when asked (a row Edit)', async () => {
    renderWithProviders(
      <ContactsView scaleSiteIdNmbr={SITE} contact={contact()} onClose={onClose} initialEditing />,
    );

    expect(await screen.findByTestId('scale-site-contact-edit-form')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });

  it('renders a contact with no expiry date', () => {
    const { container } = setup({ expiryDate: null });

    expect(container.textContent ?? '').not.toBe('');
  });
});

describe('ContactsCreate — the Client Contact ID type-ahead', () => {
  const setupCreate = () =>
    renderWithProviders(
      <ContactsCreate
        scaleSiteIdNmbr={SITE}
        primaryContactInd="N"
        ownerClientNumber="00012345"
        onClose={onClose}
      />,
    );
  const contactInput = () => document.getElementById('contact-client-contact-id') as HTMLInputElement;
  const fillTheRest = () => {
    fireEvent.change(document.getElementById('contact-site-info-access-ind') as HTMLSelectElement, {
      target: { value: 'Y' },
    });
    fireEvent.change(document.getElementById('contact-effective-date') as HTMLInputElement, {
      target: { value: '2026-01-01' },
    });
    fireEvent.change(document.getElementById('contact-role-description') as HTMLTextAreaElement, {
      target: { value: 'Site manager' },
    });
  };

  it("suggests the site owner's contacts for part of a name, and saves the picked one", async () => {
    apiMock.scaleSiteContacts.searchClientContacts.mockResolvedValue([
      { clientContactId: 77, contactName: 'Pat Jones', clientNumber: '00012345', clientLocnCode: '00' },
      { clientContactId: 78, contactName: 'Lee Smith', clientNumber: '00012345', clientLocnCode: '01' },
    ]);
    apiMock.scaleSiteContacts.createScaleSiteContact.mockResolvedValue(contact());
    setupCreate();

    fireEvent.change(contactInput(), { target: { value: 'jon' } });
    fireEvent.click(await screen.findByText('Pat Jones · 00012345/00 · ID 77'));

    // The owner's contacts, all locations, as the dialog's default search: the client # alone.
    expect(apiMock.scaleSiteContacts.searchClientContacts).toHaveBeenCalledWith(
      { clientNumber: '00012345' },
      expect.anything(),
    );
    expect(screen.queryByText(/Lee Smith/)).toBeNull();

    fillTheRest();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(apiMock.scaleSiteContacts.createScaleSiteContact).toHaveBeenCalled());
    const [site, request] = apiMock.scaleSiteContacts.createScaleSiteContact.mock.calls[0];
    expect(site).toBe(SITE);
    expect(request).toEqual(expect.objectContaining({ clientContactId: 77 }));
  });

  it('still saves a client contact ID typed in full without picking', async () => {
    apiMock.scaleSiteContacts.searchClientContacts.mockResolvedValue([]);
    apiMock.scaleSiteContacts.createScaleSiteContact.mockResolvedValue(contact());
    setupCreate();

    fireEvent.change(contactInput(), { target: { value: '2504' } });
    fillTheRest();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(apiMock.scaleSiteContacts.createScaleSiteContact).toHaveBeenCalled());
    expect(apiMock.scaleSiteContacts.createScaleSiteContact.mock.calls[0][1]).toEqual(
      expect.objectContaining({ clientContactId: 2504 }),
    );
  });

  it('refuses typed text that is not a contact ID, as the plain box did', async () => {
    apiMock.scaleSiteContacts.searchClientContacts.mockResolvedValue([]);
    setupCreate();

    fireEvent.change(contactInput(), { target: { value: 'nobody' } });
    fillTheRest();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Client Contact ID must be a valid number.')).toBeInTheDocument();
    expect(apiMock.scaleSiteContacts.createScaleSiteContact).not.toHaveBeenCalled();
  });

  it('looks nothing up until something is typed', () => {
    setupCreate();

    expect(apiMock.scaleSiteContacts.searchClientContacts).not.toHaveBeenCalled();
  });
});

describe('ContactsEdit — saving', () => {
  const setupEdit = () =>
    renderWithProviders(<ContactsEdit scaleSiteIdNmbr={SITE} contact={contact()} onDone={onDone} />);
  const loadedForm = async (container: HTMLElement) =>
    waitFor(() => {
      const values = Array.from(container.querySelectorAll('input,textarea')).map((el) => (el as HTMLInputElement).value);
      expect(values.join(' ')).toContain('Site manager');
    });

  it('saves the loaded contact through the update endpoint', async () => {
    apiMock.scaleSiteContacts.updateScaleSiteContact.mockResolvedValue(contact());
    const { container } = setupEdit();

    await loadedForm(container);
    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => expect(apiMock.scaleSiteContacts.updateScaleSiteContact).toHaveBeenCalled());
    expect(apiMock.scaleSiteContacts.createScaleSiteContact).not.toHaveBeenCalled();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it('reports a refused update and keeps the form open', async () => {
    apiMock.scaleSiteContacts.updateScaleSiteContact.mockRejectedValue(new Error('Update refused.'));
    const { container } = setupEdit();

    await loadedForm(container);
    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => expect(apiMock.scaleSiteContacts.updateScaleSiteContact).toHaveBeenCalled());
    expect(onDone).not.toHaveBeenCalled();
    expect(await screen.findByText('Could not save contact.')).toBeInTheDocument();
    expect(screen.getByText('Update refused.')).toBeInTheDocument();
  });

  it('places an API field error under its input, without a banner', async () => {
    apiMock.scaleSiteContacts.updateScaleSiteContact.mockRejectedValue({
      response: {
        data: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed.',
          fieldErrors: [{ field: 'contactRoleDescription', message: 'Role is too long.' }],
        },
      },
    });
    const { container } = setupEdit();

    await loadedForm(container);
    await userEvent.click(screen.getByRole('button', { name: /save/i }));

    expect(await screen.findByText('Role is too long.')).toBeInTheDocument();
    expect(screen.queryByText('Could not save contact.')).not.toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('Contacts — inline validation', () => {
  it('shows a create field’s error once it is left, before any Save', () => {
    renderWithProviders(
      <ContactsCreate scaleSiteIdNmbr={SITE} primaryContactInd="N" ownerClientNumber="00012345" onClose={onClose} />,
    );
    const role = document.getElementById('contact-role-description') as HTMLTextAreaElement;
    expect(screen.queryByText('Contact Role is required.')).not.toBeInTheDocument();

    fireEvent.focusOut(role);

    expect(screen.getByText('Contact Role is required.')).toBeInTheDocument();
    // A field not yet visited stays quiet.
    expect(screen.queryByText('Effective Date is required.')).not.toBeInTheDocument();
    // From then on it follows the value live.
    fireEvent.change(role, { target: { value: 'Site manager' } });
    expect(screen.queryByText('Contact Role is required.')).not.toBeInTheDocument();
  });

  it('shows an edit field’s error once it is left, before any Save', () => {
    renderWithProviders(<ContactsEdit scaleSiteIdNmbr={SITE} contact={contact()} onDone={onDone} />);
    const role = document.getElementById('contact-role-description') as HTMLTextAreaElement;

    fireEvent.change(role, { target: { value: '' } });
    expect(screen.queryByText('Contact Role is required.')).not.toBeInTheDocument();
    fireEvent.focusOut(role);

    expect(screen.getByText('Contact Role is required.')).toBeInTheDocument();
  });

  it('clears a refused field’s server message once that field is changed', async () => {
    apiMock.scaleSiteContacts.updateScaleSiteContact.mockRejectedValue({
      response: {
        data: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed.',
          fieldErrors: [{ field: 'contactRoleDescription', message: 'Role is too long.' }],
        },
      },
    });
    renderWithProviders(<ContactsEdit scaleSiteIdNmbr={SITE} contact={contact()} onDone={onDone} />);

    await userEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(await screen.findByText('Role is too long.')).toBeInTheDocument();

    fireEvent.change(document.getElementById('contact-role-description')!, { target: { value: 'Scaler' } });
    expect(screen.queryByText('Role is too long.')).not.toBeInTheDocument();
  });
});
