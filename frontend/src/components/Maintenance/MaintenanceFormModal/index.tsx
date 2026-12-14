import { Button, Form, InlineNotification, SkeletonText } from '@carbon/react';
import type { FocusEvent, ReactNode } from 'react';

import AuditFields from '@/components/core/AuditFields';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import { holdFocus } from '@/hooks/useFieldErrors';
import type { AuditDetails } from '@/services/audit.types';
import PermissionGate from '@/components/PermissionGate';
import type { PERMISSION_TYPE } from '@/context/auth/permissions';

export type MaintenanceModalMode = 'create' | 'edit' | 'view' | null;

type MaintenanceFormModalProps = {
  modalMode: MaintenanceModalMode;
  /** Close the modal (already guarded against firing mid-submit by the frame). */
  onClose: () => void;

  /** Per-mode modal headings. */
  headings: { create: string; edit: string; view: string };

  /** In-modal error banner (save/load failures). */
  formMessage?: string | null;

  // --- View mode ---
  renderViewFields: () => ReactNode;
  /**
   * Skeleton the body while the detail record is being fetched — the view, or the edit form when a
   * row's Edit opened the dialog straight into it.
   */
  detailLoading?: boolean;
  /** The record's audit fields, shown under its values in view mode (UC-SYS-005). */
  audit?: AuditDetails | null;
  onEdit: () => void;
  editLabel?: string;
  /**
   * Permission gating the view-mode Edit action. Optional and **opt-in**: a page that passes none keeps
   * the button unconditional. Delete is not offered here: it is a row action on the list
   * (`MaintenanceRowActions`), as nr-cbr's monitoring items table has it.
   */
  editPermission?: PERMISSION_TYPE;
  /** Replace the default view action row entirely. */
  renderViewActions?: () => ReactNode;

  // --- Create / edit mode ---
  renderFormFields: () => ReactNode;
  /**
   * For inline validation (`useMaintenanceCrud`'s `leaveField`): called with a field's key when focus
   * leaves it. A field is marked by a `data-field="<key>"` attribute on the element wrapping it (its
   * grid `Column`); React's `onBlur` bubbles, so one listener on the form covers every input.
   */
  onFieldBlur?: (field: string) => void;
  onSave: () => void;
  /** Restore the form (empty in create mode, the loaded record in edit mode): a ghost "Reset". */
  onReset: () => void;
  /** Cancel the edit form back to view without saving (edit mode); otherwise Cancel closes. */
  onBack?: () => void;
  isSubmitting?: boolean;
  /** The action's label. Defaults to "Add" when creating and "Save" when editing. */
  saveLabel?: string;
  savingLabel?: string;
  /** Replace the default create/edit action row entirely. */
  renderFormActions?: () => ReactNode;

  /** Extra class appended to the modal (e.g. an entity-specific modal class). */
  className?: string;
  /** Overrides the form dialog's own width; leave unset for nr-cbr's form dialog size. */
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /**
   * CSS selectors of floating menus (e.g. Carbon multi-select dropdowns) that
   * must not be treated as "outside" the modal. Passed through to Carbon's Modal.
   */
  selectorsFloatingMenus?: string[];
};

const modalHeading = (
  modalMode: MaintenanceModalMode,
  headings: MaintenanceFormModalProps['headings'],
): string => {
  if (modalMode === 'view') {
    return headings.view;
  }
  return modalMode === 'edit' ? headings.edit : headings.create;
};

/**
 * Gated only where a permission is supplied — `PermissionGate` reads the auth context, so rendering
 * it unconditionally would impose a provider on every caller that has not opted in, and on their
 * tests. `AuditFields` is never permission-gated: it is audit information about a record the caller
 * already reads (it is IdP-gated, IDIR only).
 */
const gated = (permission: PERMISSION_TYPE | undefined, control: ReactNode) =>
  permission ? <PermissionGate permission={permission}>{control}</PermissionGate> : control;

type DefaultViewActionsProps = {
  editPermission?: PERMISSION_TYPE;
  editLabel: string;
  onEdit: () => void;
};

/** View mode's standard action row: Edit. */
const DefaultViewActions = ({ editPermission, editLabel, onEdit }: DefaultViewActionsProps) => (
  <DialogActions>
    {gated(
      editPermission,
      <Button kind="primary" size="md" type="button" data-testid="maintenance-dialog-edit" onClick={onEdit}>
        {editLabel}
      </Button>,
    )}
  </DialogActions>
);

type DefaultFormActionsProps = {
  actionLabel: string;
  savingLabel: string;
  isSubmitting: boolean;
  onReset: () => void;
  onCancel: () => void;
  onSave: () => void;
};

/** Create / edit mode's standard action row: Reset (ghost), Cancel, then Add / Save. */
const DefaultFormActions = ({
  actionLabel,
  savingLabel,
  isSubmitting,
  onReset,
  onCancel,
  onSave,
}: DefaultFormActionsProps) => (
  <DialogActions>
    <Button kind="ghost" size="md" type="button" onClick={onReset} disabled={isSubmitting}>
      Reset
    </Button>
    <Button
      kind="tertiary"
      size="md"
      type="button"
      onMouseDown={holdFocus}
      onClick={onCancel}
      disabled={isSubmitting}
    >
      Cancel
    </Button>
    <Button
      kind="primary"
      size="md"
      type="button"
      onMouseDown={holdFocus}
      onClick={onSave}
      disabled={isSubmitting}
    >
      {isSubmitting ? savingLabel : actionLabel}
    </Button>
  </DialogActions>
);

type ViewBodyProps = {
  errorBanner: ReactNode;
  detailLoading: boolean;
  renderViewFields: () => ReactNode;
  audit?: AuditDetails | null;
  viewActions: ReactNode;
};

const ViewBody = ({ errorBanner, detailLoading, renderViewFields, audit, viewActions }: ViewBodyProps) => (
  <div>
    {errorBanner}
    {detailLoading ? <SkeletonText paragraph lineCount={4} /> : renderViewFields()}
    {/* Who created and last changed it (UC-SYS-005), under the record's own values. */}
    {detailLoading ? null : <AuditFields audit={audit} layout="standalone" />}
    {detailLoading ? null : viewActions}
  </div>
);

type FormBodyProps = {
  errorBanner: ReactNode;
  detailLoading: boolean;
  isSubmitting: boolean;
  renderFormFields: () => ReactNode;
  formActions: ReactNode;
  onFieldBlur?: (field: string) => void;
};

/** The key of the field (`data-field`) that focus is leaving, if the blurred element sits in one. */
const blurredField = (event: FocusEvent<HTMLElement>): string | null =>
  event.target instanceof Element
    ? (event.target.closest('[data-field]')?.getAttribute('data-field') ?? null)
    : null;

const FormBody = ({
  errorBanner,
  detailLoading,
  isSubmitting,
  renderFormFields,
  formActions,
  onFieldBlur,
}: FormBodyProps) => (
  <Form
    className={`scs__form${isSubmitting ? ' scs__submitting' : ''}`}
    onSubmit={(e) => e.preventDefault()}
    onBlur={(event: FocusEvent<HTMLElement>) => {
      const field = onFieldBlur ? blurredField(event) : null;
      if (field) {
        onFieldBlur?.(field);
      }
    }}
  >
    {errorBanner}
    {detailLoading ? (
      <SkeletonText paragraph lineCount={4} />
    ) : (
      <>
        {renderFormFields()}
        {formActions}
      </>
    )}
  </Form>
);

/**
 * Shared dialog for the maintenance create / view / edit flow, drawn as nr-cbr's form dialog
 * ({@link Dialog}).
 *
 * Owns everything identical across the maintenance dialogs — the per-mode heading, the error notice at
 * the top, the view-vs-form branch, and the standard actions bottom-right (view: Edit, with the
 * record's `AuditFields` under its values; create/edit: Reset (ghost), Cancel, then Add / Save). The
 * dialog closes from its X. The per-entity field layouts come in through the `renderViewFields` /
 * `renderFormFields` slots, and outliers can replace the action rows via `renderViewActions` /
 * `renderFormActions`.
 */
const MaintenanceFormModal = ({
  modalMode,
  onClose,
  headings,
  formMessage,
  renderViewFields,
  detailLoading = false,
  audit,
  onEdit,
  editLabel = 'Edit',
  editPermission,
  renderViewActions,
  renderFormFields,
  onFieldBlur,
  onSave,
  onReset,
  onBack,
  isSubmitting = false,
  saveLabel,
  savingLabel = 'Saving…',
  renderFormActions,
  className,
  size,
  selectorsFloatingMenus,
}: MaintenanceFormModalProps) => {
  const isOpen = modalMode !== null;
  const isView = modalMode === 'view';
  const isEdit = modalMode === 'edit';
  const isForm = modalMode === 'create' || modalMode === 'edit';

  const heading = modalHeading(modalMode, headings);

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  const errorBanner = formMessage ? (
    <InlineNotification kind="error" lowContrast hideCloseButton title="Error" subtitle={formMessage} />
  ) : null;

  const viewActions = renderViewActions ? (
    renderViewActions()
  ) : (
    <DefaultViewActions editPermission={editPermission} editLabel={editLabel} onEdit={onEdit} />
  );

  const formActions = renderFormActions ? (
    renderFormActions()
  ) : (
    <DefaultFormActions
      actionLabel={saveLabel ?? (isEdit ? 'Save' : 'Add')}
      savingLabel={savingLabel}
      isSubmitting={isSubmitting}
      onReset={onReset}
      onCancel={isEdit && onBack ? onBack : handleClose}
      onSave={onSave}
    />
  );

  return (
    <Dialog
      open={isOpen}
      heading={heading}
      variant="form"
      data-testid="maintenance-dialog"
      className={className}
      size={size}
      onRequestClose={handleClose}
      selectorsFloatingMenus={selectorsFloatingMenus}
    >
      {isView ? (
        <ViewBody
          errorBanner={errorBanner}
          detailLoading={detailLoading}
          renderViewFields={renderViewFields}
          audit={audit}
          viewActions={viewActions}
        />
      ) : null}

      {isForm ? (
        <FormBody
          errorBanner={errorBanner}
          detailLoading={detailLoading}
          isSubmitting={isSubmitting}
          renderFormFields={renderFormFields}
          formActions={formActions}
          onFieldBlur={onFieldBlur}
        />
      ) : null}
    </Dialog>
  );
};

export default MaintenanceFormModal;
