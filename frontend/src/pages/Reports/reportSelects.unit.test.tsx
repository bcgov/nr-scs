import { fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';
import LetterOptionsPage from '@/pages/Letters/components/LetterOptionsPage';

import MarkSiteDesignation from './MarkSiteDesignation';
import ScaleSiteRegister from './ScaleSiteRegister';
import ScalerRegister from './ScalerRegister';

/**
 * Report criteria are filters: a blank means "no filter", so it reads "All", never "Select…"; status
 * selects whose "All" is a value of its own render no blank at all. Required criteria carry the
 * asterisk exactly while they are required.
 */

const select = (container: HTMLElement, id: string) => container.querySelector(`#${id}`) as HTMLSelectElement;
const optionTexts = (el: HTMLSelectElement) => Array.from(el.options).map((o) => o.textContent);
const labelOf = (container: HTMLElement, id: string) =>
  container.querySelector(`label[for="${id}"]`)?.textContent;

beforeEach(() => {
  resetApiMock();
});

describe('report criteria wording', () => {
  it('Scaler Register: Reg / Dist reads "All"; the status filters have no blank option', async () => {
    const { container } = renderWithProviders(<ScalerRegister />);
    await waitFor(() => expect(select(container, 'reg-dist')).not.toBeNull());
    expect(optionTexts(select(container, 'reg-dist'))[0]).toBe('All');
    expect(optionTexts(select(container, 'licence-status'))).toEqual([
      'All',
      'Cancelled',
      'Expired',
      'Suspended',
      'Valid',
    ]);
    expect(optionTexts(select(container, 'auth-status'))).toEqual(['All', 'Cancelled', 'Expired', 'Valid']);
    expect(optionTexts(select(container, 'appointment-status'))).toEqual([
      'All',
      'Cancelled',
      'Expired',
      'Valid',
    ]);
    expect(optionTexts(select(container, 'primary-sort'))).toEqual(['Scaler Last Name', 'License #']);
    expect(optionTexts(select(container, 'secondary-sort'))[0]).toBe('None');
  });

  it('Scale Site Register: the Scale Type filter reads "All"', async () => {
    apiMock.lov.getStaticLov.mockResolvedValue([
      { tableKey: 'SCALE_METHOD_TYPE_CODE', code: 'W', description: 'Weight Scale' },
    ] as never);
    const { container } = renderWithProviders(<ScaleSiteRegister />);
    await waitFor(() =>
      expect(optionTexts(select(container, 'scale-type'))).toEqual(['All', 'Weight Scale']),
    );
    expect(optionTexts(select(container, 'authorization-status'))[0]).toBe('All');
  });

  it('Mark Site Designation: filters read "All", and each date window asks for its other half once one is set', async () => {
    const { container } = renderWithProviders(<MarkSiteDesignation />);
    await waitFor(() => expect(select(container, 'mark-exceptions')).not.toBeNull());
    expect(optionTexts(select(container, 'mark-exceptions'))[0]).toBe('All');
    expect(optionTexts(select(container, 'mark-or-site'))).toEqual(['Mark', 'Site']);

    expect(labelOf(container, 'effective-to')).toBe('Effective Date (To)');
    fireEvent.change(container.querySelector('#effective-from')!, { target: { value: '2026-01-01' } });
    expect(labelOf(container, 'effective-to')).toBe('Effective Date (To)*');
    expect(labelOf(container, 'effective-from')).toBe('Effective Date (From)');

    fireEvent.change(container.querySelector('#expiry-to')!, { target: { value: '2026-12-31' } });
    expect(labelOf(container, 'expiry-from')).toBe('Expiry Date (From)*');
  });
});

describe('letter signature', () => {
  const renderLetter = (allowEmptySignatory: boolean) =>
    renderWithProviders(
      <LetterOptionsPage
        title="Letter"
        reportBaseName="R001"
        letterId={5}
        onBack={vi.fn()}
        createLetter={vi.fn()}
        allowEmptySignatory={allowEmptySignatory}
      />,
    );

  it('is required (asterisk, "Select…") on a letter that must be signed', async () => {
    const { container } = renderLetter(false);
    await waitFor(() => expect(select(container, 'signature-blocks-select')).not.toBeNull());
    expect(labelOf(container, 'signature-blocks-select')).toBe('Select Letter Signature*');
    expect(optionTexts(select(container, 'signature-blocks-select'))[0]).toBe('Select…');
    expect(optionTexts(select(container, 'reg-dist'))[0]).toBe('All');
  });

  it('is optional (no asterisk, "None") on the advisory letter', async () => {
    const { container } = renderLetter(true);
    await waitFor(() => expect(select(container, 'signature-blocks-select')).not.toBeNull());
    expect(labelOf(container, 'signature-blocks-select')).toBe('Select Letter Signature');
    expect(optionTexts(select(container, 'signature-blocks-select'))[0]).toBe('None');
  });
});
