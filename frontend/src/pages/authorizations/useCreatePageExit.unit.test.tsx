import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { useCreatePageExit } from './useCreatePageExit';

const at = (state: unknown, fallback?: string) =>
  renderHook(() => useCreatePageExit({ noHistoryFallback: fallback }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[{ pathname: '/scaler-authorizations/create', state }]}>
        {children}
      </MemoryRouter>
    ),
  }).result.current;

const trail = [
  { name: 'Queries' },
  { name: 'Scaler Search', path: '/scalers' },
  { name: 'Scaler 0001', path: '/scalers/view/0001?tab=authorizations' },
];

beforeEach(() => navigate.mockClear());

describe('useCreatePageExit', () => {
  it('opens the new record with the trail the page was reached with, so it leads back to the record', () => {
    at({ trail }).goToCreated('/scaler-authorizations/view/9');

    expect(navigate).toHaveBeenCalledWith('/scaler-authorizations/view/9', { state: { trail } });
  });

  it('opens the new record plainly when the page was reached from the Create menu', () => {
    at(null).goToCreated('/scaler-authorizations/view/9');

    expect(navigate).toHaveBeenCalledWith('/scaler-authorizations/view/9');
  });

  it('cancels to the caller’s backTo, else back through history', () => {
    at({ backTo: '/scalers/view/0001' }).onCancel();
    expect(navigate).toHaveBeenLastCalledWith('/scalers/view/0001');

    const length = vi.spyOn(globalThis.history, 'length', 'get').mockReturnValue(3);
    at({ trail }).onCancel();
    expect(navigate).toHaveBeenLastCalledWith(-1);
    length.mockRestore();
  });

  it('cancels to the fallback only when there is no history to go back to', () => {
    const length = vi.spyOn(globalThis.history, 'length', 'get').mockReturnValue(1);
    at(null, '/dashboard').onCancel();
    expect(navigate).toHaveBeenLastCalledWith('/dashboard');

    at(null).onCancel();
    expect(navigate).toHaveBeenLastCalledWith(-1);
    length.mockRestore();
  });
});
