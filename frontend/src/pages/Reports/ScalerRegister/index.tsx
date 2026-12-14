import { type FC, useCallback, useMemo, useState } from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import RegDistSelect from '@/components/core/RegDistSelect';
import ReportPage from '@/components/core/ReportPage';
import { useReportSubmission } from '@/components/core/ReportPage/useReportSubmission';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import { reportDateFieldErrors } from '@/utils/reportDateRange';

import type { ScalerRegisterReportRequest } from '@/services/reports.service';

const primarySortMap: Record<string, number> = {
  'Scaler Last Name': 1,
  'License #': 2,
};

// Single source of truth for the sort default, so the initial state and onReset cannot drift apart
// (the Scale Site Register report had exactly that bug — Reset restored a different sort order).
const DEFAULT_PRIMARY_SORT = 'Scaler Last Name';

const toCode = (value: string) => value?.toUpperCase() || 'ALL';

// Status filters: "All" is a real choice (its own value), not a "Select…" placeholder, so the selects
// render no blank option.
const LICENCE_STATUS_OPTIONS = ['All', 'Cancelled', 'Expired', 'Suspended', 'Valid'].map((v) => ({ value: v, text: v }));
const AUTH_STATUS_OPTIONS = [
  { value: 'ALL', text: 'All' },
  { value: 'CANCELLED', text: 'Cancelled' },
  { value: 'EXPIRED', text: 'Expired' },
  { value: 'VALID', text: 'Valid' },
];
const APPOINTMENT_STATUS_OPTIONS = ['All', 'Cancelled', 'Expired', 'Valid'].map((v) => ({ value: v, text: v }));

const ScalerRegisterPage: FC = () => {
  const [regDist, setRegDist] = useState('');
  const [licenceStatus, setLicenceStatus] = useState('All');
  const [authStatus, setAuthStatus] = useState('ALL');
  const [appointmentStatus, setAppointmentStatus] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [primarySort, setPrimarySort] = useState(DEFAULT_PRIMARY_SORT);
  const [secondarySort, setSecondarySort] = useState('');
  const { isLoading, error, success, outputParams, outputOptions, resetOutput, clearMessages, submit } =
    useReportSubmission({ downloadBaseName: 'Scaler-Register' });

  // The window's errors, from its dates on every render, shown as nr-cbr shows them (useFieldErrors): a
  // date's once it has been left (then live as it is corrected), all of them on Send.
  const validation = useMemo(() => reportDateFieldErrors(fromDate, toDate), [fromDate, toDate]);
  const { shown: dateErrors, leave, submit: showAllErrors, reset: resetFieldErrors } = useFieldErrors(validation);

  const onReset = () => {
    setRegDist('');
    setLicenceStatus('All');
    setAuthStatus('ALL');
    setAppointmentStatus('All');
    setFromDate('');
    setToDate('');
    setPrimarySort(DEFAULT_PRIMARY_SORT);
    setSecondarySort('');
    resetOutput();
    resetFieldErrors();
  };

  const payload: ScalerRegisterReportRequest = useMemo(
    () => ({
      regDist: regDist || 'ALL',
      licenceStatus: toCode(licenceStatus),
      authStatus: authStatus || 'ALL',
      appointmentType: toCode(appointmentStatus),
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      primarySort: primarySortMap[primarySort] ?? 1,
      secondarySort: secondarySort ? primarySortMap[secondarySort] ?? 0 : 0,
      ...outputParams,
    }),
    [appointmentStatus, authStatus, fromDate, licenceStatus, outputParams, primarySort, regDist, secondarySort, toDate],
  );

  const handleSend = useCallback(async () => {
    clearMessages();

    // Validate BEFORE entering the loading state, so a rejected window never shows "Report Generating...".
    if (!showAllErrors()) {
      return;
    }

    await submit((token) => API.reports.submitScalerRegisterReport(payload, token));
  }, [clearMessages, payload, showAllErrors, submit]);

  return (
    <ReportPage
      variant="criteria"
      title="Scaler Register Report"
      subtitle="Description: This report lists all scalers, authorized or unauthorized, by District, Region or the whole Province and provides additional scaler licence and authorization details."
      formClassName="scaler-register-form"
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
          { value: 'Scaler Last Name', label: 'Scaler Last Name' },
          { value: 'License #', label: 'License #' },
        ],
        primarySort,
        onPrimarySortChange: setPrimarySort,
        secondarySort,
        onSecondarySortChange: setSecondarySort,
        disabled: isLoading,
      }}
    >
      <div className="criteria-grid">
        <RegDistSelect value={regDist} onChange={setRegDist} hideLabel={false} labelText="Reg / Dist" disabled={isLoading} grouped />

        <FormSelect
          id="licence-status"
          value={licenceStatus}
          onChange={setLicenceStatus}
          options={LICENCE_STATUS_OPTIONS}
          placeholder={null}
          disabled={isLoading}
          labelText="Licence Status"
        />

        <FormSelect
          id="auth-status"
          value={authStatus}
          onChange={setAuthStatus}
          options={AUTH_STATUS_OPTIONS}
          placeholder={null}
          disabled={isLoading}
          labelText="Authorization Status"
        />

        <FormSelect
          id="appointment-status"
          value={appointmentStatus}
          onChange={setAppointmentStatus}
          options={APPOINTMENT_STATUS_OPTIONS}
          placeholder={null}
          disabled={isLoading}
          labelText="Appointment Type Status"
        />

        <div onBlur={() => leave('fromDate')}>
          <DateInput
            id="from-date"
            value={fromDate}
            onChange={(v: string) => setFromDate(v)}
            disabled={isLoading}
            placeholder="YYYY-MM-DD"
            ariaLabel="From Date"
            labelText="From Date"
            hideLabel={false}
            invalid={Boolean(dateErrors.fromDate)}
            invalidText={dateErrors.fromDate}
          />
        </div>

        <div onBlur={() => leave('toDate')}>
          <DateInput
            id="to-date"
            value={toDate}
            onChange={(v: string) => setToDate(v)}
            disabled={isLoading}
            placeholder="YYYY-MM-DD"
            ariaLabel="To Date"
            labelText="To Date"
            hideLabel={false}
            invalid={Boolean(dateErrors.toDate)}
            invalidText={dateErrors.toDate}
          />
        </div>
      </div>
    </ReportPage>
  );
};

export default ScalerRegisterPage;
