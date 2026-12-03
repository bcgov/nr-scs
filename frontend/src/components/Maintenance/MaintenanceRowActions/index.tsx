import { Edit as EditIcon, TrashCan } from '@carbon/icons-react';
import type { FC } from 'react';

import Button from '@/components/core/Button';
import PermissionGate from '@/components/PermissionGate';
import type { PERMISSION_TYPE } from '@/context/auth/permissions';

export type MaintenanceRowActionsProps = {
  onEdit: () => void;
  onDelete: () => void;
  editPermission: PERMISSION_TYPE;
  deletePermission: PERMISSION_TYPE;
  /** Disable both while a write is in flight. */
  disabled?: boolean;
};

/**
 * A maintenance list row's Edit and Delete, as nr-cbr's monitoring items table draws them: a ghost Edit
 * (pencil) and a danger--ghost Delete (trash), each behind its own permission. Edit opens the record's
 * dialog straight into its form; Delete opens the delete confirmation. Build the column with
 * `useRowActionsHeader`, which also drops it for a role holding neither permission.
 */
const MaintenanceRowActions: FC<MaintenanceRowActionsProps> = ({
  onEdit,
  onDelete,
  editPermission,
  deletePermission,
  disabled = false,
}) => (
  <div className="record-card__row-actions">
    <PermissionGate permission={editPermission}>
      <Button
        kind="ghost"
        size="sm"
        type="button"
        renderIcon={EditIcon}
        data-testid="maintenance-row-edit"
        disabled={disabled}
        onClick={onEdit}
      >
        Edit
      </Button>
    </PermissionGate>
    <PermissionGate permission={deletePermission}>
      <Button
        kind="danger--ghost"
        size="sm"
        type="button"
        renderIcon={TrashCan}
        data-testid="maintenance-row-delete"
        disabled={disabled}
        onClick={onDelete}
      >
        Delete
      </Button>
    </PermissionGate>
  </div>
);

export default MaintenanceRowActions;
