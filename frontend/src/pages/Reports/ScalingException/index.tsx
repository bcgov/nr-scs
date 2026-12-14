import { type FC, useCallback, useMemo, useState } from 'react';

import DateInput from '@/components/core/DateInput';
import RegDistSelect from '@/components/core/RegDistSelect';
import ReportPage from '@/components/core/ReportPage';
import { useReportSubmission } from '@/components/core/ReportPage/useReportSubmission';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import { reportDateFieldErrors } from '@/utils/reportDateRange';

import type { ScalingExceptionReportRequest } from '@/services/reports.service';

const sortMap: Record<string, number> = {
  'Date of Scale': 1,
  'Scaler Licence Number': 2,
  'Scale Site Number': 3,
};

// Single source of truth for the sort default, so the initial state and onReset cannot drift apart
// (the Scale Site Register report had exactly that bug — Reset restored a different sort order).
const DEFAULT_PRIMARY_SORT = 'Date of Scale';

const SCALE_DATE_LABELS = { fromLabel: 'From Scale Date', toLabel: 'To Scale Date' };

const ScalingExceptionPage: FC = () => {
  const [regDist, setRegDist] = useState('');
  const [fromScaleDate, setFromScaleDate] = useState('');
  const [toScaleDate, setToScaleDate] = useState('');
  const [primarySort, setPrimarySort] = useState(DEFAULT_PRIMARY_SORT);
  const [secondarySort, setSecondarySort] = useState('');
  const { isLoading, error, success, outputParams, outputOptions, resetOutput, clearMessages, submit } =
    useReportSubmission({ downloadBaseName: 'Scaling-Exception' });

  // The window's errors, from its dates on every render, shown as nr-cbr shows them (useFieldErrors): a
  // date's once it has been left (then live as it is corrected), all of them on Send.
  const validation = useMemo(
    () => reportDateFieldErrors(fromScaleDate, toScaleDate, SCALE_DATE_LABELS),
    [fromScaleDate, toScaleDate],
  );
  const { shown: dateErrors, leave, submit: showAllErrors, reset: resetFieldErrors } = useFieldErrors(validation);

  const onReset = () => {
    setRegDist('');
    setFromScaleDate('');
    setToScaleDate('');
    setPrimarySort(DEFAULT_PRIMARY_SORT);
    setSecondarySort('');
    resetOutput();
    resetFieldErrors();
  };

  const payload: ScalingExceptionReportRequest = useMemo(() => ({
    regDist: regDist || 'ALL',
    fromDate: fromScaleDate || undefined,
    toDate: toScaleDate || undefined,
    primarySort: sortMap[primarySort] ?? 1,
    secondarySort: secondarySort ? sortMap[secondarySort] ?? 0 : 0,
    ...outputParams,
  }), [fromScaleDate, outputParams, primarySort, regDist, secondarySort, toScaleDate]);

  const handleSend = useCallback(async () => {
    clearMessages();

    // Validate BEFORE entering the loading state, so a rejected window never shows
    // "Report Generating...".
    if (!showAllErrors()) {
      return;
    }

    await submit((token) => API.reports.submitScalingExceptionReport(payload, token));
  }, [clearMessages, payload, showAllErrors, submit]);

  return (
    <ReportPage
      variant="criteria"
      title="Scaling Exception Report"
      subtitle="Description: This report lists exceptions that occured on the date of scale pertaining to authorizations for Scalers, Scale Sites, and a Scaler's relationship to a Scale Site."
      formClassName="scaling-exception-form"
      isLoading={isLoading}
      success={success}
      error={error}
      outputOptions={{
        ...outputOptions,
        onReset,
        onSend: handleSend,
        onSendRefused: showAllErrors,
        layout: 'form',
        showHeading: true,
      }}
      sortOrder={{
        layout: 'form',
        showHeading: true,
        options: [
          { value: 'Date of Scale', label: 'Date of Scale' },
          { value: 'Scaler Licence Number', label: 'Scaler Licence Number' },
          { value: 'Scale Site Number', label: 'Scale Site Number' },
        ],
        primarySort,
        onPrimarySortChange: setPrimarySort,
        secondarySort,
        onSecondarySortChange: setSecondarySort,
      }}
    >
      <div className="criteria-grid">
        <RegDistSelect value={regDist} onChange={setRegDist} hideLabel={false} labelText="Reg / Dist" disabled={isLoading} grouped />

        <div onBlur={() => leave('fromDate')}>
          <DateInput
            id="from-scale-date"
            value={fromScaleDate}
            onChange={(v: string) => setFromScaleDate(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="From Scale Date"
            labelText="From Scale Date"
            hideLabel={false}
            disabled={isLoading}
            invalid={Boolean(dateErrors.fromDate)}
            invalidText={dateErrors.fromDate}
          />
        </div>

        <div onBlur={() => leave('toDate')}>
          <DateInput
            id="to-scale-date"
            value={toScaleDate}
            onChange={(v: string) => setToScaleDate(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="To Scale Date"
            labelText="To Scale Date"
            hideLabel={false}
            disabled={isLoading}
            invalid={Boolean(dateErrors.toDate)}
            invalidText={dateErrors.toDate}
          />
        </div>
      </div>
    </ReportPage>
  );
};

export default ScalingExceptionPage;
