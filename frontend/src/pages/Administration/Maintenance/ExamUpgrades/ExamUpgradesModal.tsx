import { Column, Grid, TextArea } from '@carbon/react';
import type React from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import type { FormErrors } from '@/hooks/useMaintenanceCrud';
import type { ExamUpgrade } from '@/services/examUpgrades.service';
import type { StaticLov } from '@/services/lov.service';
import { requiredLabel } from '@/utils/requiredLabel';
import type { SelectOption } from '@/utils/selectOptions';

import { lovOptions } from '../lovOptions';

const yesNoOptions: SelectOption[] = [
  { value: 'Y', text: 'Yes' },
  { value: 'N', text: 'No' },
];

export type ExamUpgradeFormState = {
  scalerTrainingClassCode: string;
  scalerTrainingTypeId: string;
  licenceAccreditInd: string;
  description: string;
  effectiveDate: string;
  expiryDate: string;
};

const classCodeLabelFor = (classCodeTypes: StaticLov[], code?: string | null) =>
  classCodeTypes.find((l) => l.code === code)?.description ?? code ?? '';

const licenceAccreditLabel = (value?: string | null) =>
  value === 'Y' ? 'Yes' : value === 'N' ? 'No' : '';

type ViewProps = { selected: ExamUpgrade | null; classCodeTypes: StaticLov[] };

/** The fetched record's values, read-only, in the view dialog: label over value, "—" when empty. */
export const ExamUpgradesViewFields = ({ selected, classCodeTypes }: ViewProps) => {
  if (!selected) {
    return null;
  }
  return (
    <div className="scs-dialog__fields">
      <ReadOnlyField label="Exam / Upgrade #" valueId="view-exam-upgrade-id" value={selected.scalerTrainingTypeId ?? ''} />
      <ReadOnlyField
        label="Type"
        valueId="view-exam-upgrade-type"
        value={classCodeLabelFor(classCodeTypes, selected.scalerTrainingClassCode)}
      />
      <ReadOnlyField label="Effective Date" valueId="view-exam-upgrade-effective-date" value={selected.effectiveDate ?? ''} />
      <ReadOnlyField label="Expiry Date" valueId="view-exam-upgrade-expiry-date" value={selected.expiryDate ?? ''} />
      <ReadOnlyField
        label="Licence Accredit?"
        valueId="view-exam-upgrade-licence-accredit"
        value={licenceAccreditLabel(selected.licenceAccreditInd)}
      />
      <div className="scs-dialog__wide record-card__comment">
        <ReadOnlyField label="Description" valueId="view-exam-upgrade-description" value={selected.description ?? ''} />
      </div>
    </div>
  );
};

type FormFieldsProps = {
  selected: ExamUpgrade | null;
  classCodeTypes: StaticLov[];
  /** False while the class codes load: a Type not yet among them is not called retired. */
  classCodesReady?: boolean;
  formState: ExamUpgradeFormState;
  formErrors: FormErrors;
  onFieldChange: (patch: Partial<ExamUpgradeFormState>) => void;
  isSubmitting: boolean;
  isEdit: boolean;
};

/** Editable field layout for create/edit. Rendered inside the shared modal's Form. */
export const ExamUpgradesFormFields = ({
  selected,
  classCodeTypes,
  classCodesReady = true,
  formState,
  formErrors,
  onFieldChange,
  isSubmitting,
  isEdit,
}: FormFieldsProps) => (
  <>
    <h4>Details</h4>
    <Grid className="scs__form__grid">
      {/* The number is assigned on save: shown once the record exists, never entered. */}
      {isEdit ? (
        <Column lg={8} md={8} sm={4}>
          <ReadOnlyField label="Exam / Upgrade #" valueId="exam-upgrade-id" value={selected?.scalerTrainingTypeId ?? ''} />
        </Column>
      ) : null}

      <Column data-field="scalerTrainingClassCode" lg={8} md={8} sm={4}>
        {/*
          The Type is part of the record's key, so it is chosen on create only. A retired Type is shown
          as "(no longer available)" while creating; once the record exists it is shown as stored.
        */}
        {isEdit ? (
          <ReadOnlyField
            label="Type"
            valueId="exam-upgrade-type"
            value={classCodeLabelFor(classCodeTypes, formState.scalerTrainingClassCode)}
          />
        ) : (
          <FormSelect
            id="exam-upgrade-type"
            labelText={requiredLabel('Type', 'scs__required')}
            value={formState.scalerTrainingClassCode}
            onChange={(value) => onFieldChange({ scalerTrainingClassCode: value })}
            options={lovOptions(classCodeTypes)}
            optionsReady={classCodesReady}
            invalid={Boolean(formErrors.scalerTrainingClassCode)}
            invalidText={formErrors.scalerTrainingClassCode}
            disabled={isSubmitting}
          />
        )}
      </Column>

      <Column data-field="effectiveDate" lg={8} md={8} sm={4}>
        <DateInput
          id="exam-upgrade-effective-date"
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
          id="exam-upgrade-expiry-date"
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

      <Column data-field="licenceAccreditInd" lg={8} md={8} sm={4}>
        <FormSelect
          id="exam-upgrade-licence-accredit"
          labelText={requiredLabel('Licence Accredit?', 'scs__required')}
          value={formState.licenceAccreditInd}
          onChange={(value) => onFieldChange({ licenceAccreditInd: value })}
          options={yesNoOptions}
          invalid={Boolean(formErrors.licenceAccreditInd)}
          invalidText={formErrors.licenceAccreditInd}
          disabled={isSubmitting}
        />
      </Column>

      <Column data-field="description" lg={16} md={8} sm={4}>
        <TextArea
          id="exam-upgrade-description"
          labelText={requiredLabel('Description', 'scs__required')}
          value={formState.description}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onFieldChange({ description: e.target.value })}
          invalid={Boolean(formErrors.description)}
          invalidText={formErrors.description}
          disabled={isSubmitting}
          rows={4}
        />
      </Column>
    </Grid>
  </>
);
