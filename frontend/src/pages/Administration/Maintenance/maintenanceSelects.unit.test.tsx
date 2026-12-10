import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';
import { clearLovCache } from '@/utils/lovCache';

import AppointmentTypes from './AppointmentTypes';
import AuthorizationClauses from './AuthorizationClauses';
import ExamUpgrades from './ExamUpgrades';
import SignatureBlocks from './SignatureBlocks';
import { validateTemplateForm } from './Templates/validate';

/**
 * The maintenance dropdowns on FormSelect: a "Select…" placeholder in forms, "All" in the list
 * filters, a record's retired code or org unit shown as "(no longer available)", and the save refused
 * until a current value is chosen — on the client, and from the server's field errors.
 */

const select = (container: HTMLElement, id: string) => container.querySelector(`#${id}`) as HTMLSelectElement;
const optionTexts = (el: HTMLSelectElement) => Array.from(el.options).map((o) => o.textContent);
const set = (container: HTMLElement, id: string, value: string) =>
  fireEvent.change(select(container, id), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: /^(Add|Save)$/ }));

beforeEach(() => {
  resetApiMock();
  clearLovCache('region-district-lov:rollup');
  apiMock.lov.getScaleMethodTypeLov.mockResolvedValue([{ code: 'WT', description: 'Weight' }]);
  apiMock.lov.getStaticLov.mockResolvedValue([{ code: 'EXM', description: 'Exam' }]);
  apiMock.lov.getRegionDistrictRollupLov.mockResolvedValue([
    { code: 43, description: 'DCK - Chilliwack', orgUnitCode: 'DCK', rollupRegionNo: 1909 },
    { code: 1904, description: 'RKB - Kootenay-Boundary', orgUnitCode: 'RKB', rollupRegionNo: 1904 },
  ] as never);
});

describe('Authorization Clauses — Scale Method', () => {
  const retiredClause = {
    scaleMethodAuthClauseId: 7,
    scaleMethodTypeCode: 'ZZ',
    scalerAuthorizationClause: 'Old',
    effectiveDate: '2020-01-01',
  };

  const editRetired = async () => {
    apiMock.authorizationClauses.searchAuthorizationClauses.mockResolvedValue([retiredClause] as never);
    apiMock.authorizationClauses.getAuthorizationClause.mockResolvedValue(retiredClause as never);
    const utils = renderWithProviders(<AuthorizationClauses />);
    fireEvent.click(await screen.findByRole('button', { name: '7' }));
    fireEvent.click(await screen.findByTestId('maintenance-dialog-edit'));
    await waitFor(() => expect(select(utils.container, 'clause-type')).not.toBeNull());
    await waitFor(() => expect(optionTexts(select(utils.container, 'clause-type'))).toContain('Weight'));
    return utils;
  };

  it('offers "Select…" and requires a choice on create; the filter reads "All"', async () => {
    const { container } = renderWithProviders(<AuthorizationClauses />);
    await waitFor(() => expect(optionTexts(select(container, 'auth-clause-filter'))[0]).toBe('All'));
    fireEvent.click(await screen.findByRole('button', { name: /^Add Authorization Clause$/i }));
    await waitFor(() => expect(optionTexts(select(container, 'clause-type'))).toEqual(['Select…', 'Weight']));

    save();
    expect((await screen.findAllByText('Scale Method is required.')).length).toBeGreaterThan(0);
  });

  it('shows a retired method as no longer available and refuses to save it', async () => {
    const { container } = await editRetired();
    const field = select(container, 'clause-type');
    const retired = Array.from(field.options).find((o) => o.value === 'ZZ')!;
    expect(retired.textContent).toBe('ZZ (no longer available)');
    expect(retired.disabled).toBe(true);

    save();
    expect(
      (await screen.findAllByText('Scale Method is no longer available. Choose a current scale method.'))
        .length,
    ).toBeGreaterThan(0);
    expect(apiMock.authorizationClauses.updateAuthorizationClause).not.toHaveBeenCalled();

    set(container, 'clause-type', 'WT');
    apiMock.authorizationClauses.updateAuthorizationClause.mockResolvedValue({
      ...retiredClause,
      scaleMethodTypeCode: 'WT',
    } as never);
    save();
    await waitFor(() => expect(apiMock.authorizationClauses.updateAuthorizationClause).toHaveBeenCalled());
    expect(apiMock.authorizationClauses.updateAuthorizationClause.mock.calls[0][2]).toMatchObject({
      scaleMethodTypeCode: 'WT',
    });
  });

  it('shows the server field error under the Scale Method', async () => {
    const { container } = renderWithProviders(<AuthorizationClauses />);
    fireEvent.click(await screen.findByRole('button', { name: /^Add Authorization Clause$/i }));
    await waitFor(() => expect(optionTexts(select(container, 'clause-type'))).toContain('Weight'));
    set(container, 'clause-type', 'WT');
    set(container, 'clause-effective-date', '2026-01-01');
    fireEvent.change(container.querySelector('#clause-text')!, { target: { value: 'Weigh it' } });
    apiMock.authorizationClauses.createAuthorizationClause.mockRejectedValue(
      Object.assign(new Error('Request failed with status code 400'), {
        response: {
          status: 400,
          data: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed for one or more fields.',
            fieldErrors: [
              {
                field: 'scaleMethodTypeCode',
                message: 'Scale Method is no longer available. Choose a current scale method.',
              },
            ],
          },
        },
      }),
    );
    save();

    expect(
      (await screen.findAllByText('Scale Method is no longer available. Choose a current scale method.'))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('Validation failed for one or more fields.')).not.toBeInTheDocument();
  });
});

describe('Signatories — Reg / Dist', () => {
  const block = (orgUnitNo: number, orgUnitDescription: string) => ({
    scaleSignatoryBlockId: 5,
    firstName: 'Ann',
    lastName: 'Able',
    signatureTitle: 'Manager',
    orgUnitNo,
    orgUnitDescription,
  });

  const edit = async (detail: ReturnType<typeof block>) => {
    apiMock.signatureBlocks.searchSignatureBlocks.mockResolvedValue([detail] as never);
    apiMock.signatureBlocks.getSignatureBlock.mockResolvedValue(detail as never);
    const utils = renderWithProviders(<SignatureBlocks />);
    fireEvent.click(await screen.findByRole('button', { name: '5' }));
    fireEvent.click(await screen.findByTestId('maintenance-dialog-edit'));
    await waitFor(() =>
      expect(optionTexts(select(utils.container, 'block-regdist'))).toContain('RKB - Kootenay-Boundary'),
    );
    return utils;
  };

  it('keeps a held region (the roll-up offers regions) and saves its number', async () => {
    const { container } = await edit(block(1904, 'Kootenay-Boundary Natural Resource Region'));
    expect(select(container, 'block-regdist').value).toBe('RKB');
    apiMock.signatureBlocks.updateSignatureBlock.mockResolvedValue(block(1904, 'Kootenay-Boundary') as never);
    save();
    await waitFor(() => expect(apiMock.signatureBlocks.updateSignatureBlock).toHaveBeenCalled());
    expect(apiMock.signatureBlocks.updateSignatureBlock.mock.calls[0][1]).toMatchObject({ orgUnitNo: 1904 });
  });

  it('shows an obsolete org unit by name as no longer available and refuses it until a current one is chosen', async () => {
    const { container } = await edit(block(17, 'OBSOLETE - Clearwater Forest District (DHW)'));
    const field = select(container, 'block-regdist');
    expect(field.value).toBe('17');
    expect(field.selectedOptions[0].textContent).toBe(
      'Clearwater Forest District (DHW) (no longer available)',
    );
    expect(optionTexts(field)[0]).toBe('Select…');

    save();
    expect(
      (await screen.findAllByText('Reg / Dist is no longer available. Choose a current region or district.'))
        .length,
    ).toBeGreaterThan(0);
    expect(apiMock.signatureBlocks.updateSignatureBlock).not.toHaveBeenCalled();

    set(container, 'block-regdist', 'DCK');
    apiMock.signatureBlocks.updateSignatureBlock.mockResolvedValue(block(43, 'Chilliwack') as never);
    save();
    await waitFor(() => expect(apiMock.signatureBlocks.updateSignatureBlock).toHaveBeenCalled());
    expect(apiMock.signatureBlocks.updateSignatureBlock.mock.calls[0][1]).toMatchObject({ orgUnitNo: 43 });
  });

  it('labels the list filter "All"', async () => {
    const { container } = renderWithProviders(<SignatureBlocks />);
    await waitFor(() => expect(optionTexts(select(container, 'signature-block-filter'))[0]).toBe('All'));
  });
});

describe('Exam / Upgrades and Appointment Types — placeholders', () => {
  it('offers "Select…" for the Type and Licence Accredit? on create', async () => {
    const { container } = renderWithProviders(<ExamUpgrades />);
    fireEvent.click(await screen.findByRole('button', { name: /^Add Exam \/ Upgrade$/i }));
    await waitFor(() =>
      expect(optionTexts(select(container, 'exam-upgrade-type'))).toEqual(['Select…', 'Exam']),
    );
    expect(optionTexts(select(container, 'exam-upgrade-licence-accredit'))).toEqual(['Select…', 'Yes', 'No']);
  });

  it('offers "Select…" for Acting?', async () => {
    const { container } = renderWithProviders(<AppointmentTypes />);
    fireEvent.click(await screen.findByRole('button', { name: /^Add Appointment Type$/i }));
    await waitFor(() => expect(select(container, 'appointment-acting')).not.toBeNull());
    expect(optionTexts(select(container, 'appointment-acting'))).toEqual(['Select…', 'Yes', 'No']);
  });
});

describe('Templates — validateTemplateForm', () => {
  const types = [{ value: 'MSD', text: 'Mark Site Designation' }];
  const districts = [{ value: '1826', text: 'DCC - Cariboo-Chilcotin' }];
  const values = { scaleAuthTemplateName: 'T', scaleConditionClassCode: 'MSD', orgUnitNo: '1826' };

  it('passes current values', () => {
    expect(validateTemplateForm(values, 'create', types, districts)).toEqual({});
  });

  it('refuses an obsolete district on create and edit, and a retired Type on create only', () => {
    const retired = { ...values, scaleConditionClassCode: 'OLD', orgUnitNo: '1830' };
    expect(validateTemplateForm(retired, 'create', types, districts)).toEqual({
      scaleConditionClassCode: 'Type is no longer available. Choose a current type.',
      orgUnitNo: 'Reg / Dist is no longer available. Choose a current district.',
    });
    expect(validateTemplateForm(retired, 'edit', types, districts)).toEqual({
      orgUnitNo: 'Reg / Dist is no longer available. Choose a current district.',
    });
  });

  it('skips the currency check while the lists load', () => {
    expect(validateTemplateForm({ ...values, orgUnitNo: '1830' }, 'create', undefined, undefined)).toEqual(
      {},
    );
  });
});
