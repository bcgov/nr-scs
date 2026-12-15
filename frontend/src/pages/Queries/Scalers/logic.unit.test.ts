import { describe, expect, it } from 'vitest';

import {
  DEFAULT_FORM,
  UNRECOGNISED_CLIENT_MESSAGE,
  criteriaRuleErrors,
  isOwnersOwnScaler,
  pageSubtitle,
  resetForm,
  toSearchParams,
} from './logic';

describe('Scalers query logic', () => {
  const filled = {
    ...DEFAULT_FORM,
    scalerLicenceNo: '554D',
    clientNumber: '00001074',
    orgUnitNo: '1826',
    clientName: 'SMITH',
    legalFirstName: '',
    scalarTrainingType: 'A',
  };

  it('sends every filled criterion, and none blank', () => {
    expect(toSearchParams(filled, false)).toEqual({
      scalerLicenceNo: '554D',
      clientNumber: '00001074',
      orgUnitNo: 1826,
      clientName: 'SMITH',
      legalFirstName: undefined,
      scalarTrainingType: 'A',
      scalerLicenceTypeCode: undefined,
      scalerAppointmentType: undefined,
    });
  });

  it("sends a Scale Site Owner's licence # alone", () => {
    expect(toSearchParams(filled, true)).toEqual({ scalerLicenceNo: '554D' });
  });

  it('words the subtitle for an owner, an Industry Scaler and an internal user', () => {
    expect(pageSubtitle(true, true, '00000001 · ACME')).toBe(
      'Scalers currently authorized at the scale sites of: 00000001 · ACME',
    );
    expect(pageSubtitle(false, true, '00000001 · ACME')).toBe('Scaler record of: 00000001 · ACME');
    expect(pageSubtitle(false, false, '')).toBe(
      'Find a scaler by licence, district, client, name, licence type, appointment or exam.',
    );
  });

  it('refuses a Check Scale # that is not a number, only when that search is used', () => {
    const form = { ...DEFAULT_FORM, checkScaleIdDisplay: 'abc' };
    expect(criteriaRuleErrors(form, true, false).checkScaleIdDisplay).toBe('Check Scale # must be a number.');
    expect(criteriaRuleErrors({ ...form, checkScaleIdDisplay: ' 42 ' }, true, false).checkScaleIdDisplay)
      .toBeUndefined();
  });

  it('refuses unrecognised client text, unless the check scale search or a held client applies', () => {
    const form = { ...DEFAULT_FORM, clientTextUnrecognised: true };
    expect(criteriaRuleErrors(form, false, false).scalerClient).toBe(UNRECOGNISED_CLIENT_MESSAGE);
    expect(criteriaRuleErrors(form, true, false).scalerClient).toBeUndefined();
    expect(criteriaRuleErrors(form, false, true).scalerClient).toBeUndefined();
  });

  it("starts Clear from the user's own client when they are held to one", () => {
    expect(resetForm('00001074')).toEqual({ ...DEFAULT_FORM, clientNumber: '00001074' });
    expect(resetForm(undefined)).toBe(DEFAULT_FORM);
  });

  it("recognises the owner's own scaler by the client the API fills on that row only", () => {
    expect(isOwnersOwnScaler('00001074 / 00', '00001074')).toBe(true);
    expect(isOwnersOwnScaler(undefined, '00001074')).toBe(false);
    expect(isOwnersOwnScaler('00009999 / 00', '00001074')).toBe(false);
    expect(isOwnersOwnScaler('00001074 / 00', undefined)).toBe(false);
  });
});
