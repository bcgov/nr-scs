import { ListChecked } from '@carbon/icons-react';
import { type FC, useEffect, useState } from 'react';

import type { TableHeaderType } from '@/components/Form/TableResource/types';
import MaintenanceFormModal from '@/components/Maintenance/MaintenanceFormModal';
import DeleteBlockedDialog from '@/components/Maintenance/DeleteBlockedDialog';
import MaintenanceListPage from '@/components/Maintenance/MaintenanceListPage';
import { useRowActionsHeader } from '@/components/Maintenance/MaintenanceRowActions/useRowActionsHeader';
import { PERMISSIONS } from '@/context/auth/permissions';
import ConfirmDeleteModal from '@/components/Modal/ConfirmDeleteModal';
import { useAuth } from '@/context/auth/useAuth';
import {
  type FormErrors,
  type MaintenanceCrudConfig,
  useMaintenanceCrud,
} from '@/hooks/useMaintenanceCrud';
import { useSortableTable } from '@/hooks/useSortableTable';
import API from '@/services/APIs';
import type {
  ScaleAuthConditionCreateRequest,
  ScaleAuthConditionDetail,
  ScaleAuthConditionUpdateRequest,
} from '@/services/conditions.service';
import type { ScaleMethodTypeLov, StaticLov } from '@/services/lov.service';
import { toPageableResponse } from '@/utils/toPageableResponse';

import MaintenanceFilterSelect from '@/components/Form/MaintenanceFilterSelect';
import { compareDateOnly, dateOnlyFieldError } from '@/utils/dateOnly';
import { detached } from '@/utils/detached';
import { type SelectOption, selectFieldError } from '@/utils/selectOptions';
import { lovOptions } from '../lovOptions';
import {
  type ConditionFormState,
  ConditionsFormFields,
  ConditionsViewFields,
} from './ConditionsModal';

const DELETE_BLOCKED_MESSAGE =
  'The current record has been associated to a Site Authorization, Scaler Authorization, ' +
  'Mark Site Designation, or Template and cannot be deleted. You can expire this record by ' +
  'setting an expiry date for this Condition.';

const emptyConditionForm: ConditionFormState = {
  scaleConditionClassCode: '',
  scaleAuthConditionTitle: '',
  scaleAuthConditionDesc: '',
  ministryStandardInd: '',
  sortOrderNo: '',
  effectiveDate: '',
  expiryDate: '',
  siteMethodTypeCodes: [],
};

// Site Type applies ONLY to Scale Site Authorization (SIA) conditions. Mark Site Designation (MSD) and
// Scaler Authorization (SCA) must NOT carry a Site Type — the backend rejects one on either.
const isSia = (classCode: string) => classCode.trim().toUpperCase() === 'SIA';

/** Sort Order: required, a number, 0 to 9999. */
const sortOrderFieldError = (sortOrderNo: string): string | undefined => {
  if (!sortOrderNo.trim()) {
    return 'Sort Order is required.';
  }
  const parsed = Number(sortOrderNo);
  if (!Number.isFinite(parsed)) {
    return 'Sort Order must be a number.';
  }
  if (parsed < 0 || parsed > 9999) {
    return 'Sort Order must be between 0 and 9999.';
  }
  return undefined;
};

/** The Effective / Expiry Date format and ordering rules, over any "required" errors already set. */
const applyDateErrors = (form: ConditionFormState, errors: FormErrors) => {
  // A calendar-invalid entry (e.g. 2026-02-30) used to produce NO error here: `new Date` returned
  // Invalid Date, the NaN guards below skipped the comparison, and the value went to the API.
  const effectiveDateError = dateOnlyFieldError(form.effectiveDate, 'Effective Date');
  if (effectiveDateError) {
    errors.effectiveDate = effectiveDateError;
  }
  const expiryDateError = dateOnlyFieldError(form.expiryDate, 'Expiry Date');
  if (expiryDateError) {
    errors.expiryDate = expiryDateError;
  }
  // compareDateOnly parses strictly, so the ordering rule can no longer be skipped silently.
  if (
    form.effectiveDate &&
    form.expiryDate &&
    !effectiveDateError &&
    !expiryDateError &&
    compareDateOnly(form.expiryDate, form.effectiveDate) < 0
  ) {
    errors.expiryDate = 'Expiry Date must be on or after Effective Date.';
  }
};

/**
 * `currentTypes` is the Type dropdown's list once loaded (undefined while loading: the server still
 * checks). The Type is part of the key, chosen on create only, so only a create checks it is current.
 */
const validate = (
  form: ConditionFormState,
  mode: 'create' | 'edit' = 'create',
  currentTypes?: readonly SelectOption[],
): FormErrors => {
  const errors: FormErrors = {};
  const typeError = selectFieldError(
    form.scaleConditionClassCode,
    mode === 'create' ? currentTypes : undefined,
    { label: 'Type' },
  );
  if (typeError) {
    errors.scaleConditionClassCode = typeError;
  }
  if (!form.scaleAuthConditionTitle.trim()) {
    errors.scaleAuthConditionTitle = 'Title is required.';
  }
  if (!form.ministryStandardInd.trim()) {
    errors.ministryStandardInd = 'Mandatory? is required.';
  }
  const sortOrderError = sortOrderFieldError(form.sortOrderNo);
  if (sortOrderError) {
    errors.sortOrderNo = sortOrderError;
  }
  if (!form.effectiveDate.trim()) {
    errors.effectiveDate = 'Effective Date is required.';
  }
  if (!form.scaleAuthConditionDesc.trim()) {
    errors.scaleAuthConditionDesc = 'Condition Text is required.';
  }
  if (isSia(form.scaleConditionClassCode) && form.siteMethodTypeCodes.length === 0) {
    errors.siteMethodTypeCodes = 'Site Type is required.';
  }
  applyDateErrors(form, errors);
  return errors;
};

const buildPayload = (
  form: ConditionFormState,
): ScaleAuthConditionCreateRequest & ScaleAuthConditionUpdateRequest => {
  const trimmedExpiry = form.expiryDate.trim();
  return {
    scaleConditionClassCode: form.scaleConditionClassCode.trim(),
    scaleAuthConditionTitle: form.scaleAuthConditionTitle.trim(),
    scaleAuthConditionDesc: form.scaleAuthConditionDesc.trim(),
    ministryStandardInd: form.ministryStandardInd.trim(),
    sortOrderNo: Number(form.sortOrderNo),
    effectiveDate: form.effectiveDate,
    expiryDate: trimmedExpiry.length > 0 ? trimmedExpiry : null,
    // Only SIA conditions carry Site Types; send null for MSD/SCA so the backend stores none.
    siteMethodTypeCodes: isSia(form.scaleConditionClassCode) ? form.siteMethodTypeCodes : null,
  };
};

const crudConfig: MaintenanceCrudConfig<
  ScaleAuthConditionDetail,
  ScaleAuthConditionDetail,
  ConditionFormState,
  ScaleAuthConditionCreateRequest,
  ScaleAuthConditionUpdateRequest
> = {
  search: (params, token) => API.conditions.searchConditions(params, token),
  getDetail: (entity, token) =>
    API.conditions.getCondition(entity.scaleConditionClassCode ?? '', entity.scaleAuthConditionId as number, token),
  create: (payload, token) => API.conditions.createCondition(payload, token),
  update: (selected, payload, token) =>
    API.conditions.updateCondition(selected.scaleConditionClassCode ?? '', selected.scaleAuthConditionId as number, payload, token),
  remove: (selected, token) =>
    API.conditions.deleteCondition(selected.scaleConditionClassCode ?? '', selected.scaleAuthConditionId as number, token),
  checkDependents: (entity) => Promise.resolve(Boolean(entity.dependentChildExists)),
  emptyForm: emptyConditionForm,
  applyToForm: (entity) => ({
    scaleConditionClassCode: entity.scaleConditionClassCode ?? '',
    scaleAuthConditionTitle: entity.scaleAuthConditionTitle ?? '',
    scaleAuthConditionDesc: entity.scaleAuthConditionDesc ?? '',
    ministryStandardInd: entity.ministryStandardInd ?? '',
    sortOrderNo: entity.sortOrderNo != null ? String(entity.sortOrderNo) : '',
    effectiveDate: entity.effectiveDate ?? '',
    expiryDate: entity.expiryDate ?? '',
    siteMethodTypeCodes: entity.siteMethodTypeCodes ?? [],
  }),
  buildCreatePayload: buildPayload,
  buildUpdatePayload: (form) => buildPayload(form),
  validate,
  messages: {
    load: 'Could not load conditions.',
    detail: 'Could not load condition details.',
    save: 'Could not save condition.',
    delete: 'Could not delete condition.',
  },
};

const ConditionsAdminPage: FC = () => {
  const { userToken } = useAuth();
  const [conditionTypes, setConditionTypes] = useState<StaticLov[]>([]);
  const [conditionTypesReady, setConditionTypesReady] = useState(false);
  const [methodTypes, setMethodTypes] = useState<ScaleMethodTypeLov[]>([]);
  const currentTypes = conditionTypesReady ? lovOptions(conditionTypes) : undefined;
  const crud = useMaintenanceCrud({
    ...crudConfig,
    validate: (form, mode) => validate(form, mode, currentTypes),
  });
  const [filterValue, setFilterValue] = useState('ALL');

  useEffect(() => {
    const loadLovs = async () => {
      try {
        const token = await userToken();
        const [types, methods] = await Promise.all([
          API.lov.getStaticLov({ tableKey: 'SCALE_CONDITION_CLASS_CODE' }, token),
          API.lov.getScaleMethodTypeLov(undefined, token),
        ]);
        setConditionTypes(types ?? []);
        setConditionTypesReady((types ?? []).length > 0);
        setMethodTypes(methods ?? []);
      } catch {
        setConditionTypes([]);
        setConditionTypesReady(false);
        setMethodTypes([]);
      }
    };
    detached(loadLovs());
  }, [userToken]);

  const handleFilterChange = (value: string) => {
    setFilterValue(value);
    detached(crud.reload(value !== 'ALL' ? { scaleConditionClassCode: value } : {}));
  };

  // Site Type applies only to SIA; selecting any non-SIA type (MSD/SCA) clears chosen site types.
  const handleFieldChange = (patch: Partial<ConditionFormState>) => {
    const classCode = (patch.scaleConditionClassCode ?? crud.formState.scaleConditionClassCode).trim().toUpperCase();
    crud.updateForm(isSia(classCode) ? patch : { ...patch, siteMethodTypeCodes: [] });
  };

  const rows = crud.items.map((item, index) => ({
    ...item,
    id: `${item.scaleConditionClassCode ?? ''}-${item.scaleAuthConditionId ?? index}`,
    siteMethodTypeLabel: (item.siteMethodTypeCodes ?? []).join(', '),
  }));
  const { sortedRows, sortKey, sortDirection, onSortChange } = useSortableTable(rows);
  const content = toPageableResponse(sortedRows);

  // The row's Edit opens the record straight into its form; its Delete confirms and deletes. Delete is
  // not offered inside the record's dialog (nr-cbr's monitoring items table).
  const rowActions = useRowActionsHeader<(typeof rows)[number]>({
    onEdit: (row) => detached(crud.openEditRow(row)),
    onDelete: (row) => detached(crud.requestDeleteRow(row)),
    editPermission: PERMISSIONS.MAINTAIN_CONDITIONS_UPDATE,
    deletePermission: PERMISSIONS.MAINTAIN_CONDITIONS_DELETE,
  });

  const headers: TableHeaderType<(typeof rows)[number]>[] = [
    { key: 'sortOrderNo', header: 'Sort Order', selected: true, sortable: true },
    {
      key: 'scaleAuthConditionId',
      header: 'Condition #',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => (
        <button type="button" className="scs__link" onClick={() => row && crud.openView(row)}>
          {row?.scaleAuthConditionId ?? ''}
        </button>
      ),
    },
    { key: 'scaleAuthConditionTitle', header: 'Condition Name', selected: true, sortable: true },
    { key: 'scaleConditionClassCode', header: 'Type', selected: true, sortable: true },
    { key: 'siteMethodTypeLabel', header: 'Site Type', selected: true, sortable: true },
    { key: 'expiryDate', header: 'Expiry Date', selected: true, sortable: true },
    ...rowActions,
  ];

  const filter = (
    <MaintenanceFilterSelect
      id="condition-filter"
      value={filterValue}
      onChange={handleFilterChange}
      options={conditionTypes.map((item) => ({ value: item?.code || '', text: item?.description || '' }))}
    />
  );

  return (
    <MaintenanceListPage
      title="Maintain Conditions"
      breadCrumbs={[{ name: 'Administration' }, { name: 'Maintenance' }]}
      cardTitle="Conditions"
      cardIcon={ListChecked}
      error={crud.error}
      errorTitle="Unable to load conditions"
      headers={headers}
      content={content}
      loading={crud.loading}
      sortKey={sortKey}
      sortDirection={sortDirection}
      onSortChange={onSortChange}
      addLabel="Add Condition"
      onAdd={crud.openCreate}
      addPermission={PERMISSIONS.MAINTAIN_CONDITIONS_CREATE}
      listMessage={crud.listMessage}
      onDismissListMessage={crud.clearListMessage}
      filter={filter}
      resetPageKey={filterValue}
    >
      <MaintenanceFormModal
        modalMode={crud.modalMode}
        onClose={crud.closeModal}
        className="conditions__modal"
        headings={{
          create: 'Maintain Conditions - Create',
          edit: 'Maintain Conditions - Edit',
          view: 'Maintain Conditions - Details',
        }}
        formMessage={crud.formMessage}
        detailLoading={crud.detailLoading}
        audit={crud.selected}
        onEdit={crud.openEdit}
        editPermission={PERMISSIONS.MAINTAIN_CONDITIONS_UPDATE}
        editLabel="Edit Condition"
        onSave={crud.onSave}
        onReset={crud.resetForm}
        onBack={crud.cancelEdit}
        isSubmitting={crud.isSubmitting}
        renderViewFields={() => (
          <ConditionsViewFields selected={crud.selected} conditionTypes={conditionTypes} />
        )}
        onFieldBlur={crud.leaveField}
        renderFormFields={() => (
          <ConditionsFormFields
            selected={crud.selected}
            conditionTypes={conditionTypes}
            conditionTypesReady={conditionTypesReady}
            methodTypes={methodTypes}
            formState={crud.formState}
            formErrors={crud.formErrors}
            onFieldChange={handleFieldChange}
            isSubmitting={crud.isSubmitting}
            isEdit={crud.modalMode === 'edit'}
          />
        )}
      />

      <DeleteBlockedDialog
        open={crud.deleteBlocked}
        message={DELETE_BLOCKED_MESSAGE}
        onClose={crud.dismissDeleteBlocked}
      />

      <ConfirmDeleteModal
        open={crud.deleteModalOpen}
        isSubmitting={crud.isSubmitting}
        condition={crud.selected}
        onConfirm={crud.confirmDelete}
        onCancel={crud.cancelDelete}
      />
    </MaintenanceListPage>
  );
};

export default ConditionsAdminPage;
