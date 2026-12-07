import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { RegionDistrictLov } from '@/services/lov.service';

import DistrictSelect from './index';

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: vi.fn().mockResolvedValue('token') }),
}));

const lov = vi.hoisted(() => ({ data: [] as RegionDistrictLov[], isLoading: false }));
vi.mock('@/hooks/useLovOptions', () => ({
  useLovOptions: () => ({ data: lov.data, isLoading: lov.isLoading, error: null }),
}));

const texts = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('option')).map((o) => (o.textContent ?? '').trim());

describe('DistrictSelect', () => {
  lov.data = [
    { code: '43', description: 'DCK - Chilliwack' },
    { code: '1826', description: 'DCC - Cariboo-Chilcotin' },
  ];

  it('uses "Select…" in forms and the filter\'s "Any district" when passed', () => {
    const { container, rerender } = render(<DistrictSelect value="" onChange={vi.fn()} />);
    expect(texts(container)[0]).toBe('Select…');
    rerender(<DistrictSelect value="" onChange={vi.fn()} placeholder="Any district" />);
    expect(texts(container)[0]).toBe('Any district');
  });

  it('shows a retired org unit by its name, without ORG_UNIT\'s "OBSOLETE - " prefix', () => {
    const { container } = render(
      <DistrictSelect
        value="1834"
        onChange={vi.fn()}
        retiredText="OBSOLETE - Southern Interior Forest Region"
      />,
    );
    expect(container.querySelector('select')!.value).toBe('1834');
    expect(texts(container)).toContain('Southern Interior Forest Region (no longer available)');
    expect(screen.getByText('No longer available. Choose a current value.')).toBeTruthy();
  });
});
