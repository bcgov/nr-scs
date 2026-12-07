import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';

import type { PageEditBinding, PageEditHandle } from '@/components/core/PageEditActions/usePageEdit';
import type { ScalerAuthorizationDetail } from '@/services/scalerAuthorizations.service';

const mockUpdate = vi.fn();

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: async () => 'tok' }),
}));

// The current districts: 43 only, so a record on 1834 (an obsolete region) is retired.
vi.mock('@/hooks/useCurrentDistricts', () => ({
  REGION_DISTRICT_LOV: 'region-district-lov:no-rollup',
  useCurrentDistricts: () => ({
    options: [{ value: '43', text: 'DCK - Chilliwack' }],
    isLoading: false,
    error: null,
    ready: true,
  }),
}));

vi.mock('@/components/Form/AuthorizationConditionsSection', () => ({ default: () => null }));

vi.mock('@/services/APIs', () => ({
  default: {
    scalerAuthorizations: {
      updateScalerAuthorization: (...args: unknown[]) => mockUpdate(...args),
      searchActiveScaleAuthConditions: vi.fn(),
      getScaleAuthTemplateConditions: vi.fn(),
    },
    scaleSites: { searchScaleSites: vi.fn() },
  },
}));

import ScalerAuthorizationEditForm from './ScalerAuthorizationEditForm';

const record = (overrides: Partial<ScalerAuthorizationDetail> = {}): ScalerAuthorizationDetail =>
  ({
    scalerAuthorizationId: 7,
    scalerLicenceNo: 'LIC001',
    orgUnitNo: 43,
    districtWideInd: 'Y',
    authorizationEffectiveDate: '2026-01-01',
    authorizationExpiryDate: '2026-12-31',
    jobFunctions: ['P'],
    authForestProducts: [],
    scaleSites: [],
    conditions: [],
    letterExists: false,
    ...overrides,
  }) as ScalerAuthorizationDetail;

const renderForm = (detail: ScalerAuthorizationDetail) => {
  const editRef = createRef<PageEditHandle>();
  const binding: PageEditBinding = { editRef, onStatusChange: vi.fn() };
  const onSaved = vi.fn();
  const utils = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ScalerAuthorizationEditForm
          scalerAuthorizationId={7}
          record={detail}
          jobFunctionLovs={[{ code: 'P', description: 'Piece' }]}
          sfpLovs={[]}
          scaler={{ name: 'A Scaler', region: '', district: '' }}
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

describe('ScalerAuthorizationEditForm — selects, asterisks and save validation', () => {
  beforeEach(() => {
    mockUpdate.mockReset();
    mockUpdate.mockResolvedValue({ scalerAuthorizationId: 7 });
  });

  it('draws District Wide? with a "Select…" placeholder and Yes / No', () => {
    const { container } = renderForm(record());
    const options = Array.from(container.querySelector<HTMLSelectElement>('#district-wide')!.options).map(
      (o) => o.textContent?.trim(),
    );
    expect(options).toEqual(['Select…', 'Yes', 'No']);
  });

  it('drops the asterisks of the fields a letter locks (they are not validated then)', () => {
    const open = renderForm(record());
    ['effective-date', 'expiry-date', 'district', 'district-wide'].forEach((id) =>
      expect(hasAsterisk(open.container, id), id).toBe(true),
    );
    open.unmount();

    const locked = renderForm(record({ letterExists: true }));
    ['effective-date', 'expiry-date', 'district', 'district-wide'].forEach((id) =>
      expect(hasAsterisk(locked.container, id), id).toBe(false),
    );
  });

  it('refuses to save a retired Reg / Dist', async () => {
    const { editRef } = renderForm(record({ orgUnitNo: 1834 }));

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
    expect(mockUpdate).toHaveBeenCalledWith(7, expect.objectContaining({ orgUnitNo: 43 }), 'tok');
  });

  it('shows a server job function error under Job Functions', async () => {
    mockUpdate.mockRejectedValue({
      response: {
        data: {
          message: 'Validation failed',
          fieldErrors: [
            {
              field: 'jobFunctions',
              message: 'Job Function C is no longer available. Choose a current job function.',
            },
          ],
        },
      },
    });
    const { editRef } = renderForm(record());

    act(() => editRef.current!.save());

    expect(
      await screen.findByText('Job Function C is no longer available. Choose a current job function.'),
    ).toBeTruthy();
  });
});
