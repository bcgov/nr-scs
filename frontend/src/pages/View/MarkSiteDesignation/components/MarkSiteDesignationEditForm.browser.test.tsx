import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';

import type { PageEditBinding, PageEditHandle } from '@/components/core/PageEditActions/usePageEdit';
import type { MarkSiteDesignationDetail } from '@/services/markSiteDesignation.service';

const mockUpdate = vi.fn();

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: async () => 'tok' }),
}));

// The current districts: 43 only, so the record's 1834 (an obsolete region) is retired.
vi.mock('@/hooks/useCurrentDistricts', () => ({
  REGION_DISTRICT_LOV: 'region-district-lov:no-rollup',
  useCurrentDistricts: () => ({
    options: [{ value: '43', text: 'DCK - Chilliwack' }],
    isLoading: false,
    error: null,
    ready: true,
  }),
}));

// Conditions are not what these tests are about; the section reads permissions and its own LOVs.
vi.mock('@/components/Form/AuthorizationConditionsSection', () => ({ default: () => null }));

vi.mock('@/services/APIs', () => ({
  default: {
    markSiteDesignation: { updateMarkSiteDesignation: (...args: unknown[]) => mockUpdate(...args) },
    scaleSites: { searchScaleSites: vi.fn() },
    scalerAuthorizations: {
      searchActiveScaleAuthConditions: vi.fn(),
      getScaleAuthTemplateConditions: vi.fn(),
    },
  },
}));

import MarkSiteDesignationEditForm from './MarkSiteDesignationEditForm';

const record = (overrides: Partial<MarkSiteDesignationDetail> = {}): MarkSiteDesignationDetail =>
  ({
    haulingMarkAuthorizationId: 5,
    timberMark: 'TM-123',
    effectiveDate: '2026-01-01',
    expiryDate: '2026-12-31',
    orgUnitNo: 43,
    districtWideInd: 'Y',
    scaleSites: [],
    speciesContent: [],
    conditions: [],
    exceptions: [],
    letterExists: false,
    ...overrides,
  }) as MarkSiteDesignationDetail;

const renderForm = (detail: MarkSiteDesignationDetail) => {
  const editRef = createRef<PageEditHandle>();
  const binding: PageEditBinding = { editRef, onStatusChange: vi.fn() };
  const onSaved = vi.fn();
  const utils = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <MarkSiteDesignationEditForm
          record={detail}
          speciesOptions={[{ code: 'FI', description: 'Fir' }]}
          exemptionOptions={[]}
          pageEdit={binding}
          onSaved={onSaved}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...utils, editRef, onSaved };
};

const hasAsterisk = (container: HTMLElement, id: string) =>
  container.querySelector(`label[for="${id}"] .required-asterisk`) !== null;

describe('MarkSiteDesignationEditForm — selects, asterisks and save validation', () => {
  beforeEach(() => {
    mockUpdate.mockReset();
    mockUpdate.mockResolvedValue({});
  });

  it('draws District Wide? and Species with a "Select…" placeholder', () => {
    const { container } = renderForm(record());
    const firstOption = (id: string) =>
      container.querySelector<HTMLSelectElement>(`#${id}`)!.options[0].textContent?.trim();
    expect(firstOption('district-wide')).toBe('Select…');
    expect(firstOption('species-input')).toBe('Select…');
  });

  it('marks the editable required fields while no letter exists', () => {
    const { container } = renderForm(record());
    ['effective-date', 'expiry-date', 'district', 'district-wide'].forEach((id) =>
      expect(hasAsterisk(container, id), id).toBe(true),
    );
  });

  it('once a letter exists, only the Expiry Date carries an asterisk', () => {
    const { container } = renderForm(record({ letterExists: true }));
    expect(hasAsterisk(container, 'expiry-date')).toBe(true);
    ['effective-date', 'district', 'district-wide'].forEach((id) =>
      expect(hasAsterisk(container, id), id).toBe(false),
    );
  });

  it('shows a retired Reg / Dist and refuses to save it', async () => {
    const { container, editRef } = renderForm(record({ orgUnitNo: 1834 }));
    const retired = container.querySelector<HTMLOptionElement>('#district option[value="1834"]')!;
    expect(retired.textContent?.trim()).toBe('1834 (no longer available)');

    act(() => editRef.current!.save());

    expect(
      await screen.findByText('Reg / Dist is no longer available. Choose a current district.'),
    ).toBeTruthy();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('saves with a current district', async () => {
    const { editRef, onSaved } = renderForm(record());

    act(() => editRef.current!.save());

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(mockUpdate).toHaveBeenCalledWith(5, expect.objectContaining({ orgUnitNo: 43 }), 'tok');
  });

  it('shows the server field error under Reg / Dist', async () => {
    mockUpdate.mockRejectedValue({
      response: {
        data: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          fieldErrors: [
            { field: 'orgUnitNo', message: 'Reg / Dist is no longer available. Choose a current district.' },
          ],
        },
      },
    });
    const { editRef } = renderForm(record());

    act(() => editRef.current!.save());

    expect(
      await screen.findByText('Reg / Dist is no longer available. Choose a current district.'),
    ).toBeTruthy();
  });
});

describe('MarkSiteDesignationEditForm — inline validation', () => {
  beforeEach(() => {
    mockUpdate.mockReset();
    mockUpdate.mockResolvedValue({});
  });

  it("shows a field's error once it is left, before any Save, and follows the correction", async () => {
    const { container } = renderForm(record({ orgUnitNo: 1834 }));
    const message = 'Reg / Dist is no longer available. Choose a current district.';
    // Opened on a retired district: quiet until the field is left.
    expect(screen.queryByText(message)).toBeNull();

    fireEvent.focusOut(container.querySelector('#district')!);
    expect(await screen.findByText(message)).toBeTruthy();
    // A field not yet visited stays quiet.
    fireEvent.change(container.querySelector('#estimated-volume')!, { target: { value: 'x' } });
    expect(screen.queryByText('Est. Volume must be an integer.')).toBeNull();

    fireEvent.change(container.querySelector('#district')!, { target: { value: '43' } });
    await waitFor(() => expect(screen.queryByText(message)).toBeNull());
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
