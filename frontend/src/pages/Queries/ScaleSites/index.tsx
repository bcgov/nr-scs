import { Search as SearchIcon } from '@carbon/icons-react';
import { Column, Form, Grid, InlineNotification, TextInput } from '@carbon/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import ClientLocCombo from '@/components/core/ClientLocCombo';
import DistrictSelect from '@/components/core/DistrictSelect';
import PageTitle from '@/components/core/PageTitle';
import PermissionLink from '@/components/core/PermissionLink';
import SearchResultsTable, { type SearchResultsColumn } from '@/components/core/SearchResultsTable';
import LockedClientField from '@/components/core/LockedClientField';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import { usePermissions } from '@/context/auth/usePermissions';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { useLovOptions } from '@/hooks/useLovOptions';
import usePersistentState from '@/hooks/usePersistentState';
import API from '@/services/APIs';
import type { ScaleMethodTypeLov } from '@/services/lov.service';
import type {
  ScaleSiteSearchParams,
  ScaleSiteSearchResult,
  ScaleSiteSortColumn,
} from '@/services/scaleSites.service';
import { detached } from '@/utils/detached';
import { extractApiError } from '@/utils/extractApiError';
import { sortParams, type SortOrder } from '@/utils/headerSort';
import { trimToUndefined } from '@/utils/queryUtils';

import './index.scss';

type SearchMode = 'parameters' | 'inspection';

type ScaleSiteSearchForm = {
  scaleSiteIdNmbr: string;
  orgUnitNo: string;
  siteName: string;
  ownerClientNumber: string;
  ownerClientLocnCode: string;
  inspectionId: string;
};

type MethodTypeOption = { code: string; description: string };

const DEFAULT_FORM: ScaleSiteSearchForm = {
  scaleSiteIdNmbr: '',
  orgUnitNo: '',
  siteName: '',
  ownerClientNumber: '',
  ownerClientLocnCode: '',
  inspectionId: '',
};

/** Page sizes, as nr-cbr's search tables (and Scaler Search). */
const PAGE_SIZES = [20, 50, 100];
const DEFAULT_PAGE_SIZE = 20;

const toOwnerClientDisplay = (
  ownerClientNumber?: string | null,
  ownerClientLocnCode?: string | null,
): string => {
  if (!ownerClientNumber && !ownerClientLocnCode) {
    return '';
  }
  return `${ownerClientNumber ?? ''}/${ownerClientLocnCode ?? ''}`;
};

const renderScaleSiteLink = (site: ScaleSiteSearchResult) => {
  const display = String(site.scaleSiteIdNmbr ?? '');
  return (
    <PermissionLink
      permission={PERMISSIONS.SCALE_SITE_READ}
      to={`/scale-sites/view/${encodeURIComponent(display)}`}
      title="Scale Site Record"
    >
      {display}
    </PermissionLink>
  );
};

/** The results' columns, each sorted in the database by its `ScaleSiteSortColumn`. */
const COLUMNS: SearchResultsColumn<ScaleSiteSearchResult, ScaleSiteSortColumn>[] = [
  { column: 'SITE_NUMBER', label: 'Scale Site #', value: renderScaleSiteLink },
  { column: 'SITE_NAME', label: 'Scale Site Name', value: (s) => s.siteName },
  { column: 'REGION', label: 'Region', value: (s) => s.region },
  { column: 'DISTRICT', label: 'District', value: (s) => s.district },
  { column: 'SITE_TYPE', label: 'Site Type', value: (s) => s.methodTypeCodeName },
  {
    column: 'SITE_OWNER',
    label: 'Site Owner (Client / Loc)',
    value: (s) => toOwnerClientDisplay(s.ownerClientNumber, s.ownerClientLocnCode),
  },
];

const ScaleSitesSearchPage: React.FC = () => {
  const { userToken, user } = useAuth();
  const navigate = useNavigate();
  // Leaving for the create page carries the breadcrumb trail (context/breadcrumbTrail), so the
  // create page shows how it was reached; opened from the Create menu it carries none.
  const trailNavigate = useTrailNavigate();

  const isClientRestricted = user?.isClientRestricted ?? false;
  const restrictedClient = user?.clientNumbers?.[0];
  const isMultiClient = isClientRestricted && (user?.clientNumbers?.length ?? 0) > 1;

  // Which search ran last — the inspection # lookup or the parameter search — so the error banner
  // shows that one's failure. Set by Search: a filled-in Inspection # runs the lookup (as Scaler
  // Search's Check Scale #). Intentionally NOT persisted: the inspection path navigates away rather
  // than producing list results.
  const [searchMode, setSearchMode] = useState<SearchMode>('parameters');
  const { can } = usePermissions();
  // The Inspection # box is only for a role that can open the inspection it jumps to.
  const canSearchInspection = can(PERMISSIONS.SCALE_SITE_INSPECTION_QUERY);
  const [formData, setFormData] = usePersistentState<ScaleSiteSearchForm>(
    'scaleSiteQuery.formData',
    DEFAULT_FORM,
  );
  const [selectedMethodOptions, setSelectedMethodOptions] = usePersistentState<MethodTypeOption[]>(
    'scaleSiteQuery.selectedMethodOptions',
    [],
  );

  // The criteria the current results belong to — a snapshot taken when Search was pressed, so editing
  // a field after a search neither runs a query per keystroke nor changes what the visible results
  // claim to be. `undefined` means no search has been run, which keeps the table off the screen.
  // Persisted (not the rows), so returning to the page re-fetches fresh data.
  const [submitted, setSubmitted] = usePersistentState<ScaleSiteSearchParams | undefined>(
    'scaleSiteQuery.lastSearchParams',
    undefined,
  );
  const hasSearched = submitted !== undefined;

  const [page, setPage] = usePersistentState('scaleSiteQuery.page', 0);
  const [storedPageSize, setPageSize] = usePersistentState('scaleSiteQuery.pageSize', DEFAULT_PAGE_SIZE);
  // A size saved before the choices changed (10 or 25) falls back to the default.
  const pageSize = PAGE_SIZES.includes(storedPageSize) ? storedPageSize : DEFAULT_PAGE_SIZE;
  // The headers the results are sorted by, most significant first (nr-cbr's multi-column header
  // sort, done in the database). Kept across new searches; cleared by Clear.
  const [sort, setSort] = usePersistentState<SortOrder<ScaleSiteSortColumn>>('scaleSiteQuery.sortOrder', []);
  // Bumped by Search, so pressing it again with the same criteria re-runs the query.
  const [searchRun, setSearchRun] = useState(0);
  // What an inspection # search's answer could not be used for, shown in the banner.
  const [clientError, setClientError] = useState<string | null>(null);
  // A filled-in Inspection # opens that inspection directly and the other criteria are ignored; left
  // blank, Search runs the criteria (as Scaler Search's Check Scale #). Its error is computed from the
  // field on every render and shown as nr-cbr shows errors (useFieldErrors): once the field has been
  // left, and on Search.
  const inspectionIdValue = canSearchInspection ? trimToUndefined(formData.inspectionId) : undefined;
  const validation = useMemo(() => {
    const inspectionId = Number(inspectionIdValue);
    return {
      inspectionId:
        inspectionIdValue && (!Number.isInteger(inspectionId) || inspectionId <= 0)
          ? 'Inspection id must be a positive whole number.'
          : undefined,
    };
  }, [inspectionIdValue]);
  const {
    shown: criteriaErrors,
    leave,
    submit: showAllErrors,
    reset: resetFieldErrors,
  } = useFieldErrors<'inspectionId'>(validation);

  // One page at a time, paged, sorted and counted in the database (as Scaler Search): any change of
  // criteria, page, page size or sort is a different query.
  const query = useQuery({
    queryKey: ['scaleSiteSearch', submitted, page, pageSize, sort, searchRun],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSites.searchScaleSitesPage(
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

  const loadMethodTypes = useCallback(async () => {
    const token = await userToken();
    return API.lov.getScaleMethodTypeLov(undefined, token);
  }, [userToken]);

  const { data: scaleMethodTypes, error: scaleMethodTypesError } = useLovOptions<ScaleMethodTypeLov>(
    loadMethodTypes,
    { errorMessage: 'Could not load scale site method types.', cacheKey: 'scale-method-type-lov' },
  );

  const methodTypeOptions = useMemo(() => {
    return (scaleMethodTypes ?? [])
      .filter((m): m is Required<Pick<ScaleMethodTypeLov, 'code' | 'description'>> =>
        Boolean(m.code && m.description),
      )
      .map((m) => ({ code: String(m.code).trim(), description: String(m.description).trim() }));
  }, [scaleMethodTypes]);

  // Seed + lock the owner-client filter to a restricted user's own client (the server enforces this too).
  useEffect(() => {
    if (isClientRestricted && restrictedClient && formData.ownerClientNumber !== restrictedClient) {
      setFormData((prev) => ({ ...prev, ownerClientNumber: restrictedClient }));
    }
  }, [isClientRestricted, restrictedClient, formData.ownerClientNumber, setFormData]);

  const inspectionMutation = useMutation({
    mutationFn: async (inspectionId: number) => {
      const token = await userToken();
      return API.scaleSiteInspections.searchScaleSiteInspection(inspectionId, token);
    },
    onSuccess: (data) => {
      if (!data.inspectionId) {
        setClientError('Inspection search did not return an inspection id.');
        return;
      }
      if (!data.scaleSiteIdNmbr) {
        setClientError('Inspection search did not return a scale site number.');
        return;
      }
      detached(
        navigate(
          `/scale-sites/${encodeURIComponent(data.scaleSiteIdNmbr)}/inspections/view/${encodeURIComponent(String(data.inspectionId))}`,
        ),
      );
    },
  });

  const isBusy = query.isFetching || inspectionMutation.isPending;

  const serverError = useMemo(() => {
    if (clientError) {
      return clientError;
    }
    let activeError: unknown = null;
    if (searchMode === 'inspection') {
      activeError = inspectionMutation.isError ? inspectionMutation.error : null;
    } else if (searchFailed) {
      activeError = query.error;
    }
    if (!activeError) {
      return null;
    }
    return extractApiError(activeError, 'An error occurred while searching. Please try again.');
  }, [
    clientError,
    inspectionMutation.error,
    inspectionMutation.isError,
    query.error,
    searchFailed,
    searchMode,
  ]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setClientError(null);
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  /** A header click (nr-cbr): add the column ascending, flip it to descending, then drop it. */
  const handleSortChange = (next: SortOrder<ScaleSiteSortColumn>) => {
    setSort(next);
    // Back to the first page: page 4 in one order is a different twenty sites in another.
    setPage(0);
  };

  const doSearch = () => {
    setClientError(null);
    if (inspectionIdValue) {
      setSearchMode('inspection');
      setErrorDismissed(true);
      inspectionMutation.reset();
      if (!showAllErrors()) {
        return;
      }
      inspectionMutation.mutate(Number(inspectionIdValue));
      return;
    }
    setSearchMode('parameters');
    inspectionMutation.reset();
    setErrorDismissed(false);
    setPage(0);
    const methodTypes = (selectedMethodOptions ?? []).map((o) => o.code).filter(Boolean);
    const params: ScaleSiteSearchParams = {
      scaleSiteIdNmbr: trimToUndefined(formData.scaleSiteIdNmbr),
      orgUnitNo: formData.orgUnitNo ? Number(formData.orgUnitNo) : undefined,
      siteName: trimToUndefined(formData.siteName),
      ownerClientNumber: trimToUndefined(formData.ownerClientNumber),
      ownerClientLocnCode: trimToUndefined(formData.ownerClientLocnCode),
      methodTypes: methodTypes.length > 0 ? methodTypes : undefined,
    };
    // The rows are ordered by the results' headers (site # when none is chosen).
    setSubmitted(params);
    setSearchRun((run) => run + 1);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch();
  };

  const handleReset = () => {
    setSearchMode('parameters');
    setFormData(
      isClientRestricted && restrictedClient
        ? { ...DEFAULT_FORM, ownerClientNumber: restrictedClient }
        : DEFAULT_FORM,
    );
    setSelectedMethodOptions([]);
    setSubmitted(undefined);
    setPage(0);
    setPageSize(DEFAULT_PAGE_SIZE);
    setSort([]);
    setErrorDismissed(false);
    setClientError(null);
    resetFieldErrors();
    inspectionMutation.reset();
  };

  const errorBanner = serverError ? (
    <InlineNotification
      kind="error"
      lowContrast
      title="Search failed"
      subtitle={serverError}
      onCloseButtonClick={() => {
        setErrorDismissed(true);
        setClientError(null);
        inspectionMutation.reset();
      }}
      className="scale-site-search__notification"
    />
  ) : null;

  const multiClientNotice = isMultiClient ? (
    <InlineNotification
      kind="warning"
      lowContrast
      hideCloseButton
      title="Multiple clients not supported"
      subtitle="Your account is associated with more than one forest client. A single client per login is required; multi-client access isn't available yet."
      className="scale-site-search__notification"
    />
  ) : null;

  // Four criteria per row, as Scaler Search and nr-cbr's Site Search. Ordering is by the results'
  // column headers.
  const formFields = (
    <div className="criteria-grid">
      {/* A client-restricted user's own client, as read-only text: first, since it scopes every other
          criterion. */}
      {isClientRestricted ? (
        <div className="scale-site-search__client-loc">
          {/* An external user only ever searches their own client (the API enforces it too): shown as
              read-only text, number and name, across all of the client's locations. */}
          <LockedClientField
            label="Site Owner (Client)"
            clientNumber={formData.ownerClientNumber}
            valueId="ownerClientNumber"
          />
        </div>
      ) : null}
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

      <TextInput
        id="siteName"
        name="siteName"
        labelText="Scale Site Name"
        value={formData.siteName}
        onChange={handleInputChange}
        maxLength={40}
        disabled={isBusy}
      />

      <div>
        {scaleMethodTypesError ? (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load site types"
            subtitle={scaleMethodTypesError}
            className="scale-site-search__inline-notification"
          />
        ) : null}
        <ActiveMultiSelect<MethodTypeOption>
          id="method-types"
          items={methodTypeOptions}
          itemToString={(item) => (item?.description ? String(item.description) : '')}
          titleText="Site Type"
          selectedItems={selectedMethodOptions}
          onChange={(event) => setSelectedMethodOptions(event.selectedItems ?? [])}
        />
      </div>

      {/* One grid column, as the other criteria. */}
      {isClientRestricted ? null : (
        <div className="scale-site-search__client-loc">
          {/* nr-cbr's type-ahead client picker, across every location. */}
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
      )}

      {/* Legacy's "OR enter inspection #": a filled-in Inspection # opens that inspection directly and the
          criteria are ignored; left blank, Search runs the criteria. Gated on the permission behind the
          record it opens: it resolves an arbitrary inspection id and jumps straight to it, so a role
          without inspection access would otherwise get a search that always fails. (The server is
          scoped independently — `ScaleSiteInspectionService` guards the resolved site — so this gate is
          the usability half, not the containment half.) */}
      {canSearchInspection ? (
        <TextInput
          id="inspectionId"
          name="inspectionId"
          labelText="Inspection #"
          helperText="Opens that inspection directly; the other criteria are ignored."
          value={formData.inspectionId}
          onChange={handleInputChange}
          onBlur={() => leave('inspectionId')}
          maxLength={10}
          disabled={isBusy}
          invalid={Boolean(criteriaErrors.inspectionId)}
          invalidText={criteriaErrors.inspectionId}
        />
      ) : null}
    </div>
  );

  // Clear / Search on a row of their own, right-aligned (nr-cbr, Scaler Search).
  const actions = (
    <div className="criteria-actions scale-site-search__actions">
      <Button type="button" kind="ghost" onMouseDown={holdFocus} onClick={handleReset} disabled={isBusy}>
        Clear
      </Button>
      <Button
        type="submit"
        onMouseDown={holdFocus}
        onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
          e.preventDefault();
          doSearch();
        }}
        renderIcon={SearchIcon}
        disabled={isBusy}
      >
        Search
      </Button>
    </div>
  );

  // A failed search shows its banner, not the previous search's rows as if they answered it.
  const resultsTable = query.isError ? null : (
    <SearchResultsTable
      title="Scale Sites"
      emptyText="No scale sites found."
      testId="scale-site-search"
      columns={COLUMNS}
      rows={query.data?.content ?? []}
      rowKey={(site) => String(site.scaleSiteIdNmbr ?? '')}
      totalItems={query.data?.totalElements ?? 0}
      loading={query.isFetching}
      // Carbon's Pagination is one-based.
      page={page + 1}
      pageSize={pageSize}
      pageSizes={PAGE_SIZES}
      onPageChange={({ page: nextPage, pageSize: nextPageSize }) => {
        // A new page size starts again at page one.
        setPage(nextPageSize !== pageSize ? 0 : nextPage - 1);
        setPageSize(nextPageSize);
      }}
      sort={sort}
      onSortChange={handleSortChange}
    />
  );

  return (
    // Laid out as Scaler Search / nr-cbr's Site Search: title, criteria, then the results, which
    // appear only once a search has been run.
    <Grid fullWidth className="default-grid scale-site-search-page">
      <PageTitle
        title="Scale Site Search"
        subtitle="Find a scale site by number, district, name, site type or owner, or open an inspection by its number."
        breadCrumbs={[{ name: 'Queries', path: '/client' }]}
      >
        {/* A page action, at the right of the title: available whether or not a search has run. */}
        <PermissionGate permission={PERMISSIONS.SCALE_SITE_CREATE}>
          <div className="page-title-actions">
            <Button type="button" kind="primary" onClick={() => trailNavigate('/scale-sites/create')}>
              Create Scale Site
            </Button>
          </div>
        </PermissionGate>
      </PageTitle>

      {multiClientNotice || errorBanner ? (
        <Column sm={4} md={8} lg={16}>
          {multiClientNotice}
          {errorBanner}
        </Column>
      ) : null}

      <Column sm={4} md={8} lg={16}>
        <Form onSubmit={handleSubmit} className="scale-site-search-form">
          {formFields}
          {actions}
        </Form>
      </Column>

      {hasSearched ? (
        <Column sm={4} md={8} lg={16} className="scale-site-search-results">
          {resultsTable}
        </Column>
      ) : null}
    </Grid>
  );
};

export { ScaleSitesSearchPage };
export default ScaleSitesSearchPage;
