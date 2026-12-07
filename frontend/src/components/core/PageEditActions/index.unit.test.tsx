import { render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import PageEditActions from './index';
import { type PageEditHandle, usePageEdit, usePageEditForm } from './usePageEdit';

describe('PageEditActions', () => {
  it('renders Cancel (secondary) and Save changes (primary) and calls their handlers', async () => {
    const onCancel = vi.fn();
    const onSave = vi.fn();
    render(<PageEditActions onCancel={onCancel} onSave={onSave} saving={false} />);

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(cancel).toHaveClass('cds--btn--secondary');
    expect(save).toHaveClass('cds--btn--primary');

    await userEvent.click(cancel);
    await userEvent.click(save);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('reads "Saving…" and disables both buttons while saving', () => {
    render(<PageEditActions onCancel={vi.fn()} onSave={vi.fn()} saving />);

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
  });

  it('disables only Save changes when the form cannot be saved', () => {
    render(<PageEditActions onCancel={vi.fn()} onSave={vi.fn()} saving={false} canSave={false} />);

    expect(screen.getByRole('button', { name: 'Cancel' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });
});

describe('usePageEdit / usePageEditForm', () => {
  it('runs the form save from the page and reports the form status, idle again once the form closes', () => {
    const page = renderHook(() => usePageEdit());
    expect(page.result.current.saving).toBe(false);
    expect(page.result.current.canSave).toBe(true);

    const formSave = vi.fn();
    const form = renderHook(
      ({ saving, canSave }: { saving: boolean; canSave: boolean }) =>
        usePageEditForm(page.result.current.binding, formSave, saving, canSave),
      { initialProps: { saving: false, canSave: false } },
    );
    expect(page.result.current.canSave).toBe(false);

    act(() => page.result.current.save());
    expect(formSave).toHaveBeenCalledTimes(1);

    form.rerender({ saving: true, canSave: true });
    expect(page.result.current.saving).toBe(true);

    form.unmount();
    expect(page.result.current.saving).toBe(false);
    expect(page.result.current.canSave).toBe(true);
  });

  it('exposes the save through a plain ref for a form rendered on its own', () => {
    const editRef = createRef<PageEditHandle>();
    const onStatusChange = vi.fn();
    const formSave = vi.fn();
    renderHook(() => usePageEditForm({ editRef, onStatusChange }, formSave, false));

    editRef.current?.save();
    expect(formSave).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledWith({ saving: false, canSave: true });
  });
});
