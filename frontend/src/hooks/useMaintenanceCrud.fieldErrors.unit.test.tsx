import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { testAuthContext, testUser } from '@/config/tests/renderWithProviders';
import { AuthContext } from '@/context/auth/AuthContext';

import { useMaintenanceCrud, type MaintenanceCrudConfig } from './useMaintenanceCrud';

type Form = { name: string; orgUnitNo: string; regDist: string };

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthContext.Provider value={testAuthContext(testUser([]))}>{children}</AuthContext.Provider>
);

/** The 400 a FieldValidationException returns (ReferenceDataValidator). */
const validationError = (fieldErrors: { field: string; message: string }[]) =>
  Object.assign(new Error('Request failed with status code 400'), {
    response: {
      status: 400,
      data: { code: 'VALIDATION_ERROR', message: 'Validation failed for one or more fields.', fieldErrors },
    },
  });

const setup = async (create: MaintenanceCrudConfig<Form, Form, Form, Form, Form>['create'], extra = {}) => {
  const config: MaintenanceCrudConfig<Form, Form, Form, Form, Form> = {
    search: vi.fn().mockResolvedValue([]),
    create,
    update: vi.fn(),
    remove: vi.fn(),
    emptyForm: { name: '', orgUnitNo: '', regDist: '' },
    applyToForm: (entity) => entity,
    buildCreatePayload: (form) => form,
    buildUpdatePayload: (form) => form,
    validate: () => ({}),
    fetchDetailOnView: false,
    ...extra,
  };
  const hook = renderHook(() => useMaintenanceCrud(config), { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  act(() => hook.result.current.openCreate());
  await act(async () => {
    await hook.result.current.onSave();
  });
  return hook;
};

describe('useMaintenanceCrud — server field errors', () => {
  it('shows a field error under the form key of the same name, with no banner', async () => {
    const hook = await setup(
      vi
        .fn()
        .mockRejectedValue(
          validationError([
            { field: 'orgUnitNo', message: 'Reg / Dist is no longer available. Choose a current district.' },
          ]),
        ),
    );

    expect(hook.result.current.formErrors).toEqual({
      orgUnitNo: 'Reg / Dist is no longer available. Choose a current district.',
    });
    expect(hook.result.current.formMessage).toBeNull();
    expect(hook.result.current.modalMode).toBe('create');
  });

  it('maps a differently named server field through serverFieldMap, and banners one with no input', async () => {
    const hook = await setup(
      vi.fn().mockRejectedValue(
        validationError([
          { field: 'orgUnitCode', message: 'Reg / Dist is required.' },
          { field: 'somethingElse', message: 'Something else is wrong.' },
        ]),
      ),
      { serverFieldMap: { orgUnitCode: 'regDist' } },
    );

    expect(hook.result.current.formErrors).toEqual({ regDist: 'Reg / Dist is required.' });
    expect(hook.result.current.formMessage).toBe('Something else is wrong.');
  });

  it('keeps the banner for an error with no field errors', async () => {
    const hook = await setup(vi.fn().mockRejectedValue(new Error('Server unavailable')), {
      messages: { save: 'Could not save.' },
    });

    expect(hook.result.current.formErrors).toEqual({});
    expect(hook.result.current.formMessage).toBe('Server unavailable');
  });

  it('shows a server field error until that field is changed', async () => {
    const hook = await setup(
      vi.fn().mockRejectedValue(validationError([{ field: 'orgUnitNo', message: 'Reg / Dist is not current.' }])),
    );
    expect(hook.result.current.formErrors).toEqual({ orgUnitNo: 'Reg / Dist is not current.' });

    act(() => hook.result.current.updateForm({ name: 'Other' }));
    expect(hook.result.current.formErrors).toEqual({ orgUnitNo: 'Reg / Dist is not current.' });

    act(() => hook.result.current.updateForm({ orgUnitNo: '1234' }));
    expect(hook.result.current.formErrors).toEqual({});
  });
});
