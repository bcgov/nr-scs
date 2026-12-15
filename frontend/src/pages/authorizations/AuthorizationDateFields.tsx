import type { FC, ReactNode } from 'react';

import DateInput from '@/components/core/DateInput';

type DateField = 'effectiveDate' | 'expiryDate';

type Props = {
  effectiveDate: string;
  expiryDate: string;
  onEffectiveDateChange: (value: string) => void;
  onExpiryDateChange: (value: string) => void;
  /** The errors shown now (useFieldErrors' `shown`). */
  errors: Partial<Record<DateField, string>>;
  /** Clears what the server refused for a field once it changes. */
  clearFieldError: (field: DateField) => void;
  /** A field left (useFieldErrors' `leave`): its errors show from then on. */
  leave: (field: DateField) => void;
  /** The label, with its asterisk when the field is required (requiredLabelIf). */
  label: (text: string) => ReactNode;
};

/**
 * An authorization's Effective and Expiry dates in edit, for the scaler and the scale site
 * authorization alike. The two are checked against each other, so changing either clears both
 * server errors; each reports its blur for nr-cbr's eager validation.
 */
const AuthorizationDateFields: FC<Props> = ({
  effectiveDate,
  expiryDate,
  onEffectiveDateChange,
  onExpiryDateChange,
  errors,
  clearFieldError,
  leave,
  label,
}) => {
  const dateInput = (field: DateField, id: string, text: string, value: string, onChange: (v: string) => void) => (
    <div onBlur={() => leave(field)}>
      <DateInput
        id={id}
        value={value}
        onChange={(v: string) => {
          onChange(v);
          clearFieldError('effectiveDate');
          clearFieldError('expiryDate');
        }}
        placeholder="YYYY-MM-DD"
        ariaLabel={text}
        labelText={label(text)}
        hideLabel={false}
        invalid={Boolean(errors[field])}
        invalidText={errors[field]}
      />
    </div>
  );

  return (
    <>
      {dateInput('effectiveDate', 'effective-date', 'Effective Date', effectiveDate, onEffectiveDateChange)}
      {dateInput('expiryDate', 'expiry-date', 'Expiry Date', expiryDate, onExpiryDateChange)}
    </>
  );
};

export default AuthorizationDateFields;
