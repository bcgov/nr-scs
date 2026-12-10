import { describe, expect, it } from 'vitest';

import type { ClientContactSearchResult } from '@/services/scaleSiteContacts.types';

import { contactLabel, filterContactSuggestions } from './contactSuggestions';

const CONTACTS: ClientContactSearchResult[] = [
  { clientContactId: 2504, contactName: 'Pat Jones', clientNumber: '00012345', clientLocnCode: '00' },
  { clientContactId: 25, contactName: 'Lee Smith', clientNumber: '00012345', clientLocnCode: '01' },
  { clientContactId: 310, contactName: 'Alex Patel', clientNumber: '00012345', clientLocnCode: '00' },
  { clientContactId: null, contactName: 'No id', clientNumber: '00012345', clientLocnCode: '00' },
];

const ids = (list: ClientContactSearchResult[]) => list.map((c) => c.clientContactId);

describe('filterContactSuggestions', () => {
  it('suggests nothing for an empty term or before the list is loaded', () => {
    expect(filterContactSuggestions(CONTACTS, ' ')).toEqual([]);
    expect(filterContactSuggestions(undefined, 'pat')).toEqual([]);
  });

  it('matches part of a name in any case, ordered by name', () => {
    expect(ids(filterContactSuggestions(CONTACTS, 'PAT'))).toEqual([310, 2504]);
  });

  it('matches a contact ID, an exact ID first', () => {
    expect(ids(filterContactSuggestions(CONTACTS, '25'))).toEqual([25, 2504]);
  });

  it('matches the client / location', () => {
    expect(ids(filterContactSuggestions(CONTACTS, '00012345/01'))).toEqual([25]);
  });

  it('leaves out a contact with no ID (it could not be linked)', () => {
    expect(filterContactSuggestions(CONTACTS, 'no id')).toEqual([]);
  });

  it('labels a contact by name, client / location and ID', () => {
    expect(contactLabel(CONTACTS[0])).toBe('Pat Jones · 00012345/00 · ID 2504');
    expect(contactLabel({ clientContactId: 9 })).toBe('(no name) · ID 9');
  });
});
