import { describe, expect, it } from 'vitest';

import { appointmentTermError } from './appointmentTerm';

describe('appointmentTermError', () => {
  it.each([
    ['A', '2026-01-01', '2027-01-02', 'An Acting appointment can only be in effect for up to 1 year.'],
    ['L', '2026-01-01', '2028-01-02', 'A Licenced appointment can only be in effect for up to 2 years.'],
    ['O', '2026-01-01', '2031-01-02', 'An Official appointment can only be in effect for up to 5 years.'],
  ])('refuses a %s appointment past its longest term', (type, effective, expiry, message) => {
    expect(appointmentTermError(type, effective, expiry)).toBe(message);
  });

  it.each([
    ['A', '2026-01-01', '2027-01-01'],
    ['L', '2026-01-01', '2028-01-01'],
    ['O', '2026-01-01', '2031-01-01'],
  ])('allows a %s appointment of exactly its longest term', (type, effective, expiry) => {
    expect(appointmentTermError(type, effective, expiry)).toBeNull();
  });

  it('has no limit for other appointment types', () => {
    expect(appointmentTermError('X', '2026-01-01', '2040-01-01')).toBeNull();
    expect(appointmentTermError(undefined, '2026-01-01', '2040-01-01')).toBeNull();
  });

  it('says nothing without both dates', () => {
    expect(appointmentTermError('A', '2026-01-01', '')).toBeNull();
    expect(appointmentTermError('A', '', '2030-01-01')).toBeNull();
    expect(appointmentTermError('A', 'not a date', '2030-01-01')).toBeNull();
  });
});
