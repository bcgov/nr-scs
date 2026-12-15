import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useFieldErrors } from './useFieldErrors';

type Field = 'name' | 'date';

describe('useFieldErrors', () => {
  it('keeps an untouched field quiet, and shows its error once the field is left', () => {
    const { result } = renderHook(() => useFieldErrors<Field>({ name: 'Name is required.' }));

    expect(result.current.shown).toEqual({});

    act(() => result.current.leave('name'));

    expect(result.current.shown).toEqual({ name: 'Name is required.' });
  });

  it('shows every error on Save, and answers whether the form may be sent', () => {
    const { result } = renderHook(() =>
      useFieldErrors<Field>({ name: 'Name is required.', date: 'Date is required.' }),
    );

    let ok = true;
    act(() => {
      ok = result.current.submit();
    });

    expect(ok).toBe(false);
    expect(result.current.submitted).toBe(true);
    expect(result.current.shown).toEqual({ name: 'Name is required.', date: 'Date is required.' });
  });

  it('follows the values live once shown: a corrected field drops its error', () => {
    let errors: Partial<Record<Field, string>> = { name: 'Name is required.' };
    const { result, rerender } = renderHook(() => useFieldErrors<Field>(errors));

    act(() => result.current.leave('name'));
    errors = {};
    rerender();

    expect(result.current.shown).toEqual({});
  });

  it("shows the server's message until that field is changed", () => {
    const { result } = renderHook(() =>
      useFieldErrors<Field>({}, { name: 'A scaler already exists for this client.' }),
    );

    expect(result.current.shown).toEqual({ name: 'A scaler already exists for this client.' });

    act(() => result.current.change('name'));

    expect(result.current.shown).toEqual({});
  });

  it('starts over on reset, and reports when any of a group of fields was left', () => {
    const { result } = renderHook(() => useFieldErrors<Field>({ name: 'Name is required.' }));

    act(() => result.current.leave('date'));
    expect(result.current.anyVisited(['name', 'date'])).toBe(true);

    act(() => result.current.reset());

    expect(result.current.anyVisited(['name', 'date'])).toBe(false);
    expect(result.current.shown).toEqual({});
  });
});
