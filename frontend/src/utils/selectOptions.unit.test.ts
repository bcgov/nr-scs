import { describe, expect, it } from 'vitest';

import {
  isCurrentOption,
  isRetiredValue,
  retiredOptionText,
  retiredOrgUnitText,
  selectFieldError,
} from './selectOptions';

const options = [
  { value: '43', text: 'DCK - Chilliwack' },
  { value: '1826', text: 'DCC - Cariboo-Chilcotin' },
];

describe('isCurrentOption / isRetiredValue', () => {
  it('is current only for a listed, non-blank value', () => {
    expect(isCurrentOption('43', options)).toBe(true);
    expect(isCurrentOption(' 43 ', options)).toBe(true);
    expect(isCurrentOption('1834', options)).toBe(false);
    expect(isCurrentOption('', options)).toBe(false);
    expect(isCurrentOption(null, options)).toBe(false);
  });

  it('is retired only for a non-blank value not listed', () => {
    expect(isRetiredValue('1834', options)).toBe(true);
    expect(isRetiredValue('43', options)).toBe(false);
    expect(isRetiredValue('', options)).toBe(false);
  });
});

describe('retired labels', () => {
  it('labels with the name, else the value', () => {
    expect(retiredOptionText('1834', 'Southern Interior Forest Region')).toBe(
      'Southern Interior Forest Region (no longer available)',
    );
    expect(retiredOptionText('1834', '  ')).toBe('1834 (no longer available)');
    expect(retiredOptionText('1834')).toBe('1834 (no longer available)');
  });

  it('drops ORG_UNIT\'s "OBSOLETE - " prefix', () => {
    expect(retiredOrgUnitText('OBSOLETE - Southern Interior Forest Region')).toBe('Southern Interior Forest Region');
    expect(retiredOrgUnitText('DCK - Chilliwack')).toBe('DCK - Chilliwack');
    expect(retiredOrgUnitText(null)).toBeUndefined();
  });
});

describe('selectFieldError', () => {
  it('blank is required (unless optional)', () => {
    expect(selectFieldError('', options, { label: 'Reg / Dist' })).toBe('Reg / Dist is required.');
    expect(selectFieldError('', options, { label: 'Reg / Dist', required: false })).toBeNull();
  });

  it('a value not among the current options is no longer available', () => {
    expect(selectFieldError('1834', options, { label: 'Reg / Dist', noun: 'district' })).toBe(
      'Reg / Dist is no longer available. Choose a current district.',
    );
    expect(selectFieldError('X', [], { label: 'Priority' })).toBe(
      'Priority is no longer available. Choose a current priority.',
    );
  });

  it('a current value passes, and an unloaded list skips the currency check', () => {
    expect(selectFieldError('43', options, { label: 'Reg / Dist' })).toBeNull();
    expect(selectFieldError('1834', undefined, { label: 'Reg / Dist' })).toBeNull();
  });
});
