import { TextArea } from '@carbon/react';
import type { ChangeEvent, FC } from 'react';

import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import FormSelect from '@/components/core/FormSelect';
import { requiredLabel, requiredLabelIf } from '@/utils/requiredLabel';

import {
  isAppointmentDistrictRequired,
  type AppointmentOption,
  type AppointmentFormMode,
  type AppointmentFormErrors,
  type ScalerAppointmentFormValues,
} from './appointmentFormUtils';

const YES_NO_OPTIONS = [
  { value: 'Y', text: 'Yes' },
  { value: 'N', text: 'No' },
];

interface Props {
  appointmentOptions: AppointmentOption[];
  errors: AppointmentFormErrors;
  isSubmitting?: boolean;
  mode: AppointmentFormMode;
  values: ScalerAppointmentFormValues;
  /** The stored appointment's name ("Ordinary - BC Metric"), shown when it is no longer offered. */
  appointmentRetiredText?: string | null;
  /** False while the appointment list is loading (no "(no longer available)" flash). */
  appointmentOptionsReady?: boolean;
  onChange: <K extends keyof ScalerAppointmentFormValues>(field: K, value: ScalerAppointmentFormValues[K]) => void;
}

const ScalerAppointmentForm: FC<Props> = ({
  appointmentOptions,
  errors,
  isSubmitting = false,
  mode,
  values,
  appointmentRetiredText,
  appointmentOptionsReady = true,
  onChange,
}) => {
  return (
    <div className="scs-dialog__fields">
      <DistrictSelect
        id="appointment-org-unit-no"
        value={values.orgUnitNo}
        onChange={(value) => onChange('orgUnitNo', value)}
        hideLabel={false}
        labelText={requiredLabelIf(isAppointmentDistrictRequired(values), 'Reg / Dist', 'view-scaler__required')}
        invalid={Boolean(errors.orgUnitNo)}
        invalidText={errors.orgUnitNo}
        disabled={isSubmitting || values.provinceWideInd === 'Y'}
      />

      <FormSelect
        id="appointment-code"
        value={values.appointmentCode}
        onChange={(value) => onChange('appointmentCode', value)}
        options={appointmentOptions}
        retiredText={appointmentRetiredText}
        optionsReady={appointmentOptionsReady}
        labelText={requiredLabel('Appointment', 'view-scaler__required')}
        invalid={Boolean(errors.appointmentCode)}
        invalidText={errors.appointmentCode}
        disabled={isSubmitting}
      />

      <FormSelect
        id="appointment-province-wide"
        value={values.provinceWideInd}
        onChange={(value) => onChange('provinceWideInd', value as ScalerAppointmentFormValues['provinceWideInd'])}
        options={YES_NO_OPTIONS}
        labelText={requiredLabel('Province Wide?', 'view-scaler__required')}
        invalid={Boolean(errors.provinceWideInd)}
        invalidText={errors.provinceWideInd}
        disabled={isSubmitting}
      />

      <DateInput
        id="appointment-issued-date"
        value={values.issuedDate}
        onChange={(value) => onChange('issuedDate', value)}
        labelText={requiredLabel('Effective Date', 'view-scaler__required')}
        hideLabel={false}
        invalid={Boolean(errors.issuedDate)}
        invalidText={errors.issuedDate}
        disabled={isSubmitting}
      />

      <DateInput
        id="appointment-expiry-date"
        value={values.expiryDate}
        onChange={(value) => onChange('expiryDate', value)}
        labelText="Expiry Date"
        hideLabel={false}
        invalid={Boolean(errors.expiryDate)}
        invalidText={errors.expiryDate}
        disabled={isSubmitting}
      />

      {mode === 'edit' ? (
        <>
          <DateInput
            id="appointment-cancellation-date"
            value={values.cancellationDate}
            onChange={(value) => onChange('cancellationDate', value)}
            labelText="Cancellation Date"
            hideLabel={false}
            invalid={Boolean(errors.cancellationDate)}
            invalidText={errors.cancellationDate}
            disabled={isSubmitting}
          />
          <div className="scs-dialog__wide">
            <TextArea
              id="appointment-cancellation-reason"
              labelText="Cancellation Reason"
              value={values.cancellationReasonTxt}
              onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
                onChange('cancellationReasonTxt', event.target.value)
              }
              invalid={Boolean(errors.cancellationReasonTxt)}
              invalidText={errors.cancellationReasonTxt}
              disabled={isSubmitting}
              rows={3}
            />
          </div>
        </>
      ) : null}
    </div>
  );
};

export default ScalerAppointmentForm;
