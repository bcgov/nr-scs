import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import '@/config/tests/setup-env';

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: async () => 'tok' }),
}));

vi.mock('@/hooks/useCurrentDistricts', () => ({
  REGION_DISTRICT_LOV: 'region-district-lov:no-rollup',
  useCurrentDistricts: () => ({
    options: [{ value: '43', text: 'DCK - Chilliwack' }],
    isLoading: false,
    error: null,
    ready: true,
  }),
}));

import ScaleSiteForm from './index';
import { createEmptyScaleSiteFormValues, type ScaleSiteFormValues } from './logic';

const siteTypeOptions = [
  { code: 'WT', description: 'Weight' },
  { code: 'PC', description: 'Piece' },
];

const renderForm = (
  overrides: Partial<ScaleSiteFormValues> = {},
  props: { isLoadingSiteTypes?: boolean } = {},
) => {
  const onChange = vi.fn();
  const onFieldBlur = vi.fn();
  const utils = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ScaleSiteForm
        mode="edit"
        inline
        values={{ ...createEmptyScaleSiteFormValues(), regDist: '43', primarySiteType: 'WT', ...overrides }}
        onChange={onChange}
        errors={{}}
        onFieldBlur={onFieldBlur}
        isSubmitting={false}
        formError={null}
        loadError={null}
        onSave={vi.fn()}
        siteTypeOptions={siteTypeOptions}
        isLoadingSiteTypes={props.isLoadingSiteTypes ?? false}
        regDistRetiredText="OBSOLETE - Southern Interior Forest Region"
      />
    </QueryClientProvider>,
  );
  return { ...utils, onChange, onFieldBlur };
};

const optionTexts = (select: HTMLSelectElement) =>
  Array.from(select.options).map((o) => (o.textContent ?? '').trim());

describe('ScaleSiteForm — coded selects', () => {
  it('draws the site type selects with a "Select…" placeholder and an asterisk on Primary only', () => {
    const { container } = renderForm();
    const primary = container.querySelector<HTMLSelectElement>('#site-type-primary')!;
    const secondary = container.querySelector<HTMLSelectElement>('#site-type-secondary')!;
    expect(optionTexts(primary)).toEqual(['Select…', 'Weight', 'Piece']);
    expect(optionTexts(secondary)[0]).toBe('Select…');
    expect(container.querySelector('label[for="site-type-primary"] .required-asterisk')).not.toBeNull();
    expect(container.querySelector('label[for="site-type-secondary"] .required-asterisk')).toBeNull();
  });

  it('shows a retired site type and Reg / Dist as "(no longer available)", disabled', () => {
    const { container } = renderForm({ regDist: '1834', secondarySiteType: 'XX' });
    const secondary = container.querySelector<HTMLSelectElement>('#site-type-secondary')!;
    expect(secondary.value).toBe('XX');
    const retired = secondary.querySelector<HTMLOptionElement>('option[value="XX"]')!;
    expect(retired.textContent?.trim()).toBe('XX (no longer available)');
    expect(retired.disabled).toBe(true);

    const district = container.querySelector<HTMLSelectElement>('#reg-dist')!;
    expect(district.querySelector('option[value="1834"]')?.textContent?.trim()).toBe(
      'Southern Interior Forest Region (no longer available)',
    );
  });

  it('does not mark a site type retired while the list is loading', () => {
    const { container } = renderForm({ primarySiteType: 'XX' }, { isLoadingSiteTypes: true });
    const option = container.querySelector<HTMLOptionElement>('#site-type-primary option[value="XX"]')!;
    expect(option.textContent?.trim()).toBe('XX');
    expect(option.disabled).toBe(false);
  });

  it('passes the chosen site type code to onChange', () => {
    const { container, onChange } = renderForm();
    fireEvent.change(container.querySelector('#site-type-tertiary')!, { target: { value: 'PC' } });
    expect(onChange).toHaveBeenCalledWith('tertiarySiteType', 'PC');
  });

  it('reports a site type select it leaves, and the site types group with it', () => {
    const { container, onFieldBlur } = renderForm();
    fireEvent.focusOut(container.querySelector('#site-type-secondary')!);
    expect(onFieldBlur).toHaveBeenCalledWith('secondarySiteType');
    expect(onFieldBlur).toHaveBeenCalledWith('siteTypes');
  });
});
