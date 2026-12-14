import { Column, Grid, TextArea, TextInput } from '@carbon/react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import type { FormErrors } from '@/hooks/useMaintenanceCrud';
import { requiredLabel } from '@/utils/requiredLabel';

export type AppointmentTypeFormState = {
  code: string;
  description: string;
  effectiveDate: string;
  expiryDate: string;
  acting: '' | 'yes' | 'no';
};

const ACTING_OPTIONS = [
  { value: 'yes', text: 'Yes' },
  { value: 'no', text: 'No' },
];

/** The record's values, read-only, in the view dialog: label over value, "—" when empty. */
export const AppointmentTypesViewFields = ({ formState }: { formState: AppointmentTypeFormState }) => {
  const actingLabel = formState.acting === 'yes' ? 'Yes' : formState.acting === 'no' ? 'No' : '';

  return (
    <div className="scs-dialog__fields">
      <ReadOnlyField label="Appointment Type" valueId="view-appointment-code" value={formState.code} />
      <ReadOnlyField label="Acting?" valueId="view-appointment-acting" value={actingLabel} />
      <ReadOnlyField label="Effective Date" valueId="view-appointment-effective-date" value={formState.effectiveDate} />
      <ReadOnlyField label="Expiry Date" valueId="view-appointment-expiry-date" value={formState.expiryDate} />
      <div className="scs-dialog__wide record-card__comment">
        <ReadOnlyField
          label="Appointment Description"
          valueId="view-appointment-description"
          value={formState.description}
        />
      </div>
    </div>
  );
};

type FormFieldsProps = {
  formState: AppointmentTypeFormState;
  formErrors: FormErrors;
  onFieldChange: (patch: Partial<AppointmentTypeFormState>) => void;
  isSubmitting: boolean;
  isEdit: boolean;
};

/** Editable field layout for create/edit. Rendered inside the shared modal's Form. */
export const AppointmentTypesFormFields = ({
  formState,
  formErrors,
  onFieldChange,
  isSubmitting,
  isEdit,
}: FormFieldsProps) => (
  <Grid className="scs__form__grid">
    <Column data-field="code" lg={8} md={4} sm={4}>
      {/* The code is the record's key: chosen on create, fixed once it exists. */}
      {isEdit ? (
        <ReadOnlyField label="Appointment Type" valueId="appointment-code" value={formState.code} />
      ) : (
        <TextInput
          id="appointment-code"
          labelText={requiredLabel('Appointment Type', 'scs__required')}
          placeholder="e.g., CS"
          value={formState.code}
          onChange={(e) => onFieldChange({ code: e.target.value })}
          disabled={isSubmitting}
          invalid={!!formErrors.code}
          invalidText={formErrors.code}
          maxLength={4}
          required
        />
      )}
    </Column>

    <Column data-field="acting" lg={8} md={4} sm={4}>
      <FormSelect
        id="appointment-acting"
        labelText={requiredLabel('Acting?', 'scs__required')}
        value={formState.acting}
        onChange={(value) => onFieldChange({ acting: value as '' | 'yes' | 'no' })}
        options={ACTING_OPTIONS}
        disabled={isSubmitting}
        invalid={Boolean(formErrors.acting)}
        invalidText={formErrors.acting}
      />
    </Column>

    <Column data-field="effectiveDate" lg={8} md={4} sm={4}>
      <DateInput
        id="appointment-effective-date"
        value={formState.effectiveDate}
        onChange={(value: string) => onFieldChange({ effectiveDate: value })}
        placeholder="YYYY-MM-DD"
        labelText={requiredLabel('Effective Date', 'scs__required')}
        hideLabel={false}
        invalid={Boolean(formErrors.effectiveDate)}
        invalidText={formErrors.effectiveDate}
        disabled={isSubmitting}
      />
    </Column>

    <Column data-field="expiryDate" lg={8} md={4} sm={4}>
      <DateInput
        id="appointment-expiry-date"
        value={formState.expiryDate}
        onChange={(value: string) => onFieldChange({ expiryDate: value })}
        placeholder="YYYY-MM-DD"
        labelText={requiredLabel('Expiry Date', 'scs__required')}
        hideLabel={false}
        invalid={Boolean(formErrors.expiryDate)}
        invalidText={formErrors.expiryDate}
        disabled={isSubmitting}
      />
    </Column>

    <Column data-field="description" lg={16} md={8} sm={4}>
      <TextArea
        id="appointment-description"
        labelText={requiredLabel('Appointment Description', 'scs__required')}
        placeholder="e.g., Check Scaler"
        value={formState.description}
        onChange={(e) => onFieldChange({ description: e.target.value })}
        disabled={isSubmitting}
        invalid={!!formErrors.description}
        invalidText={formErrors.description}
        rows={4}
        required
      />
    </Column>
  </Grid>
);
