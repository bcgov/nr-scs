import { Column, Grid, TextArea, TextInput } from '@carbon/react';
import type React from 'react';

import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import type { FormErrors } from '@/hooks/useMaintenanceCrud';
import type { ScaleAuthConditionDetail } from '@/services/conditions.service';
import type { ScaleMethodTypeLov, StaticLov } from '@/services/lov.service';
import { requiredLabel } from '@/utils/requiredLabel';
import type { SelectOption } from '@/utils/selectOptions';

import { lovOptions } from '../lovOptions';

export type ConditionFormState = {
  scaleConditionClassCode: string;
  scaleAuthConditionTitle: string;
  scaleAuthConditionDesc: string;
  ministryStandardInd: string;
  sortOrderNo: string;
  effectiveDate: string;
  expiryDate: string;
  siteMethodTypeCodes: string[];
};

const yesNoOptions: SelectOption[] = [
  { value: 'Y', text: 'Yes' },
  { value: 'N', text: 'No' },
];

const mandatoryLabel = (value?: string | null) => (value === 'Y' ? 'Yes' : value === 'N' ? 'No' : '');
// Site Type applies only to Scale Site Authorization (SIA); MSD and SCA never carry one.
const isSia = (classCode?: string | null) => String(classCode ?? '').trim().toUpperCase() === 'SIA';

type ViewProps = { selected: ScaleAuthConditionDetail | null; conditionTypes: StaticLov[] };

const typeLabel = (conditionTypes: StaticLov[], code?: string | null) =>
  conditionTypes.find((l) => l.code === code)?.description ?? code ?? '';

/** The fetched record's values, read-only, in the view dialog: label over value, "—" when empty. */
export const ConditionsViewFields = ({ selected, conditionTypes }: ViewProps) => {
  if (!selected) {
    return null;
  }
  const showSiteType = isSia(selected.scaleConditionClassCode);
  return (
    <div className="scs-dialog__fields">
      <ReadOnlyField label="Condition #" valueId="view-condition-id" value={String(selected.scaleAuthConditionId ?? '')} />
      <ReadOnlyField
        label="Type"
        valueId="view-condition-type"
        value={typeLabel(conditionTypes, selected.scaleConditionClassCode)}
      />
      <ReadOnlyField label="Title" valueId="view-condition-title" value={selected.scaleAuthConditionTitle ?? ''} />
      <ReadOnlyField
        label="Mandatory?"
        valueId="view-condition-mandatory"
        value={mandatoryLabel(selected.ministryStandardInd)}
      />
      <ReadOnlyField label="Effective Date" valueId="view-condition-effective" value={selected.effectiveDate ?? ''} />
      <ReadOnlyField label="Expiry Date" valueId="view-condition-expiry" value={selected.expiryDate ?? ''} />
      <ReadOnlyField
        label="Sort Order"
        valueId="view-condition-sort"
        value={selected.sortOrderNo != null ? String(selected.sortOrderNo) : ''}
      />
      {showSiteType ? (
        <ReadOnlyField
          label="Site Type"
          valueId="view-condition-site-types"
          value={(selected.siteMethodTypeCodes ?? []).join(', ')}
        />
      ) : null}
      <div className="scs-dialog__wide record-card__comment">
        <ReadOnlyField label="Condition Text" valueId="view-condition-text" value={selected.scaleAuthConditionDesc ?? ''} />
      </div>
    </div>
  );
};

type FormFieldsProps = {
  selected: ScaleAuthConditionDetail | null;
  conditionTypes: StaticLov[];
  /** False while the condition classes load: a Type not yet among them is not called retired. */
  conditionTypesReady?: boolean;
  methodTypes: ScaleMethodTypeLov[];
  formState: ConditionFormState;
  formErrors: FormErrors;
  onFieldChange: (patch: Partial<ConditionFormState>) => void;
  isSubmitting: boolean;
  isEdit: boolean;
};

/** Editable field layout for create/edit. Rendered inside the shared modal's Form. */
export const ConditionsFormFields = ({
  selected,
  conditionTypes,
  conditionTypesReady = true,
  methodTypes,
  formState,
  formErrors,
  onFieldChange,
  isSubmitting,
  isEdit,
}: FormFieldsProps) => {
  const siteTypeApplies = isSia(formState.scaleConditionClassCode);
  const siteTypeDisabled = isSubmitting;
  return (
    <>
      <h4>Details</h4>
      <Grid className="conditions__grid scs__grid--tight">
        {/* The number is assigned on save: shown once the record exists, never entered. */}
        {isEdit ? (
          <Column lg={8} md={8} sm={4}>
            <ReadOnlyField label="Condition #" valueId="condition-id" value={String(selected?.scaleAuthConditionId ?? '')} />
          </Column>
        ) : null}

        <Column data-field="scaleConditionClassCode" lg={8} md={8} sm={4}>
          {/*
            The Type is part of the condition's key, so it is chosen on create only: a retired Type is
            called out while creating, and shown as stored once the record exists (read-only).
          */}
          {selected?.scaleAuthConditionId ? (
            <ReadOnlyField
              label="Type"
              valueId="condition-type"
              value={typeLabel(conditionTypes, formState.scaleConditionClassCode)}
            />
          ) : (
            <FormSelect
              id="condition-type"
              labelText={requiredLabel('Type', 'scs__required')}
              value={formState.scaleConditionClassCode}
              onChange={(nextValue) => {
                const normalizedCode =
                  conditionTypes.find((item) => item.code === nextValue || item.description === nextValue)?.code ??
                  nextValue;
                onFieldChange({ scaleConditionClassCode: normalizedCode });
              }}
              options={lovOptions(conditionTypes)}
              optionsReady={conditionTypesReady}
              invalid={Boolean(formErrors.scaleConditionClassCode)}
              invalidText={formErrors.scaleConditionClassCode}
              disabled={isSubmitting}
            />
          )}
        </Column>

        <Column data-field="scaleAuthConditionTitle" lg={8} md={8} sm={4}>
          <TextInput
            id="condition-title"
            labelText={requiredLabel('Title', 'scs__required')}
            value={formState.scaleAuthConditionTitle}
            onChange={(event) => onFieldChange({ scaleAuthConditionTitle: event.target.value })}
            invalid={Boolean(formErrors.scaleAuthConditionTitle)}
            invalidText={formErrors.scaleAuthConditionTitle}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="ministryStandardInd" lg={8} md={8} sm={4}>
          <FormSelect
            id="condition-mandatory"
            labelText={requiredLabel('Mandatory?', 'scs__required')}
            value={formState.ministryStandardInd}
            onChange={(value) => onFieldChange({ ministryStandardInd: value })}
            options={yesNoOptions}
            invalid={Boolean(formErrors.ministryStandardInd)}
            invalidText={formErrors.ministryStandardInd}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="effectiveDate" lg={8} md={8} sm={4}>
          <DateInput
            id="condition-effective-date"
            value={formState.effectiveDate}
            onChange={(value: string) => onFieldChange({ effectiveDate: value })}
            placeholder="YYYY-MM-DD"
            ariaLabel="Effective Date"
            labelText={requiredLabel('Effective Date', 'scs__required')}
            hideLabel={false}
            invalid={Boolean(formErrors.effectiveDate)}
            invalidText={formErrors.effectiveDate}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="expiryDate" lg={8} md={8} sm={4}>
          <DateInput
            id="condition-expiry-date"
            value={formState.expiryDate}
            onChange={(value: string) => onFieldChange({ expiryDate: value })}
            placeholder="YYYY-MM-DD"
            ariaLabel="Expiry Date"
            labelText="Expiry Date"
            hideLabel={false}
            invalid={Boolean(formErrors.expiryDate)}
            invalidText={formErrors.expiryDate}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="sortOrderNo" lg={8} md={8} sm={4}>
          <TextInput
            id="condition-sort-order"
            labelText={requiredLabel('Sort Order', 'scs__required')}
            value={formState.sortOrderNo}
            onChange={(event) => onFieldChange({ sortOrderNo: event.target.value })}
            invalid={Boolean(formErrors.sortOrderNo)}
            invalidText={formErrors.sortOrderNo}
            disabled={isSubmitting}
          />
        </Column>

        {siteTypeApplies ? (
          <Column
            data-field="siteMethodTypeCodes"
            lg={8}
            md={8}
            sm={4}
            className={`conditions__site-type${siteTypeDisabled ? ' conditions__site-type--disabled' : ''}`}
          >
            <ActiveMultiSelect<ScaleMethodTypeLov>
              id="condition-site-types"
              items={methodTypes}
              itemToString={(item) => (item?.description ? String(item.description) : '')}
              titleText={requiredLabel('Site Type', 'scs__required')}
              selectedItems={methodTypes.filter((method) => formState.siteMethodTypeCodes.includes(method.code ?? ''))}
              onChange={(event) =>
                onFieldChange({
                  siteMethodTypeCodes: (event.selectedItems ?? [])
                    .map((item) => item?.code ?? '')
                    .filter((code) => code.length > 0),
                })
              }
              invalid={Boolean(formErrors.siteMethodTypeCodes)}
              invalidText={formErrors.siteMethodTypeCodes}
              disabled={siteTypeDisabled}
              aria-disabled={siteTypeDisabled}
            />
          </Column>
        ) : null}

        <Column data-field="scaleAuthConditionDesc" lg={16} md={8} sm={4}>
          <TextArea
            id="condition-text"
            labelText={requiredLabel('Condition Text', 'scs__required')}
            value={formState.scaleAuthConditionDesc}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => onFieldChange({ scaleAuthConditionDesc: event.target.value })}
            invalid={Boolean(formErrors.scaleAuthConditionDesc)}
            invalidText={formErrors.scaleAuthConditionDesc}
            disabled={isSubmitting}
            rows={4}
          />
        </Column>
      </Grid>
    </>
  );
};
