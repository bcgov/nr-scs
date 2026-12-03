import type { TableHeaderType } from '@/components/Form/TableResource/types';
import type { PERMISSION_TYPE } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';

import MaintenanceRowActions from './index';

type RowActionsHeaderOptions<T> = {
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  editPermission: PERMISSION_TYPE;
  deletePermission: PERMISSION_TYPE;
  disabled?: boolean;
};

/**
 * The "Actions" column for a maintenance list (spread it last into the headers). It is dropped entirely,
 * not left as a headed column of empty cells, for a role holding neither the edit nor the delete
 * permission — as `PerformanceRemarksTab`'s `showRowActions` does.
 */
export const useRowActionsHeader = <T,>({
  onEdit,
  onDelete,
  editPermission,
  deletePermission,
  disabled,
}: RowActionsHeaderOptions<T>): TableHeaderType<T>[] => {
  const { canAny } = usePermissions();
  if (!canAny([editPermission, deletePermission])) {
    return [];
  }
  return [
    {
      // A render-only column: it reads nothing from the row's own data.
      key: 'actions' as keyof T,
      header: 'Actions',
      selected: true,
      sortable: false,
      renderAs: (_value, row) =>
        row ? (
          <MaintenanceRowActions
            onEdit={() => onEdit(row)}
            onDelete={() => onDelete(row)}
            editPermission={editPermission}
            deletePermission={deletePermission}
            disabled={disabled}
          />
        ) : null,
    },
  ];
};
