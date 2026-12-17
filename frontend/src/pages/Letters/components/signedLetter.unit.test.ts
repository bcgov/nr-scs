import { describe, expect, it } from 'vitest';

import { signedLetter } from './signedLetter';

describe('signedLetter', () => {
  it('passes a signed request through unchanged', () => {
    const payload = { regDist: 'DCK', scaleSignatoryBlockId: 744, preview: true };
    expect(signedLetter(payload)).toEqual(payload);
  });

  it('refuses a request with no signatory', () => {
    expect(() => signedLetter({ regDist: 'DCK', preview: true })).toThrow(
      'Select a letter signature before sending this letter.',
    );
  });
});
