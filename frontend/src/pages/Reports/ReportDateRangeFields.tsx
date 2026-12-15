import type { FC } from 'react';

import DateInput from '@/components/core/DateInput';

type DateField = 'fromDate' | 'toDate';

type Props = {
  fromDate: string;
  toDate: string;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  /** The errors shown now (`reportDateFieldErrors` through useFieldErrors). */
  errors: Partial<Record<DateField, string>>;
  /** A field left (useFieldErrors' `leave`): its errors show from then on. */
  leave: (field: DateField) => void;
  disabled?: boolean;
};

/** A report's From Date / To Date criteria, each reporting its blur for nr-cbr's eager validation. */
const ReportDateRangeFields: FC<Props> = ({
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  errors,
  leave,
  disabled = false,
}) => {
  const dateInput = (field: DateField, id: string, text: string, value: string, onChange: (v: string) => void) => (
    <div onBlur={() => leave(field)}>
      <DateInput
        id={id}
        value={value}
        onChange={(v: string) => onChange(v)}
        disabled={disabled}
        placeholder="YYYY-MM-DD"
        ariaLabel={text}
        labelText={text}
        hideLabel={false}
        invalid={Boolean(errors[field])}
        invalidText={errors[field]}
      />
    </div>
  );

  return (
    <>
      {dateInput('fromDate', 'from-date', 'From Date', fromDate, onFromDateChange)}
      {dateInput('toDate', 'to-date', 'To Date', toDate, onToDateChange)}
    </>
  );
};

export default ReportDateRangeFields;
