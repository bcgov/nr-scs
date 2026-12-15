import { Column, Grid } from '@carbon/react';
import { useMemo } from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import type { FormErrors } from '@/hooks/useMaintenanceCrud';
import type { AppointmentTypeLov, GradingCodeAppointmentTypeLov } from '@/services/lov.service';
import type { ValidLicenceAttributeDetail } from '@/services/validLicenceAttributes.service';
import { requiredLabel } from '@/utils/requiredLabel';

import { appointmentTypeOptions } from '../lovOptions';

export type ValidLicenceAttributeFormState = {
  scaleGradingSystemCode: string;
  scalerAppointmentType: string;
  effectiveDate: string;
  expiryDate: string;
};

export type GradingSystemOption = { code: string; name: string };

const gradingSystemName = (
  gradingSystemOptions: GradingSystemOption[],
  attr: ValidLicenceAttributeDetail | null,
) => {
  if (!attr?.scaleGradingSystemCode) {
    return '';
  }
  return gradingSystemOptions.find((o) => o.code === attr.scaleGradingSystemCode)?.name ?? attr.scaleGradingSystemCode;
};

const description = (
  gradingCodeLov: GradingCodeAppointmentTypeLov[],
  attr: ValidLicenceAttributeDetail | null,
) => {
  const raw = (() => {
    if (!attr) {
      return '';
    }
    if (attr.scalerAppointmentTypeDescription) {
      return attr.scalerAppointmentTypeDescription;
    }
    const match = gradingCodeLov.find(
      (l) =>
        l.scaleGradingSystemCode === attr.scaleGradingSystemCode &&
        l.scalerAppointmentType === attr.scalerAppointmentType,
    );
    return match?.description ?? '';
  })();
  const dashIdx = raw.lastIndexOf(' - ');
  return dashIdx === -1 ? raw : raw.substring(0, dashIdx);
};

const actingDisplay = (attr: ValidLicenceAttributeDetail | null) => {
  if (!attr?.scalerAppointmentTypeActing) {
    return '';
  }
  return attr.scalerAppointmentTypeActing === 'Y' ? 'Yes' : 'No';
};

type ViewProps = {
  selected: ValidLicenceAttributeDetail | null;
  gradingCodeLov: GradingCodeAppointmentTypeLov[];
  gradingSystemOptions: GradingSystemOption[];
};

/** The fetched record's values, read-only, in the view dialog: label over value, "—" when empty. */
export const ValidLicenceAttributesViewFields = ({ selected, gradingCodeLov, gradingSystemOptions }: ViewProps) => {
  if (!selected) {
    return null;
  }
  return (
    <div className="scs-dialog__fields">
      <ReadOnlyField
        label="Grading System"
        valueId="view-vla-grading-system"
        value={gradingSystemName(gradingSystemOptions, selected)}
      />
      <ReadOnlyField label="Appointment Type" valueId="view-vla-appointment-type" value={selected.scalerAppointmentType ?? ''} />
      <ReadOnlyField
        label="Appointment Type Description"
        valueId="view-vla-description"
        value={description(gradingCodeLov, selected)}
      />
      <ReadOnlyField label="Acting?" valueId="view-vla-acting" value={actingDisplay(selected)} />
      <ReadOnlyField label="Effective Date" valueId="view-vla-effective" value={selected.effectiveDate ?? ''} />
      <ReadOnlyField label="Expiry Date" valueId="view-vla-expiry" value={selected.expiryDate ?? ''} />
    </div>
  );
};

type FormFieldsProps = {
  selected: ValidLicenceAttributeDetail | null;
  gradingCodeLov: GradingCodeAppointmentTypeLov[];
  appointmentTypeLov: AppointmentTypeLov[];
  gradingSystemOptions: GradingSystemOption[];
  formState: ValidLicenceAttributeFormState;
  formErrors: FormErrors;
  onFieldChange: (patch: Partial<ValidLicenceAttributeFormState>) => void;
  isSubmitting: boolean;
  isCreate: boolean;
  isEdit: boolean;
};

/** Editable field layout for create/edit. Rendered inside the shared modal's Form. */
export const ValidLicenceAttributesFormFields = ({
  selected,
  gradingCodeLov,
  appointmentTypeLov,
  gradingSystemOptions,
  formState,
  formErrors,
  onFieldChange,
  isSubmitting,
  isCreate,
  isEdit,
}: FormFieldsProps) => {
  // The Add-Attribute dropdown must offer every appointment type (legacy backed it with the
  // full SCS_APPT_TYPE_LOV_VW_PKG list), NOT only those already cross-referenced to a grading
  // code. Deriving it from gradingCodeLov (the grading-code xref) hid any newly added
  // appointment type until an xref row existed — the chicken-and-egg reported bug.
  const apptTypeOptions = useMemo(() => appointmentTypeOptions(appointmentTypeLov), [appointmentTypeLov]);
  const gradingOptions = useMemo(
    () => gradingSystemOptions.map(({ code, name }) => ({ value: code, text: name })),
    [gradingSystemOptions],
  );

  return (
    <Grid className="scs__grid--tight">
      <Column data-field="scaleGradingSystemCode" lg={8} md={8} sm={4}>
        {isCreate ? (
          <FormSelect
            id="vla-grading-system"
            labelText={requiredLabel('Grading System Code', 'scs__required')}
            value={formState.scaleGradingSystemCode}
            onChange={(value) => onFieldChange({ scaleGradingSystemCode: value })}
            options={gradingOptions}
            optionsReady={gradingOptions.length > 0}
            invalid={Boolean(formErrors.scaleGradingSystemCode)}
            invalidText={formErrors.scaleGradingSystemCode}
            disabled={isSubmitting}
          />
        ) : (
          <ReadOnlyField
            label="Grading System"
            valueId="vla-grading-system"
            value={gradingSystemName(gradingSystemOptions, selected)}
          />
        )}
      </Column>

      <Column data-field="scalerAppointmentType" lg={8} md={8} sm={4}>
        {isCreate ? (
          <FormSelect
            id="vla-appointment-type"
            labelText={requiredLabel('Appointment Type', 'scs__required')}
            value={formState.scalerAppointmentType}
            onChange={(value) => onFieldChange({ scalerAppointmentType: value })}
            options={apptTypeOptions}
            optionsReady={apptTypeOptions.length > 0}
            invalid={Boolean(formErrors.scalerAppointmentType)}
            invalidText={formErrors.scalerAppointmentType}
            disabled={isSubmitting}
          />
        ) : (
          <ReadOnlyField label="Appointment Type" valueId="vla-appointment-type" value={formState.scalerAppointmentType} />
        )}
      </Column>

      {isEdit ? (
        <>
          <Column lg={8} md={8} sm={4}>
            <ReadOnlyField
              label="Appointment Type Description"
              valueId="vla-description"
              value={description(gradingCodeLov, selected)}
            />
          </Column>
          <Column lg={8} md={8} sm={4}>
            <ReadOnlyField label="Acting?" valueId="vla-acting" value={actingDisplay(selected)} />
          </Column>
        </>
      ) : null}

      <Column data-field="effectiveDate" lg={8} md={8} sm={4}>
        <DateInput
          id="vla-effective-date"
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
          id="vla-expiry-date"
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
    </Grid>
  );
};
