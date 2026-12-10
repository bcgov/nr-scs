import { describe, expect, it } from 'vitest';

import { statusTagLabel, statusTagType } from './statusTag';

describe('statusTagType', () => {
  it('colours a status in force green', () => {
    expect(statusTagType('VALID')).toBe('green');
    expect(statusTagType('Active')).toBe('green');
  });

  it('colours a status that stops the record being used red, as nr-cbr colours Barricaded / Rejected', () => {
    expect(statusTagType('EXPIRED')).toBe('red');
    expect(statusTagType('Expired')).toBe('red');
    expect(statusTagType('Cancelled')).toBe('red');
  });

  it('keeps suspended apart from red, and reads a "CODE - Description" status by its code', () => {
    expect(statusTagType('SUSPENDED')).toBe('magenta');
    expect(statusTagType('ACT - Active')).toBe('green');
    expect(statusTagType('ACT   -   Active')).toBe('green');
    expect(statusTagType('ACT\t-\tActive - Today')).toBe('green');
    // A dash without whitespace on both sides does not separate the code.
    expect(statusTagType('ACT -Active')).toBe('gray');
  });

  it('greys a status it does not know, rather than guessing', () => {
    expect(statusTagType('Something new')).toBe('gray');
    expect(statusTagType(null)).toBe('gray');
  });
});

describe('statusTagLabel', () => {
  it('reads a status shouted in capitals as a word, and leaves any other as given', () => {
    expect(statusTagLabel('EXPIRED')).toBe('Expired');
    expect(statusTagLabel('Active')).toBe('Active');
    expect(statusTagLabel('ACT - Active')).toBe('ACT - Active');
  });
});
