import { type FC, useCallback, useEffect, useMemo, useState } from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import MultiValueInput from '@/components/core/MultiValueInput';
import RegDistSelect from '@/components/core/RegDistSelect';
import ReportPage from '@/components/core/ReportPage';
import { useReportSubmission } from '@/components/core/ReportPage/useReportSubmission';
import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { useLovOptions } from '@/hooks/useLovOptions';
import API from '@/services/APIs';
import { dedupeCaseInsensitive } from '@/utils/dedupeCaseInsensitive';
import { requiredLabelIf } from '@/utils/requiredLabel';
import { reportDateFieldErrors } from '@/utils/reportDateRange';

import type { StaticLov } from '@/services/lov.service';
import type { MarkSiteDesignationReportRequest } from '@/services/reports.service';
// The two date windows on this screen are ALL-OR-NOTHING: legacy `MarkSiteDesignationReportBo.validateDates`
// raised `errors.mark_site_eff_date_both` / `errors.mark_site_exp_date_both` when exactly one half of a pair
// was filled. This is the only screen legacy applied that rule to, hence the opt-in flag rather than a change
// to the shared helper's defaults. Hoisted to module scope so the rule set and labels stay stable (they feed
// the validation memo below).
const EFFECTIVE_WINDOW = {
  fromLabel: 'Effective Date (From)',
  toLabel: 'Effective Date (To)',
  pairedRequired: true,
} as const;

const EXPIRY_WINDOW = {
  fromLabel: 'Expiry Date (From)',
  toLabel: 'Expiry Date (To)',
  pairedRequired: true,
} as const;

// Legacy capped each mark / site box at 12 characters (markSiteDesignation.jsp). The cap also keeps an over-long
// mark off /timber-marks/exists, whose 20-character limit would refuse it with a 400 (shown here as "could not
// verify") instead of flagging it on its field as not existing.
const MARK_SITE_MAX_LENGTH = 12;

const MARK_OR_SITE_OPTIONS = [
  { value: 'MARK', text: 'Mark' },
  { value: 'SITE', text: 'Site' },
];

const MarkSiteDesignationPage: FC = () => {
  const [regDist, setRegDist] = useState('');
  const [markOrSite, setMarkOrSite] = useState<'MARK' | 'SITE'>('MARK');
  const [specificValues, setSpecificValues] = useState<string[]>([]);
  const [markExceptions, setMarkExceptions] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [expiryFrom, setExpiryFrom] = useState('');
  const [expiryTo, setExpiryTo] = useState('');
  const { userToken } = useAuth();
  const [invalidSiteMarks, setInvalidSiteMarks] = useState<string[]>([]);
  const { isLoading, error, setError, success, outputParams, outputOptions, resetOutput, clearMessages, submit } =
    useReportSubmission({ downloadBaseName: 'Mark-Site-Designation' });

  const loadStaticLov = useCallback(async () => {
    const token = await userToken();
    return API.lov.getStaticLov(undefined, token);
  }, [userToken]);

  const { data: staticLovs, isLoading: isLoadingStaticLovs } = useLovOptions<StaticLov>(
    loadStaticLov,
    {
      errorMessage: 'Could not load mark exemptions.',
      cacheKey: 'static-lov:all',
    },
  );

  const markExceptionOptions = useMemo(() => (staticLovs ?? [])
    .filter((opt) => String(opt.tableKey ?? '').toUpperCase() === 'EXEMPT_MARK_METHOD_CODE')
    .filter((opt) => opt.code)
    .map((opt) => ({
      value: String(opt.code ?? '').trim(),
      text: String(opt.description ?? '').trim(),
    })), [staticLovs]);

  // TWO independent windows on this screen, each naming its own fields, because a generic "To Date must be
  // on or after From Date." could not tell the user which window is wrong. Their errors come from the dates
  // on every render and show as nr-cbr shows them (useFieldErrors): a date's once it has been left (then
  // live as it is corrected), all of them on Send.
  const validation = useMemo(
    () => ({
      ...reportDateFieldErrors(effectiveFrom, effectiveTo, EFFECTIVE_WINDOW, {
        from: 'effectiveFrom',
        to: 'effectiveTo',
      }),
      ...reportDateFieldErrors(expiryFrom, expiryTo, EXPIRY_WINDOW, { from: 'expiryFrom', to: 'expiryTo' }),
    }),
    [effectiveFrom, effectiveTo, expiryFrom, expiryTo],
  );
  const { shown: dateErrors, leave, submit: showAllErrors, reset: resetFieldErrors } = useFieldErrors(validation);

  // Drop the "does not exist" flags as soon as the entered values (or the Mark/Site toggle) change,
  // so a corrected value clears its red state without waiting for the next Send.
  useEffect(() => {
    setInvalidSiteMarks([]);
  }, [specificValues, markOrSite]);

  const onReset = () => {
    setRegDist('');
    setMarkOrSite('MARK');
    setSpecificValues([]);
    setMarkExceptions('');
    setEffectiveFrom('');
    setEffectiveTo('');
    setExpiryFrom('');
    setExpiryTo('');
    resetOutput();
    resetFieldErrors();
    setInvalidSiteMarks([]);
  };

  const normalizedSpecificValues = useMemo(
    () => dedupeCaseInsensitive(
      specificValues
        .map((value) => value.trim())
        .filter(Boolean),
    ).slice(0, 6),
    [specificValues],
  );

  const payload: MarkSiteDesignationReportRequest = useMemo(() => ({
    regDist: regDist || 'ALL',
    markOrSite,
    markExemption: markExceptions || undefined,
    effectiveFrom: effectiveFrom || undefined,
    effectiveTo: effectiveTo || undefined,
    expiryFrom: expiryFrom || undefined,
    expiryTo: expiryTo || undefined,
    siteMark1: normalizedSpecificValues[0] || undefined,
    siteMark2: normalizedSpecificValues[1] || undefined,
    siteMark3: normalizedSpecificValues[2] || undefined,
    siteMark4: normalizedSpecificValues[3] || undefined,
    siteMark5: normalizedSpecificValues[4] || undefined,
    siteMark6: normalizedSpecificValues[5] || undefined,
    ...outputParams,
  }), [
    effectiveFrom,
    effectiveTo,
    expiryFrom,
    expiryTo,
    markExceptions,
    markOrSite,
    regDist,
    normalizedSpecificValues,
    outputParams,
  ]);

  const handleSend = useCallback(async () => {
    clearMessages();

    // Validate BOTH windows before entering the loading state.
    if (!showAllErrors()) {
      return;
    }

    // Referential check (legacy MarkSiteDesignationReportBo.validateSitesAndMarks): each entered value
    // must resolve to a scale site OR a hauling mark authority; flag the ones that are neither.
    // A thrown lookup here means validation could not RUN — distinct from the report itself
    // failing (legacy surfaced these separately), so it gets its own message and never reads
    // as a report failure.
    const checkSitesAndMarks = async (token: string | undefined) => {
      let siteMarkChecks: { value: string; exists: boolean }[];
      try {
        siteMarkChecks = await Promise.all(
          normalizedSpecificValues.map(async (value) => {
            // Site side mirrors legacy ScaleSiteDelegate.findBySiteId, an exact read: the search endpoint
            // matches partially, so require an exact id hit rather than any row.
            const sites = await API.scaleSites.searchScaleSites({ scaleSiteIdNmbr: value }, token);
            const siteExists = sites.some(
              (site) => String(site.scaleSiteIdNmbr ?? '').trim().toUpperCase() === value.toUpperCase(),
            );
            if (siteExists) {
              return { value, exists: true };
            }
            // Mark side mirrors legacy HaulingMarkAuthorityDelegate.findByTimberMark which — despite its name —
            // searches HAULING_AUTHORITY, so any real timber mark counts, designated or not. (This used to search
            // the hauling-mark-authorization view and refused real marks with no designation: defects.md #4.)
            const exists = await API.timberMarks.timberMarkExists(value, token);
            return { value, exists };
          }),
        );
      } catch {
        setError('Unable to verify the entered sites and marks. Please try again.');
        return false;
      }
      const missing = siteMarkChecks.filter((m) => !m.exists).map((m) => m.value);
      if (missing.length > 0) {
        setInvalidSiteMarks(missing);
        return false;
      }
      setInvalidSiteMarks([]);
      return true;
    };

    await submit(
      (token) => API.reports.submitMarkSiteDesignationReport(payload, token),
      { checks: checkSitesAndMarks },
    );
  }, [clearMessages, normalizedSpecificValues, payload, setError, showAllErrors, submit]);

  const specificLabel = markOrSite === 'MARK' ? 'Specific Timber Marks' : 'Scale Site #';

  // One "does not exist" line per offending value, matching the legacy field-level message.
  const siteMarkInvalidText = invalidSiteMarks.length
    ? invalidSiteMarks.map((value) => `A Site nor Timbermark for ${value} exist in the system.`).join(' ')
    : undefined;

  return (
    <ReportPage
      variant="criteria"
      title="Mark Site Designation Report"
      subtitle="Description: This report lists all designations by Timber Mark and or Scale Sites"
      formClassName="mark-site-designation-form"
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
        <RegDistSelect value={regDist} onChange={setRegDist} hideLabel={false} labelText="Reg / Dist" disabled={isLoading} grouped />

        <FormSelect
          id="mark-or-site"
          value={markOrSite}
          onChange={(value) => setMarkOrSite(value as 'MARK' | 'SITE')}
          options={MARK_OR_SITE_OPTIONS}
          placeholder={null}
          labelText="Timber Mark or Scale Site #"
          disabled={isLoading}
        />

        <MultiValueInput
          id="specific-values"
          label={specificLabel}
          values={specificValues}
          onChange={setSpecificValues}
          placeholder={markOrSite === 'MARK' ? 'Enter a timber mark' : 'Enter a scale site #'}
          maxItems={6}
          maxLength={MARK_SITE_MAX_LENGTH}
          disabled={isLoading}
          invalidValues={invalidSiteMarks}
          invalidText={siteMarkInvalidText}
        />

        {/* A filter: blank is "All" (no filter), not "Select…". */}
        <FormSelect
          id="mark-exceptions"
          value={markExceptions}
          onChange={setMarkExceptions}
          options={markExceptionOptions}
          placeholder="All"
          optionsReady={!isLoadingStaticLovs}
          labelText="Mark Exemptions"
          disabled={isLoading || isLoadingStaticLovs}
        />

        {/*
          Each date window is all-or-nothing (EFFECTIVE_WINDOW / EXPIRY_WINDOW `pairedRequired`): once one
          half is filled the other is required, so it carries the asterisk from then on — and only then.
        */}
        <div onBlur={() => leave('effectiveFrom')}>
          <DateInput
            id="effective-from"
            value={effectiveFrom}
            onChange={(v: string) => setEffectiveFrom(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="Effective From Date"
            labelText={requiredLabelIf(Boolean(effectiveTo), 'Effective Date (From)')}
            hideLabel={false}
            disabled={isLoading}
            invalid={Boolean(dateErrors.effectiveFrom)}
            invalidText={dateErrors.effectiveFrom}
          />
        </div>
        <div onBlur={() => leave('effectiveTo')}>
          <DateInput
            id="effective-to"
            value={effectiveTo}
            onChange={(v: string) => setEffectiveTo(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="Effective To Date"
            labelText={requiredLabelIf(Boolean(effectiveFrom), 'Effective Date (To)')}
            hideLabel={false}
            disabled={isLoading}
            invalid={Boolean(dateErrors.effectiveTo)}
            invalidText={dateErrors.effectiveTo}
          />
        </div>

        <div onBlur={() => leave('expiryFrom')}>
          <DateInput
            id="expiry-from"
            value={expiryFrom}
            onChange={(v: string) => setExpiryFrom(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="Expiry From Date"
            labelText={requiredLabelIf(Boolean(expiryTo), 'Expiry Date (From)')}
            hideLabel={false}
            disabled={isLoading}
            invalid={Boolean(dateErrors.expiryFrom)}
            invalidText={dateErrors.expiryFrom}
          />
        </div>
        <div onBlur={() => leave('expiryTo')}>
          <DateInput
            id="expiry-to"
            value={expiryTo}
            onChange={(v: string) => setExpiryTo(v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="Expiry To Date"
            labelText={requiredLabelIf(Boolean(expiryFrom), 'Expiry Date (To)')}
            hideLabel={false}
            disabled={isLoading}
            invalid={Boolean(dateErrors.expiryTo)}
            invalidText={dateErrors.expiryTo}
          />
        </div>
      </div>
    </ReportPage>
  );
};

export default MarkSiteDesignationPage;
