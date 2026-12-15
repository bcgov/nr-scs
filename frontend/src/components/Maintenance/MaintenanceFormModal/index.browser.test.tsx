import { fireEvent, render, screen } from '@testing-library/react';
import { type ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '../../../config/tests/setup-env';
import type { AuthContextType } from '../../../context/auth/AuthContext';
import * as authModule from '../../../context/auth/useAuth';

import MaintenanceFormModal from './index';

// AuditFields (rendered in view mode) calls useAuth; stub it so the modal mounts.
vi.mock('@/context/auth/useAuth', () => ({ useAuth: vi.fn() }));

type Props = ComponentProps<typeof MaintenanceFormModal>;

const onClose = vi.fn();
const onEdit = vi.fn();
const onSave = vi.fn();
const onReset = vi.fn();
const onBack = vi.fn();

const baseProps = (): Props => ({
  modalMode: 'view',
  onClose,
  headings: { create: 'Create Heading', edit: 'Edit Heading', view: 'View Heading' },
  renderViewFields: () => <div>VIEW FIELDS</div>,
  renderFormFields: () => <div>FORM FIELDS</div>,
  onEdit,
  onSave,
  onReset,
});

const renderModal = (overrides: Partial<Props> = {}) =>
  render(<MaintenanceFormModal {...baseProps()} {...overrides} />);

const modalEl = (container: HTMLElement) => container.querySelector('.cds--modal');

describe('MaintenanceFormModal', () => {
  beforeEach(() => {
    [onClose, onEdit, onSave, onReset, onBack].forEach((m) => m.mockReset());
    vi.mocked(authModule.useAuth).mockReturnValue({
      user: undefined,
      isLoggedIn: true,
      isLoading: false,
      login: vi.fn(),
      logout: vi.fn(),
      userToken: vi.fn().mockResolvedValue('token'),
    } as AuthContextType);
  });

  it('is closed (not visible) when modalMode is null', () => {
    const { container } = renderModal({ modalMode: null });
    expect(modalEl(container)).not.toHaveClass('is-visible');
    // Neither body slot is rendered when there is no mode.
    expect(screen.queryByText('VIEW FIELDS')).toBeNull();
    expect(screen.queryByText('FORM FIELDS')).toBeNull();
  });

  it('shows the per-mode heading', () => {
    const { rerender } = renderModal({ modalMode: 'view' });
    expect(screen.getByText('View Heading')).toBeVisible();
    rerender(<MaintenanceFormModal {...baseProps()} modalMode="create" />);
    expect(screen.getByText('Create Heading')).toBeVisible();
    rerender(<MaintenanceFormModal {...baseProps()} modalMode="edit" />);
    expect(screen.getByText('Edit Heading')).toBeVisible();
  });

  it('renders view fields with Edit only, and wires it', () => {
    renderModal({ modalMode: 'view' });
    expect(screen.getByText('VIEW FIELDS')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    // Delete is a row action on the list, never offered in the record's dialog.
    expect(screen.queryByText('Delete')).toBeNull();
    expect(screen.queryByTestId('maintenance-dialog-delete')).toBeNull();
  });

  it('shows a skeleton (not the view fields) while the detail is loading', () => {
    renderModal({ modalMode: 'view', detailLoading: true });
    expect(screen.queryByText('VIEW FIELDS')).toBeNull();
    // View actions are suppressed while loading.
    expect(screen.queryByTestId('maintenance-dialog-edit')).toBeNull();
  });

  it('skeletons the edit form while a row Edit is still loading its record', () => {
    renderModal({ modalMode: 'edit', detailLoading: true });
    expect(screen.queryByText('FORM FIELDS')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save$/ })).toBeNull();
  });

  it('renders the error banner when formMessage is set', () => {
    renderModal({ modalMode: 'create', formMessage: 'Could not save record.' });
    expect(screen.getByText('Could not save record.')).toBeVisible();
  });

  it('renders form fields with Reset, Cancel and Add in create mode and wires handlers', () => {
    renderModal({ modalMode: 'create', onBack });
    expect(screen.getByText('FORM FIELDS')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /^Reset$/ }));
    expect(onReset).toHaveBeenCalledTimes(1);
    // Cancel closes a create form; it never goes "back" to a view there is none of.
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('labels the edit action Save, and Cancel returns to the view when onBack is provided', () => {
    renderModal({ modalMode: 'edit', onBack });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/ }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('disables the actions and swaps the Save label while submitting', () => {
    renderModal({ modalMode: 'edit', onBack, isSubmitting: true });
    expect(screen.getByRole('button', { name: /^Saving…$/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Reset$/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Cancel$/ })).toBeDisabled();
  });

  it('does not close while submitting, but does when idle', () => {
    const { container, rerender } = renderModal({ modalMode: 'view', isSubmitting: true });
    fireEvent.click(container.querySelector('.cds--modal-close')!);
    expect(onClose).not.toHaveBeenCalled();

    rerender(<MaintenanceFormModal {...baseProps()} modalMode="view" isSubmitting={false} />);
    fireEvent.click(container.querySelector('.cds--modal-close')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reports the field focus leaves through onFieldBlur, keyed by its data-field', () => {
    const onFieldBlur = vi.fn();
    renderModal({
      modalMode: 'create',
      onFieldBlur,
      renderFormFields: () => (
        <div data-field="name">
          <input aria-label="Name" />
        </div>
      ),
    });

    fireEvent.focusOut(screen.getByLabelText('Name'));

    expect(onFieldBlur).toHaveBeenCalledWith('name');
  });
});

