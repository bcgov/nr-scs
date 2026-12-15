import { Pen } from '@carbon/icons-react';
import { type FC, useCallback, useMemo, useState } from 'react';

import RegDistSelect from '@/components/core/RegDistSelect';
import type { TableHeaderType } from '@/components/Form/TableResource/types';
import MaintenanceFormModal from '@/components/Maintenance/MaintenanceFormModal';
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
import { useLovOptions } from '@/hooks/useLovOptions';
import { useSortableTable } from '@/hooks/useSortableTable';
import API from '@/services/APIs';
import type { RegionDistrictRollupLov } from '@/services/lov.service';
import type {
  ScaleSignatoryBlock,
  ScaleSignatoryBlockCreateRequest,
  ScaleSignatoryBlockUpdateRequest,
} from '@/services/signatureBlocks.service';
import { selectFieldError } from '@/utils/selectOptions';
import { toPageableResponse } from '@/utils/toPageableResponse';

import {
  type SignatureBlockFormState,
  SignatureBlocksFormFields,
  SignatureBlocksViewFields,
} from './SignatureBlocksModal';

const emptySignatureBlockForm: SignatureBlockFormState = {
  firstName: '',
  middleName: '',
  lastName: '',
  signatureTitle: '',
  orgUnitNo: '',
};

const buildFullName = (block: ScaleSignatoryBlock) => {
  if (block.fullName) {
    return block.fullName;
  }
  const last = String(block.lastName ?? '').trim();
  const first = String(block.firstName ?? '').trim();
  const middle = String(block.middleName ?? '').trim();

  let fullName = '';
  if (last) {
    fullName = last;
  }
  if (first) {
    fullName = fullName ? `${fullName}, ${first}` : first;
  }
  if (middle) {
    fullName = fullName ? `${fullName} ${middle}` : middle;
  }
  return fullName;
};

const SignatureBlocksAdminPage: FC = () => {
  const { userToken } = useAuth();

  const [filterValue, setFilterValue] = useState('');

  // The same cached roll-up the Reg / Dist dropdowns read (RegDistSelect), so both agree on what is
  // current: regions, districts and branches a signatory may sign for.
  const loadRegionDistricts = useCallback(async () => {
    const token = await userToken();
    return API.lov.getRegionDistrictRollupLov(undefined, token);
  }, [userToken]);
  const { data: regionDistricts, isLoading: regionDistrictsLoading, error: regionDistrictsError } =
    useLovOptions<RegionDistrictRollupLov>(loadRegionDistricts, {
      errorMessage: 'Could not load regions/districts.',
      cacheKey: 'region-district-lov:rollup',
    });
  const regionDistrictsReady = !regionDistrictsLoading && !regionDistrictsError && regionDistricts.length > 0;

  const resolveOrgUnitNo = (orgUnitCode?: string) => {
    const trimmed = String(orgUnitCode ?? '').trim();
    if (!trimmed) {
      return null;
    }
    return regionDistricts.find((lov) => String(lov.orgUnitCode ?? '') === trimmed)?.code ?? null;
  };


  const resolveRegDist = (orgUnitNo?: number | null, orgUnitDescription?: string | null) => {
    const trimmedDescription = String(orgUnitDescription ?? '').trim();
    if (trimmedDescription) {
      return trimmedDescription;
    }
    if (orgUnitNo == null) {
      return '';
    }
    return (
      regionDistricts.find((lov) => String(lov.code ?? '') === String(orgUnitNo))?.description ??
      String(orgUnitNo)
    );
  };

  // Config closes over the region/district LOV for org-unit code<->number resolution,
  // so it is rebuilt when the LOV loads. The crud hook loads the list only once on mount,
  // so rebuilding the config does not trigger a refetch.
  const crudConfig = useMemo<
    MaintenanceCrudConfig<
      ScaleSignatoryBlock,
      ScaleSignatoryBlock,
      SignatureBlockFormState,
      ScaleSignatoryBlockCreateRequest,
      ScaleSignatoryBlockUpdateRequest
    >
  >(
    () => {
      const buildPayload = (
        form: SignatureBlockFormState,
      ): ScaleSignatoryBlockCreateRequest & ScaleSignatoryBlockUpdateRequest => ({
        orgUnitNo: Number(form.orgUnitNo),
        firstName: form.firstName.trim(),
        middleName: form.middleName.trim().length > 0 ? form.middleName.trim() : null,
        lastName: form.lastName.trim(),
        signatureTitle: form.signatureTitle.trim(),
      });

      const validate = (form: SignatureBlockFormState): FormErrors => {
        const errors: FormErrors = {};
        if (!form.firstName.trim()) {
          errors.firstName = 'First Name is required.';
        }
        if (!form.lastName.trim()) {
          errors.lastName = 'Last Name is required.';
        }
        if (!form.signatureTitle.trim()) {
          errors.signatureTitle = 'Position is required.';
        }
        // Required, and one of the dropdown's current org units: a block held against an obsolete one
        // (shown as "(no longer available)") must move to a current one. Skipped while the list loads.
        const regDistError = selectFieldError(
          form.orgUnitNo,
          regionDistrictsReady
            ? regionDistricts.filter((lov) => lov.code != null).map((lov) => ({ value: String(lov.code) }))
            : undefined,
          { label: 'Reg / Dist', noun: 'region or district' },
        );
        if (regDistError) {
          errors.orgUnitNo = regDistError;
        }
        const maxLen = (key: keyof SignatureBlockFormState, value: string, label: string) => {
          if (value.trim().length > 40) {
            errors[key] = `${label} must be 40 characters or fewer.`;
          }
        };
        maxLen('firstName', form.firstName, 'First Name');
        maxLen('middleName', form.middleName, 'Middle Name');
        maxLen('lastName', form.lastName, 'Last Name');
        maxLen('signatureTitle', form.signatureTitle, 'Position');
        return errors;
      };

      return {
        search: (params, token) => API.signatureBlocks.searchSignatureBlocks(params, token),
        getDetail: async (entity, token) => {
          const detail = await API.signatureBlocks.getSignatureBlock(
            entity.scaleSignatoryBlockId as number,
            token,
          );
          return {
            ...detail,
            orgUnitDescription: detail.orgUnitDescription ?? entity.orgUnitDescription ?? null,
          };
        },
        create: (payload, token) => API.signatureBlocks.createSignatureBlock(payload, token),
        update: (selected, payload, token) =>
          API.signatureBlocks.updateSignatureBlock(selected.scaleSignatoryBlockId as number, payload, token),
        remove: (selected, token) =>
          API.signatureBlocks.deleteSignatureBlock(selected.scaleSignatoryBlockId as number, token),
        emptyForm: emptySignatureBlockForm,
        applyToForm: (entity) => ({
          firstName: entity.firstName ?? '',
          middleName: entity.middleName ?? '',
          lastName: entity.lastName ?? '',
          signatureTitle: entity.signatureTitle ?? '',
          orgUnitNo: entity.orgUnitNo != null ? String(entity.orgUnitNo) : '',
        }),
        buildCreatePayload: buildPayload,
        buildUpdatePayload: (form) => buildPayload(form),
        validate,
        messages: {
          load: 'Could not load signature blocks.',
          detail: 'Could not load signature block details.',
          save: 'Could not save signature block.',
          delete: 'Could not delete signature block.',
        },
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [regionDistricts, regionDistrictsReady],
  );

  const crud = useMaintenanceCrud(crudConfig);

  const handleFilterChange = (value: string) => {
    setFilterValue(value);
    const orgUnitNo = resolveOrgUnitNo(value);
    void crud.reload(orgUnitNo != null ? { orgUnitNo: Number(orgUnitNo) } : {});
  };

  const rows = crud.items.map((block) => ({
    ...block,
    id: String(block.scaleSignatoryBlockId ?? ''),
    fullNameLabel: buildFullName(block),
    regDistLabel: String(block.orgUnitDescription ?? '').trim(),
  }));
  const { sortedRows, sortKey, sortDirection, onSortChange } = useSortableTable(rows);
  const content = toPageableResponse(sortedRows);

  // The row's Edit opens the record straight into its form; its Delete confirms and deletes. Delete is
  // not offered inside the record's dialog (nr-cbr's monitoring items table).
  const rowActions = useRowActionsHeader<(typeof rows)[number]>({
    onEdit: (row) => void crud.openEditRow(row),
    onDelete: (row) => void crud.requestDeleteRow(row),
    editPermission: PERMISSIONS.MAINTAIN_SIGNATORIES_UPDATE,
    deletePermission: PERMISSIONS.MAINTAIN_SIGNATORIES_DELETE,
  });

  const headers: TableHeaderType<(typeof rows)[number]>[] = [
    {
      key: 'scaleSignatoryBlockId',
      header: 'Block #',
      selected: true,
      sortable: true,
      renderAs: (_value, row) => (
        <button type="button" className="scs__link" onClick={() => row && crud.openView(row)}>
          {row?.scaleSignatoryBlockId ?? ''}
        </button>
      ),
    },
    { key: 'fullNameLabel', header: 'Name', selected: true, sortable: true },
    { key: 'signatureTitle', header: 'Position', selected: true, sortable: true },
    { key: 'regDistLabel', header: 'Reg / Dist', selected: true, sortable: true },
    ...rowActions,
  ];

  const filter = (
    <RegDistSelect
      id="signature-block-filter"
      labelText="Filter"
      hideLabel={false}
      value={filterValue}
      onChange={(value) => handleFilterChange(value)}
      placeholder="All"
    />
  );

  return (
    <MaintenanceListPage
      title="Maintain Signatories"
      breadCrumbs={[{ name: 'Administration' }, { name: 'Maintenance' }]}
      cardTitle="Signatories"
      cardIcon={Pen}
      error={crud.error}
      errorTitle="Unable to load signature blocks"
      headers={headers}
      content={content}
      loading={crud.loading}
      sortKey={sortKey}
      sortDirection={sortDirection}
      onSortChange={onSortChange}
      addLabel="Add Signatory"
      onAdd={crud.openCreate}
      addPermission={PERMISSIONS.MAINTAIN_SIGNATORIES_CREATE}
      listMessage={crud.listMessage}
      onDismissListMessage={crud.clearListMessage}
      filter={filter}
      resetPageKey={filterValue}
    >
      <MaintenanceFormModal
        modalMode={crud.modalMode}
        onClose={crud.closeModal}
        headings={{
          create: 'Signature Block - Create',
          edit: 'Signature Block - Edit',
          view: 'Signature Block Details',
        }}
        formMessage={crud.formMessage}
        detailLoading={crud.detailLoading}
        audit={crud.selected}
        onEdit={crud.openEdit}
        editPermission={PERMISSIONS.MAINTAIN_SIGNATORIES_UPDATE}
        editLabel="Edit Signatory"
        onSave={crud.onSave}
        onReset={crud.resetForm}
        onBack={crud.cancelEdit}
        isSubmitting={crud.isSubmitting}
        renderViewFields={() => (
          <SignatureBlocksViewFields
            selected={crud.selected}
            resolveRegDist={resolveRegDist}
            buildFullName={buildFullName}
          />
        )}
        onFieldBlur={crud.leaveField}
        renderFormFields={() => (
          <SignatureBlocksFormFields
            selected={crud.selected}
            regionDistricts={regionDistricts}
            formState={crud.formState}
            formErrors={crud.formErrors}
            onFieldChange={crud.updateForm}
            isSubmitting={crud.isSubmitting}
            isEdit={crud.modalMode === 'edit'}
          />
        )}
      />

      <ConfirmDeleteModal
        open={crud.deleteModalOpen}
        isSubmitting={crud.isSubmitting}
        condition={null}
        onConfirm={crud.confirmDelete}
        onCancel={crud.cancelDelete}
      />
    </MaintenanceListPage>
  );
};

export default SignatureBlocksAdminPage;
