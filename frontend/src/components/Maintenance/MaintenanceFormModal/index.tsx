import { Button, Form, InlineNotification, SkeletonText } from '@carbon/react';
import type { ReactNode } from 'react';

import AuditFields from '@/components/core/AuditFields';
import Dialog, { DialogActions } from '@/components/core/Dialog';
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
  /** Skeleton the view body while the detail record is being fetched. */
  detailLoading?: boolean;
  /** The record's audit fields, shown under its values in view mode (UC-SYS-005). */
  audit?: AuditDetails | null;
  onEdit: () => void;
  onDelete: () => void;
  editLabel?: string;
  /**
   * Permissions gating the view-mode Edit and Delete actions. Optional and **opt-in**: a page that
   * passes neither keeps both buttons unconditional, which is correct while only `SCS_SYS_ADMIN` can
   * open it (§J is `-` for every other column). Pass them once a role reaches the page holding the
   * read but not the write — see `Maintenance/Questions`, the first such page.
   */
  editPermission?: PERMISSION_TYPE;
  deletePermission?: PERMISSION_TYPE;
  /**
   * Warning shown in view mode instead of the delete action when the record has
   * dependent children and cannot be deleted (Conditions, ValidLicenceAttributes).
   */
  deleteBlockedMessage?: string | null;
  /** Replace the default view action row entirely. */
  renderViewActions?: () => ReactNode;

  // --- Create / edit mode ---
  renderFormFields: () => ReactNode;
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

/**
 * Shared dialog for the maintenance create / view / edit flow, drawn as nr-cbr's form dialog
 * ({@link Dialog}).
 *
 * Owns everything identical across the maintenance dialogs — the per-mode heading, the error notice at
 * the top, the view-vs-form branch, and the standard actions bottom-right (view: Delete + Edit, with the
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
  onDelete,
  editLabel = 'Edit',
  editPermission,
  deletePermission,
  deleteBlockedMessage,
  renderViewActions,
  renderFormFields,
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

  const heading = isView ? headings.view : isEdit ? headings.edit : headings.create;
  const actionLabel = saveLabel ?? (isEdit ? 'Save' : 'Add');

  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  const errorBanner = formMessage ? (
    <InlineNotification kind="error" lowContrast hideCloseButton title="Error" subtitle={formMessage} />
  ) : null;

  /**
   * Gated only where a permission is supplied — `PermissionGate` reads the auth context, so rendering
   * it unconditionally would impose a provider on every caller that has not opted in, and on their
   * tests. `AuditFields` is never permission-gated: it is audit information about a record the caller
   * already reads (it is IdP-gated, IDIR only).
   */
  const gated = (permission: PERMISSION_TYPE | undefined, control: ReactNode) =>
    permission ? <PermissionGate permission={permission}>{control}</PermissionGate> : control;

  const viewActions = renderViewActions ? (
    renderViewActions()
  ) : (
    <DialogActions>
      {!deleteBlockedMessage &&
        gated(
          deletePermission,
          <Button
            kind="danger"
            size="md"
            type="button"
            data-testid="maintenance-dialog-delete"
            onClick={onDelete}
          >
            Delete
          </Button>,
        )}
      {gated(
        editPermission,
        <Button kind="primary" size="md" type="button" data-testid="maintenance-dialog-edit" onClick={onEdit}>
          {editLabel}
        </Button>,
      )}
    </DialogActions>
  );

  const formActions = renderFormActions ? (
    renderFormActions()
  ) : (
    <DialogActions>
      <Button kind="ghost" size="md" type="button" onClick={onReset} disabled={isSubmitting}>
        Reset
      </Button>
      <Button
        kind="tertiary"
        size="md"
        type="button"
        onClick={isEdit && onBack ? onBack : handleClose}
        disabled={isSubmitting}
      >
        Cancel
      </Button>
      <Button kind="primary" size="md" type="button" onClick={onSave} disabled={isSubmitting}>
        {isSubmitting ? savingLabel : actionLabel}
      </Button>
    </DialogActions>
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
        <div>
          {errorBanner}
          {deleteBlockedMessage ? (
            <InlineNotification
              kind="warning"
              lowContrast
              hideCloseButton
              title="Cannot delete"
              subtitle={deleteBlockedMessage}
            />
          ) : null}
          {detailLoading ? <SkeletonText paragraph lineCount={4} /> : renderViewFields()}
          {/* Who created and last changed it (UC-SYS-005), under the record's own values. */}
          {!detailLoading ? <AuditFields audit={audit} layout="standalone" /> : null}
          {!detailLoading ? viewActions : null}
        </div>
      ) : null}

      {isForm ? (
        <Form
          className={`scs__form${isSubmitting ? ' scs__submitting' : ''}`}
          onSubmit={(e) => e.preventDefault()}
        >
          {errorBanner}
          {renderFormFields()}
          {formActions}
        </Form>
      ) : null}
    </Dialog>
  );
};

export default MaintenanceFormModal;
