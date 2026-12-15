import { type FC, useCallback, useMemo, useState } from 'react';

import DateInput from '@/components/core/DateInput';
import RegDistSelect from '@/components/core/RegDistSelect';
import ReportPage from '@/components/core/ReportPage';
import { type ReportSubmitResult, useReportSubmission } from '@/components/core/ReportPage/useReportSubmission';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { requiredLabelIf } from '@/utils/requiredLabel';
import { reportDateFieldErrors } from '@/utils/reportDateRange';

/**
 * The parameter set shared by every Reg/Dist + date-window report. All three callers post exactly
 * these fields, so the payload is built here rather than in each page.
 */
export type RegDistDateRangeReportRequest = {
  regDist: string;
  fromDate?: string;
  toDate?: string;
  outputFormat: 'PDF' | 'XLS';
  emailRecipient?: string;
  preview: boolean;
};

/** Cross-field date rules; omit for a report whose window is optional and uncapped. */
export type ReportDateRules = { required: boolean; maxYears: number };

type Props = {
  title: string;
  subtitle: string;
  formClassName: string;
  /** Base name for the downloaded file, e.g. `District-Check-Scale-Performance`. */
  downloadBaseName: string;
  /**
   * Date-window rules. When supplied, From/To are marked required and checked against them;
   * when omitted the window is optional and only the ordering rule applies.
   */
  dateRules?: ReportDateRules;
  submit: (
    payload: RegDistDateRangeReportRequest,
    token: string | undefined,
  ) => Promise<ReportSubmitResult>;
};

/**
 * The shared Reg/Dist + From/To report screen. District Check Scale Performance, District Site
 * Inspection Performance and Scaling Administration are the same form over the same payload; only
 * their titles, endpoint and date rules differ.
 */
const RegDistDateRangeReport: FC<Props> = ({
  title,
  subtitle,
  formClassName,
  downloadBaseName,
  dateRules,
  submit,
}) => {
  const [regDist, setRegDist] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  // `submit` is this component's prop (the endpoint to post to); the hook's runner is `submitReport`.
  const { isLoading, error, success, outputParams, outputOptions, resetOutput, clearMessages, submit: submitReport } =
    useReportSubmission({ downloadBaseName });

  // The window's errors, from its values on every render, shown as nr-cbr shows them (useFieldErrors):
  // a date's once it has been left (and from then on as it is corrected), all of them on Send. Keyed
  // on the rule *values*, not the object: a caller writing `dateRules={{ required: true, maxYears: 1 }}`
  // inline hands over a new object every render.
  const dateRulesRequired = dateRules?.required;
  const dateRulesMaxYears = dateRules?.maxYears;
  const validation = useMemo(() => {
    const rules =
      dateRulesRequired === undefined || dateRulesMaxYears === undefined
        ? undefined
        : { required: dateRulesRequired, maxYears: dateRulesMaxYears };
    return reportDateFieldErrors(fromDate, toDate, rules);
  }, [dateRulesRequired, dateRulesMaxYears, fromDate, toDate]);
  const { shown: dateErrors, leave, submit: showAllErrors, reset: resetFieldErrors } = useFieldErrors(validation);

  const onReset = () => {
    setRegDist('');
    setFromDate('');
    setToDate('');
    resetFieldErrors();
    resetOutput();
  };

  const payload: RegDistDateRangeReportRequest = useMemo(
    () => ({
      regDist: regDist || 'ALL',
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      ...outputParams,
    }),
    [fromDate, outputParams, regDist, toDate],
  );

  const handleSend = useCallback(async () => {
    clearMessages();

    // Validate BEFORE entering the loading state, so a rejected window never shows
    // "Report Generating...".
    if (!showAllErrors()) {
      return;
    }

    await submitReport((token) => submit(payload, token));
  }, [clearMessages, payload, showAllErrors, submit, submitReport]);

  const datesRequired = Boolean(dateRules?.required);

  return (
    <ReportPage
      variant="criteria"
      title={title}
      subtitle={subtitle}
      formClassName={formClassName}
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
    >
      <div className="criteria-grid">
        <RegDistSelect
          value={regDist}
          onChange={setRegDist}
          hideLabel={false}
          labelText="Reg / Dist"
          disabled={isLoading}
          grouped
        />

        <div onBlur={() => leave('fromDate')}>
          <DateInput
            id="from-date"
            value={fromDate}
            onChange={(v: string) => setFromDate(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="From Date"
            labelText={requiredLabelIf(datesRequired, 'From Date')}
            hideLabel={false}
            disabled={isLoading}
            invalid={Boolean(dateErrors.fromDate)}
            invalidText={dateErrors.fromDate}
          />
        </div>

        <div onBlur={() => leave('toDate')}>
          <DateInput
            id="to-date"
            value={toDate}
            onChange={(v: string) => setToDate(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="To Date"
            labelText={requiredLabelIf(datesRequired, 'To Date')}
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

export default RegDistDateRangeReport;
