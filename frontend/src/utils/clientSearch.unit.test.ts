import { describe, expect, it } from 'vitest';

import { clientLabel, clientName, isSearchableTerm, parseTypedClient } from './clientSearch';

describe('clientSearch', () => {
  it('needs at least 3 characters to look up', () => {
    expect(isSearchableTerm('ac')).toBe(false);
    expect(isSearchableTerm('  ac  ')).toBe(false);
    expect(isSearchableTerm('acm')).toBe(true);
    expect(isSearchableTerm('107')).toBe(true);
  });

  it('names a company by its name and a person as "LAST, FIRST"', () => {
    expect(clientName({ companyName: 'ACME LTD.', lastName: 'SMITH' })).toBe('ACME LTD.');
    expect(clientName({ lastName: 'SMITH', firstName: 'ALEX' })).toBe('SMITH, ALEX');
    expect(clientName({ lastName: 'SMITH' })).toBe('SMITH');
  });

  it('reads a typed client number, with or without its location', () => {
    expect(parseTypedClient('00012345')).toEqual({ clientNumber: '00012345', clientLocnCode: undefined });
    expect(parseTypedClient(' 00012345-01 ')).toEqual({ clientNumber: '00012345', clientLocnCode: '01' });
    expect(parseTypedClient('00012345 / 01')).toEqual({ clientNumber: '00012345', clientLocnCode: '01' });
    expect(parseTypedClient('00012345 01')).toEqual({ clientNumber: '00012345', clientLocnCode: '01' });
    expect(parseTypedClient('00012345\t 01')).toEqual({ clientNumber: '00012345', clientLocnCode: '01' });
    expect(parseTypedClient('00012345 \t- 01')).toEqual({ clientNumber: '00012345', clientLocnCode: '01' });
    // Whitespace alone separates only when it holds a space.
    expect(parseTypedClient('00012345\t01')).toBeNull();
    expect(parseTypedClient('00012345--01')).toBeNull();
    expect(parseTypedClient('123456789')).toBeNull();
    expect(parseTypedClient('ACME')).toBeNull();
    expect(parseTypedClient(`1${' '.repeat(5000)}x`)).toBeNull();
  });

  it('labels a client location as name · city · number-location (nr-cbr)', () => {
    expect(
      clientLabel({ companyName: 'ACME LTD.', city: 'QUESNEL', clientNumber: '00000021', clientLocnCode: '01' }),
    ).toBe('ACME LTD. · QUESNEL · 00000021-01');
    expect(clientLabel({ lastName: 'SMITH', firstName: 'ALEX', clientNumber: '00001074' })).toBe(
      'SMITH, ALEX · 00001074',
    );
  });
});
