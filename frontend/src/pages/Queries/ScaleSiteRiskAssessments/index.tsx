import { TextInput } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import React, { useCallback, useMemo, useState } from 'react';

import ClientLocCombo from '@/components/core/ClientLocCombo';
import DistrictSelect from '@/components/core/DistrictSelect';
import PermissionLink from '@/components/core/PermissionLink';
import type { SearchResultsColumn } from '@/components/core/SearchResultsTable';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import { useLovOptions } from '@/hooks/useLovOptions';
import usePersistentState from '@/hooks/usePersistentState';
import API from '@/services/APIs';
import type { ScaleMethodTypeLov, StaticLov } from '@/services/lov.service';
import type {
  ScaleSiteRiskAssessmentSearchParams,
  ScaleSiteRiskAssessmentSearchResult,
  ScaleSiteRiskAssessmentSortColumn,
} from '@/services/scaleSiteRiskAssessments.service';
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

type MethodTypeOption = { code: string; description: string };

type ScaleSiteRiskSearchForm = {
  riskQuestionnaireId: string;
  riskTypeCode: string;
  completeInd: string;
  scaleSiteIdNmbr: string;
  orgUnitNo: string;
  methodTypes: MethodTypeOption[];
  siteName: string;
  ownerClientNumber: string;
  ownerClientLocnCode: string;
};

const DEFAULT_FORM: ScaleSiteRiskSearchForm = {
  riskQuestionnaireId: '',
  riskTypeCode: '',
  completeInd: '',
  scaleSiteIdNmbr: '',
  orgUnitNo: '',
  methodTypes: [],
  siteName: '',
  ownerClientNumber: '',
  ownerClientLocnCode: '',
};

const toOwnerClientDisplay = (
  ownerClientNumber?: string | null,
  ownerClientLocnCode?: string | null,
): string => {
  if (!ownerClientNumber && !ownerClientLocnCode) {
    return '';
  }
  return `${ownerClientNumber ?? ''} / ${ownerClientLocnCode ?? ''}`;
};

const renderAssessmentLink = (row: ScaleSiteRiskAssessmentSearchResult) => {
  const id = row.riskQuestionnaireId;
  if (id == null) {
    return '';
  }
  return (
    <PermissionLink
      permission={PERMISSIONS.SCALE_SITE_RISK_ASSESSMENT_READ}
      to={`/scale-site-risk-assessments/view/${id}`}
    >
      {String(id)}
    </PermissionLink>
  );
};

const renderLevel = (row: ScaleSiteRiskAssessmentSearchResult) => {
  const display = row.codeDescription ?? row.riskTypeCode ?? '';
  const pillClass = getRiskLevelPillClass(row.riskTypeCode);
  return pillClass ? <span className={pillClass}>{display}</span> : display;
};

const renderSiteLink = (row: ScaleSiteRiskAssessmentSearchResult) => {
  const site = row.scaleSiteIdNmbr ? String(row.scaleSiteIdNmbr) : '';
  if (!site) {
    return '';
  }
  return (
    <PermissionLink
      permission={PERMISSIONS.SCALE_SITE_READ}
      to={`/scale-sites/view/${encodeURIComponent(site)}`}
      title="Scale Site Record"
    >
      {site}
    </PermissionLink>
  );
};

/** The results' columns, each sorted in the database by its `ScaleSiteRiskAssessmentSortColumn`. */
const COLUMNS: SearchResultsColumn<ScaleSiteRiskAssessmentSearchResult, ScaleSiteRiskAssessmentSortColumn>[] =
  [
    { column: 'ASSESSMENT_ID', label: 'Assessment ID', value: renderAssessmentLink },
    {
      column: 'RATING',
      label: 'Rating / Max Rating',
      value: (r) => formatRatio(r.riskRating, r.maxRiskRating),
    },
    {
      column: 'RESPONSES',
      label: 'Responses / Questions',
      value: (r) => formatRatio(r.numResp, r.questCount),
    },
    { column: 'LEVEL', label: 'Level', value: renderLevel },
    {
      column: 'RANGE',
      label: 'Range',
      value: (r) =>
        r.rangeLowValue != null && r.rangeHighValue != null ? `${r.rangeLowValue}-${r.rangeHighValue}` : '',
    },
    { column: 'VERSION', label: 'Ver.', value: (r) => (r.versionNo != null ? String(r.versionNo) : '') },
    { column: 'SITE_NUMBER', label: 'Scale Site #', value: renderSiteLink },
    { column: 'SITE_NAME', label: 'Scale Site Name', value: (r) => r.siteName },
    { column: 'REG_DIST', label: 'Reg / Dist', value: (r) => r.district },
    { column: 'SITE_TYPE', label: 'Site Type', value: (r) => r.methodTypeCodeName },
    {
      column: 'SITE_OWNER',
      label: 'Site Owner (Client / Loc)',
      value: (r) => toOwnerClientDisplay(r.ownerClientNumber, r.ownerClientLocnCode),
    },
  ];

const ScaleSiteRiskAssessmentsPage: React.FC = () => {
  const { userToken } = useAuth();

  // Persisted across navigation so the criteria, sort and paging remain in place when the user opens
  // an assessment and returns.
  const [formData, setFormData] = usePersistentState<ScaleSiteRiskSearchForm>(
    'scaleSiteRiskQuery.formData',
    DEFAULT_FORM,
  );
  // The criteria the current results belong to — a snapshot taken when Search was pressed, so editing
  // a field after a search neither runs a query per keystroke nor changes what the visible results
  // claim to be. `undefined` means no search has been run, which keeps the table off the screen.
  // Persisted (not the rows), so returning to the page re-fetches fresh data.
  const [submitted, setSubmitted] = usePersistentState<ScaleSiteRiskAssessmentSearchParams | undefined>(
    'scaleSiteRiskQuery.lastSearchParams',
    undefined,
  );
  const hasSearched = submitted !== undefined;

  const [page, setPage] = usePersistentState('scaleSiteRiskQuery.page', 0);
  const [storedPageSize, setPageSize] = usePersistentState(
    'scaleSiteRiskQuery.pageSize',
    RISK_ASSESSMENT_DEFAULT_PAGE_SIZE,
  );
  // A size saved before the choices changed (10) falls back to the default.
  const pageSize = RISK_ASSESSMENT_PAGE_SIZES.includes(storedPageSize)
    ? storedPageSize
    : RISK_ASSESSMENT_DEFAULT_PAGE_SIZE;
  // The headers the results are sorted by, most significant first (nr-cbr's multi-column header
  // sort, done in the database). Kept across new searches; cleared by Clear.
  const [sort, setSort] = usePersistentState<SortOrder<ScaleSiteRiskAssessmentSortColumn>>(
    'scaleSiteRiskQuery.sortOrder',
    [],
  );
  // Bumped by Search, so pressing it again with the same criteria re-runs the query.
  const [searchRun, setSearchRun] = useState(0);

  // One page at a time, paged, sorted and counted in the database (as Scale Site Search): any change
  // of criteria, page, page size or sort is a different query.
  const query = useQuery({
    queryKey: ['scaleSiteRiskAssessmentSearch', submitted, page, pageSize, sort, searchRun],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSiteRiskAssessments.searchScaleSiteRiskAssessmentsPage(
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

  const loadMethodTypes = useCallback(async () => {
    const token = await userToken();
    return API.lov.getScaleMethodTypeLov(undefined, token);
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
    data: scaleMethodTypes,
    isLoading: isLoadingScaleMethodTypes,
    error: scaleMethodTypesError,
  } = useLovOptions<ScaleMethodTypeLov>(loadMethodTypes, {
    errorMessage: 'Could not load site type options.',
    cacheKey: 'scale-method-type-lov',
  });

  const riskLevelOptions = useMemo(() => mapStaticLovOptions(riskLevelLov ?? []), [riskLevelLov]);

  const methodTypeOptions = useMemo(() => {
    return (scaleMethodTypes ?? [])
      .filter((m): m is Required<Pick<ScaleMethodTypeLov, 'code' | 'description'>> =>
        Boolean(m.code && m.description),
      )
      .map((m) => ({ code: String(m.code).trim(), description: String(m.description).trim() }));
  }, [scaleMethodTypes]);

  const isLovLoading = isLoadingRiskLevelLov || isLoadingScaleMethodTypes;
  const lovError = riskLevelLovError || scaleMethodTypesError;
  const isBusy = isLovLoading || query.isFetching;

  const serverError = searchFailed
    ? extractApiError(query.error, 'An error occurred while searching. Please try again.')
    : null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  /** A header click (nr-cbr): add the column ascending, flip it to descending, then drop it. */
  const handleSortChange = (next: SortOrder<ScaleSiteRiskAssessmentSortColumn>) => {
    setSort(next);
    // Back to the first page: page 4 in one order is a different twenty assessments in another.
    setPage(0);
  };

  const doSearch = () => {
    setErrorDismissed(false);
    setPage(0);
    const methodTypes = (formData.methodTypes ?? []).map((option) => option.code).filter(Boolean);
    const params: ScaleSiteRiskAssessmentSearchParams = {
      riskQuestionnaireId: trimToUndefined(formData.riskQuestionnaireId),
      riskTypeCode: trimToUndefined(formData.riskTypeCode),
      completeInd: trimToUndefined(formData.completeInd) as 'Y' | 'N' | undefined,
      scaleSiteIdNmbr: trimToUndefined(formData.scaleSiteIdNmbr),
      orgUnitNo: trimToUndefined(formData.orgUnitNo) ? Number(formData.orgUnitNo) : undefined,
      methodTypes: methodTypes.length > 0 ? methodTypes : undefined,
      siteName: trimToUndefined(formData.siteName),
      ownerClientNumber: trimToUndefined(formData.ownerClientNumber),
      ownerClientLocnCode: trimToUndefined(formData.ownerClientLocnCode),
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
      pageClassName="scale-site-risk-assessment-page"
      formClassName="scale-site-risk-assessment-form"
      notificationClassName="scale-site-risk-assessment-notification"
      resultsClassName="scale-site-risk-assessment-results"
      title="Scale Site Risk Assessment Search"
      subtitle="Search scale site risk assessments by parameters."
      breadCrumbs={[{ name: 'Queries', path: '/client' }]}
      lovError={lovError}
      serverError={serverError}
      onDismissServerError={() => setErrorDismissed(true)}
      hasSearched={hasSearched}
      resultsTitle="Scale Site Risk Assessments"
      disabled={isBusy}
      riskQuestionnaireId={formData.riskQuestionnaireId}
      riskTypeCode={formData.riskTypeCode}
      completeInd={formData.completeInd}
      riskLevelOptions={riskLevelOptions}
      onInputChange={handleInputChange}
      onSubmit={handleSubmit}
      onReset={handleReset}
      results={{
        testId: 'scale-site-risk-assessment-search',
        emptyText: 'No scale site risk assessments found.',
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
        id="scaleSiteIdNmbr"
        name="scaleSiteIdNmbr"
        labelText="Scale Site #"
        value={formData.scaleSiteIdNmbr}
        onChange={handleInputChange}
        maxLength={8}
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

      <ActiveMultiSelect<MethodTypeOption>
        id="method-types"
        items={methodTypeOptions}
        itemToString={(item) => (item?.description ? String(item.description) : '')}
        titleText="Site Type"
        selectedItems={formData.methodTypes}
        onChange={(event) => setFormData((prev) => ({ ...prev, methodTypes: event.selectedItems ?? [] }))}
        disabled={isBusy}
      />

      <TextInput
        id="siteName"
        name="siteName"
        labelText="Scale Site Name"
        value={formData.siteName}
        onChange={handleInputChange}
        disabled={isBusy}
      />

      {/* nr-cbr's type-ahead client picker, across every location, in one grid column as the other
          criteria. */}
      <div className="scale-site-risk-assessment__client-loc">
        <ClientLocCombo
          id="ownerClientNumber"
          titleText="Site Owner (Client / Loc)"
          clientNumber={formData.ownerClientNumber}
          clientLocnCode={formData.ownerClientLocnCode}
          onChange={(ownerClientNumber, ownerClientLocnCode) =>
            setFormData((prev) => ({ ...prev, ownerClientNumber, ownerClientLocnCode }))
          }
        />
      </div>
    </RiskAssessmentSearchLayout>
  );
};

export default ScaleSiteRiskAssessmentsPage;
