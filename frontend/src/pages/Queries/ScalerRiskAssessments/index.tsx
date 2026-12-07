import { Select, SelectItem, TextInput } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import React, { useCallback, useMemo, useState } from 'react';

import ClientLocCombo from '@/components/core/ClientLocCombo';
import DistrictSelect from '@/components/core/DistrictSelect';
import PermissionLink from '@/components/core/PermissionLink';
import type { SearchResultsColumn } from '@/components/core/SearchResultsTable';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import { useLovOptions } from '@/hooks/useLovOptions';
import usePersistentState from '@/hooks/usePersistentState';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type {
  ScalerRiskAssessmentSearchParams,
  ScalerRiskAssessmentSearchResult,
  ScalerRiskAssessmentSortColumn,
} from '@/services/scalerRiskAssessments.service';
import { extractApiError } from '@/utils/extractApiError';
import { formatRatio } from '@/utils/formatRatio';
import { sortParams, type SortOrder } from '@/utils/headerSort';
import { getRiskLevelPillClass, mapStaticLovOptions, trimToUndefined } from '@/utils/queryUtils';

import RiskAssessmentSearchLayout from '../riskAssessments/RiskAssessmentSearchLayout';
import {
  RISK_ASSESSMENT_DEFAULT_PAGE_SIZE,
  RISK_ASSESSMENT_PAGE_SIZES,
} from '../riskAssessments/riskAssessmentSearchPaging';

import './index.scss';

type ScalerRiskSearchForm = {
  riskQuestionnaireId: string;
  riskTypeCode: string;
  completeInd: string;
  scalerLicenceNo: string;
  orgUnitNo: string;
  clientNumber: string;
  clientLocnCode: string;
  scalerLicenceTypeCode: string;
};

const DEFAULT_FORM: ScalerRiskSearchForm = {
  riskQuestionnaireId: '',
  riskTypeCode: '',
  completeInd: '',
  scalerLicenceNo: '',
  orgUnitNo: '',
  clientNumber: '',
  clientLocnCode: '00',
  scalerLicenceTypeCode: '',
};

const renderAssessmentLink = (row: ScalerRiskAssessmentSearchResult) => {
  const id = row.riskQuestionnaireId;
  if (id == null) {
    return '';
  }
  return (
    <PermissionLink
      permission={PERMISSIONS.SCALER_RISK_ASSESSMENT_READ}
      to={`/scaler-risk-assessments/view/${id}`}
    >
      {String(id)}
    </PermissionLink>
  );
};

const renderLevel = (row: ScalerRiskAssessmentSearchResult) => {
  const display = row.codeDescription ?? row.riskTypeCode ?? '';
  const pillClass = getRiskLevelPillClass(row.riskTypeCode);
  return pillClass ? <span className={pillClass}>{display}</span> : display;
};

const renderLicenceLink = (row: ScalerRiskAssessmentSearchResult) => {
  const licenceNo = row.scalerLicenceNo;
  if (!licenceNo) {
    return '';
  }
  return (
    <PermissionLink
      permission={PERMISSIONS.SCALER_READ}
      to={`/scalers/view/${encodeURIComponent(licenceNo)}`}
    >
      {licenceNo}
    </PermissionLink>
  );
};

/** The results' columns, each sorted in the database by its `ScalerRiskAssessmentSortColumn`. */
const COLUMNS: SearchResultsColumn<ScalerRiskAssessmentSearchResult, ScalerRiskAssessmentSortColumn>[] = [
  { column: 'ASSESSMENT_ID', label: 'Assessment ID', value: renderAssessmentLink },
  {
    column: 'RATING',
    label: 'Rating / Max Rating',
    value: (r) => formatRatio(r.riskRating, r.maxRiskRating),
  },
  { column: 'RESPONSES', label: 'Responses / Questions', value: (r) => formatRatio(r.numResp, r.questCount) },
  { column: 'LEVEL', label: 'Level', value: renderLevel },
  {
    column: 'RANGE',
    label: 'Range',
    value: (r) =>
      r.rangeLowValue != null && r.rangeHighValue != null ? `${r.rangeLowValue}-${r.rangeHighValue}` : '',
  },
  { column: 'VERSION', label: 'Ver.', value: (r) => (r.versionNo != null ? String(r.versionNo) : '') },
  { column: 'LICENCE_NUMBER', label: 'Licence #', value: renderLicenceLink },
  { column: 'SCALER_CLIENT', label: 'Scaler (Client / Loc)', value: (r) => r.scalerClientLoc },
  { column: 'REG_DIST', label: 'Reg / Dist', value: (r) => r.orgUnitName },
  { column: 'CLIENT_NAME', label: 'Client Name', value: (r) => r.clientName },
];

const ScalerRiskAssessmentsPage: React.FC = () => {
  const { userToken } = useAuth();

  // Persisted across navigation so the criteria, sort and paging remain in place when the user opens
  // an assessment and returns.
  const [formData, setFormData] = usePersistentState<ScalerRiskSearchForm>(
    'scalerRiskQuery.formData',
    DEFAULT_FORM,
  );
  // The criteria the current results belong to — a snapshot taken when Search was pressed, so editing
  // a field after a search neither runs a query per keystroke nor changes what the visible results
  // claim to be. `undefined` means no search has been run, which keeps the table off the screen.
  // Persisted (not the rows), so returning to the page re-fetches fresh data.
  const [submitted, setSubmitted] = usePersistentState<ScalerRiskAssessmentSearchParams | undefined>(
    'scalerRiskQuery.lastSearchParams',
    undefined,
  );
  const hasSearched = submitted !== undefined;

  const [page, setPage] = usePersistentState('scalerRiskQuery.page', 0);
  const [storedPageSize, setPageSize] = usePersistentState(
    'scalerRiskQuery.pageSize',
    RISK_ASSESSMENT_DEFAULT_PAGE_SIZE,
  );
  // A size saved before the choices changed (10) falls back to the default.
  const pageSize = RISK_ASSESSMENT_PAGE_SIZES.includes(storedPageSize)
    ? storedPageSize
    : RISK_ASSESSMENT_DEFAULT_PAGE_SIZE;
  // The headers the results are sorted by, most significant first (nr-cbr's multi-column header
  // sort, done in the database). Kept across new searches; cleared by Clear.
  const [sort, setSort] = usePersistentState<SortOrder<ScalerRiskAssessmentSortColumn>>(
    'scalerRiskQuery.sortOrder',
    [],
  );
  // Bumped by Search, so pressing it again with the same criteria re-runs the query.
  const [searchRun, setSearchRun] = useState(0);

  // One page at a time, paged, sorted and counted in the database (as Scale Site Search): any change
  // of criteria, page, page size or sort is a different query.
  const query = useQuery({
    queryKey: ['scalerRiskAssessmentSearch', submitted, page, pageSize, sort, searchRun],
    queryFn: async () => {
      const token = await userToken();
      return API.scalerRiskAssessments.searchScalerRiskAssessmentsPage(
        submitted ?? {},
        { pageNumber: page, pageSize, ...sortParams(sort) },
        token,
      );
    },
    enabled: hasSearched,
    retry: false,
  });
  // A failed search is cleared from view by its banner's close button, until the next search.
  const [errorDismissed, setErrorDismissed] = useState(false);
  const searchFailed = query.isError && !errorDismissed;

  const loadRiskLevelLov = useCallback(async () => {
    const token = await userToken();
    return API.lov.getStaticLov({ tableKey: 'RISK_TYPE_CODE' }, token);
  }, [userToken]);

  const loadScalerLicenceTypeLov = useCallback(async () => {
    const token = await userToken();
    return API.lov.getStaticLov({ tableKey: 'SCALER_LICENCE_TYPE_CODE' }, token);
  }, [userToken]);

  const {
    data: riskLevelLov,
    isLoading: isLoadingRiskLevelLov,
    error: riskLevelLovError,
  } = useLovOptions<StaticLov>(loadRiskLevelLov, {
    errorMessage: 'Could not load risk level options.',
    cacheKey: 'risk-type-code-lov',
  });

  const {
    data: scalerLicenceTypeLov,
    isLoading: isLoadingScalerLicenceTypeLov,
    error: scalerLicenceTypeLovError,
  } = useLovOptions<StaticLov>(loadScalerLicenceTypeLov, {
    errorMessage: 'Could not load licence type options.',
    cacheKey: 'scaler-licence-type-lov',
  });

  const riskLevelOptions = useMemo(() => mapStaticLovOptions(riskLevelLov ?? []), [riskLevelLov]);
  const scalerLicenceTypeOptions = useMemo(
    () => mapStaticLovOptions(scalerLicenceTypeLov ?? []),
    [scalerLicenceTypeLov],
  );

  const isLovLoading = isLoadingRiskLevelLov || isLoadingScalerLicenceTypeLov;
  const lovError = riskLevelLovError || scalerLicenceTypeLovError;
  const isBusy = isLovLoading || query.isFetching;

  const serverError = searchFailed
    ? extractApiError(query.error, 'An error occurred while searching. Please try again.')
    : null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  /** A header click (nr-cbr): add the column ascending, flip it to descending, then drop it. */
  const handleSortChange = (next: SortOrder<ScalerRiskAssessmentSortColumn>) => {
    setSort(next);
    // Back to the first page: page 4 in one order is a different twenty assessments in another.
    setPage(0);
  };

  const doSearch = () => {
    setErrorDismissed(false);
    setPage(0);
    const params: ScalerRiskAssessmentSearchParams = {
      riskQuestionnaireId: trimToUndefined(formData.riskQuestionnaireId),
      riskTypeCode: trimToUndefined(formData.riskTypeCode),
      completeInd: trimToUndefined(formData.completeInd) as 'Y' | 'N' | undefined,
      scalerLicenceNo: trimToUndefined(formData.scalerLicenceNo),
      orgUnitNo: trimToUndefined(formData.orgUnitNo) ? Number(formData.orgUnitNo) : undefined,
      clientNumber: trimToUndefined(formData.clientNumber),
      scalerLicenceTypeCode: trimToUndefined(formData.scalerLicenceTypeCode) as 'SCS' | 'WA' | undefined,
    };
    // The rows are ordered by the results' headers (assessment ID when none is chosen).
    setSubmitted(params);
    setSearchRun((run) => run + 1);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch();
  };

  const handleReset = () => {
    setFormData(DEFAULT_FORM);
    setSubmitted(undefined);
    setPage(0);
    setPageSize(RISK_ASSESSMENT_DEFAULT_PAGE_SIZE);
    setSort([]);
    setErrorDismissed(false);
  };

  return (
    <RiskAssessmentSearchLayout
      pageClassName="scaler-risk-assessment-page"
      formClassName="scaler-risk-assessment-form"
      notificationClassName="scaler-risk-assessment-notification"
      resultsClassName="scaler-risk-assessment-results"
      title="Scaler Risk Assessment Search"
      subtitle="Search scaler risk assessments by parameters."
      breadCrumbs={[{ name: 'Queries', path: '/client' }]}
      lovError={lovError}
      serverError={serverError}
      onDismissServerError={() => setErrorDismissed(true)}
      hasSearched={hasSearched}
      resultsTitle="Scaler Risk Assessments"
      disabled={isBusy}
      riskQuestionnaireId={formData.riskQuestionnaireId}
      riskTypeCode={formData.riskTypeCode}
      completeInd={formData.completeInd}
      riskLevelOptions={riskLevelOptions}
      onInputChange={handleInputChange}
      onSubmit={handleSubmit}
      onReset={handleReset}
      results={{
        testId: 'scaler-risk-assessment-search',
        emptyText: 'No scaler risk assessments found.',
        columns: COLUMNS,
        rows: query.data?.content ?? [],
        rowKey: (row) => String(row.riskQuestionnaireId ?? ''),
        totalItems: query.data?.totalElements ?? 0,
        loading: query.isFetching,
        error: query.isError,
        page,
        pageSize,
        onPageChange: ({ page: nextPage, pageSize: nextPageSize }) => {
          // A new page size starts again at page one.
          setPage(nextPageSize !== pageSize ? 0 : nextPage - 1);
          setPageSize(nextPageSize);
        },
        sort,
        onSortChange: handleSortChange,
      }}
    >
      <TextInput
        id="scalerLicenceNo"
        name="scalerLicenceNo"
        labelText="Licence #"
        value={formData.scalerLicenceNo}
        onChange={handleInputChange}
        disabled={isBusy}
      />

      <DistrictSelect
        id="orgUnitNo"
        value={formData.orgUnitNo}
        onChange={(value) => setFormData((prev) => ({ ...prev, orgUnitNo: value }))}
        hideLabel={false}
        labelText="Reg / Dist"
        placeholder="Any district"
        disabled={isBusy}
      />

      {/* nr-cbr's type-ahead client picker, in one grid column as the other criteria. A scaler is
          always client location 00, so only location-00 clients are suggested. */}
      <div className="scaler-risk-assessment__client-loc">
        <ClientLocCombo
          id="clientNumber"
          titleText="Scaler (Client / Loc)"
          clientNumber={formData.clientNumber}
          clientLocnCode={formData.clientLocnCode}
          fixedLocnCode="00"
          onChange={(clientNumber, clientLocnCode) =>
            setFormData((prev) => ({ ...prev, clientNumber, clientLocnCode }))
          }
        />
      </div>

      <Select
        id="scalerLicenceTypeCode"
        name="scalerLicenceTypeCode"
        labelText="Licence Type"
        value={formData.scalerLicenceTypeCode}
        onChange={handleInputChange}
        disabled={isBusy}
      >
        <SelectItem value="" text="" />
        {scalerLicenceTypeOptions.map((option) => (
          <SelectItem key={option.value} value={option.value} text={option.label} />
        ))}
      </Select>
    </RiskAssessmentSearchLayout>
  );
};

export default ScalerRiskAssessmentsPage;
