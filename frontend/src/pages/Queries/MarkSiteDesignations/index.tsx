import { Search as SearchIcon } from '@carbon/icons-react';
import { Column, Form, Grid, InlineNotification, TextInput } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import React, { useEffect, useMemo, useState } from 'react';

import PermissionLink from '@/components/core/PermissionLink';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import SearchResultsTable, { type SearchResultsColumn } from '@/components/core/SearchResultsTable';
import { useAuth } from '@/context/auth/useAuth';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import usePersistentState from '@/hooks/usePersistentState';
import API from '@/services/APIs';
import type {
  MarkSiteDesignationSearchResult,
  MarkSiteDesignationSortColumn,
} from '@/services/markSiteDesignation.service';
import { extractApiError } from '@/utils/extractApiError';
import { sortParams, type SortOrder } from '@/utils/headerSort';
import { requiredLabel } from '@/utils/requiredLabel';

import './index.scss';

interface MarkSiteDesignationFormData {
  timberMark: string;
}

/** Page sizes, as nr-cbr's search tables (and Scale Site Search). */
const PAGE_SIZES = [20, 50, 100];
const DEFAULT_PAGE_SIZE = 20;

const renderMsdLink = (msd: MarkSiteDesignationSearchResult) => {
  const id = msd.haulingMarkAuthorizationId;
  if (id == null) {
    return '';
  }
  return (
    <PermissionLink
      permission={PERMISSIONS.MSD_READ}
      to={`/mark-site-designations/view?haulingMarkAuthorizationId=${encodeURIComponent(String(id))}`}
      title="Mark Site Designation"
    >
      {String(id)}
    </PermissionLink>
  );
};

/** The results' columns, each sorted in the database by its `MarkSiteDesignationSortColumn`. */
const COLUMNS: SearchResultsColumn<MarkSiteDesignationSearchResult, MarkSiteDesignationSortColumn>[] = [
  { column: 'MSD_NUMBER', label: 'MSD #', value: renderMsdLink },
  { column: 'TIMBER_MARK', label: 'Timber Mark', value: (msd) => msd.timberMark },
  { column: 'EFFECTIVE_DATE', label: 'Effective Date', value: (msd) => msd.effectiveDate },
  { column: 'EXPIRY_DATE', label: 'Expiry Date', value: (msd) => msd.expiryDate },
  { column: 'DESIGNATED_DISTRICT', label: 'Designated District', value: (msd) => msd.orgUnitName },
];

/**
 * Returns a validation message when a timber mark contains SQL-LIKE wildcards, else undefined.
 * The backend supports LIKE matching, but this query page disallows wildcards (as legacy's search
 * delegate did) — enforced for both the form and the `?timberMark=` URL path so a hand-crafted URL
 * can't trigger a wildcard search.
 */
function timberMarkWildcardError(value: string): string | undefined {
  if (value.includes('%')) {
    return 'Timber Mark can’t contain the % character.';
  }
  if (value.includes('_')) {
    return 'Timber Mark can’t contain the _ character.';
  }
  return undefined;
}

const MarkSiteDesignationSearchPage: React.FC = () => {
  // Leaving for the create page carries the breadcrumb trail (context/breadcrumbTrail), so the
  // create page shows how it was reached; opened from the Create menu it carries none.
  const trailNavigate = useTrailNavigate();
  const { userToken } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // The search is driven entirely by the `timberMark` URL param, so navigating here with a
  // ?timberMark=... query (the MSD tab links) and searching from the form take the identical path.
  // The param is the submitted criterion: editing the field runs nothing until Search.
  const timberMarkParam = useMemo(
    () => (searchParams.get('timberMark') ?? '').trim().toUpperCase(),
    [searchParams],
  );
  // Only search a URL-supplied mark if it passes the same wildcard guard the form enforces.
  const paramWildcardError = timberMarkParam ? timberMarkWildcardError(timberMarkParam) : undefined;
  const hasSearched = Boolean(timberMarkParam) && !paramWildcardError;

  const [formData, setFormData] = useState<MarkSiteDesignationFormData>({
    timberMark: timberMarkParam,
  });
  // The field's error, from its value on every render, shown as nr-cbr shows errors (useFieldErrors):
  // once the field has been left, and on Search. A mark the URL carried that the guard refuses shows
  // as a search's refusal does, until the field is changed.
  const validation = useMemo(() => {
    const timberMark = formData.timberMark;
    return {
      timberMark:
        !timberMark || timberMark.trim() === '' ? 'Timber Mark is required.' : timberMarkWildcardError(timberMark),
    };
  }, [formData.timberMark]);
  const refusedParam = useMemo(
    () => (paramWildcardError ? { timberMark: paramWildcardError } : {}),
    [paramWildcardError],
  );
  const {
    shown: errors,
    leave,
    change,
    submit: showAllErrors,
    reset: resetFieldErrors,
  } = useFieldErrors<'timberMark'>(validation, refusedParam);

  // Remember the last searched timber mark so the result list is restored when the user returns
  // here after navigating to an MSD detail page (which drops the `?timberMark=` query param).
  const [persistedMark, setPersistedMark] = usePersistentState<string>(
    'markSiteDesignationQuery.timberMark',
    '',
  );

  // Zero-based page index + page size, persisted so paging survives a trip to an MSD detail page.
  const [page, setPage] = usePersistentState<number>('markSiteDesignationQuery.page', 0);
  const [storedPageSize, setPageSize] = usePersistentState<number>(
    'markSiteDesignationQuery.pageSize',
    DEFAULT_PAGE_SIZE,
  );
  // A size saved before the choices changed (10 or 25) falls back to the default.
  const pageSize = PAGE_SIZES.includes(storedPageSize) ? storedPageSize : DEFAULT_PAGE_SIZE;
  // The headers the results are sorted by, most significant first (nr-cbr's multi-column header
  // sort, done in the database). Kept across new searches; cleared by Clear.
  const [sort, setSort] = usePersistentState<SortOrder<MarkSiteDesignationSortColumn>>(
    'markSiteDesignationQuery.sortOrder',
    [],
  );
  // Bumped by Search, so pressing it again with the same mark re-runs the query.
  const [searchRun, setSearchRun] = useState(0);

  // On first mount, if we arrived without a URL mark but have a persisted one, restore it to the
  // URL so the existing param-driven query re-runs. Mount-only: never override an explicit URL mark.
  useEffect(() => {
    if (!timberMarkParam && persistedMark) {
      setSearchParams({ timberMark: persistedMark }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the persisted value in step with each valid search (and clear it when the mark is cleared).
  useEffect(() => {
    if (hasSearched && timberMarkParam) {
      setPersistedMark(timberMarkParam);
    }
  }, [hasSearched, timberMarkParam, setPersistedMark]);

  // Keep the input in sync with the URL (e.g. when arriving via a link from the MSD tab); the
  // wildcard error a URL's invalid mark raises comes from `refusedParam` above.
  useEffect(() => {
    setFormData({ timberMark: timberMarkParam });
  }, [timberMarkParam]);

  const hasErrors = Boolean(errors.timberMark);

  // One page at a time, paged, sorted and counted in the database (as Scale Site Search): any change
  // of mark, page, page size or sort is a different query.
  const searchQuery = useQuery({
    queryKey: ['mark-site-designations-search', timberMarkParam, page, pageSize, sort, searchRun],
    queryFn: async () => {
      const token = await userToken();
      return API.markSiteDesignation.searchMarkSiteDesignationsPage(
        timberMarkParam,
        { pageNumber: page, pageSize, ...sortParams(sort) },
        token,
      );
    },
    enabled: hasSearched,
    retry: false,
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      // Keep existing behavior: uppercase matches backend expectations.
      [name]: value.toUpperCase(),
    }));

    change(name as 'timberMark');
  };

  /** A header click (nr-cbr): add the column ascending, flip it to descending, then drop it. */
  const handleSortChange = (next: SortOrder<MarkSiteDesignationSortColumn>) => {
    setSort(next);
    // Back to the first page: page 4 in one order is a different twenty designations in another.
    setPage(0);
  };

  const doSearch = () => {
    if (!showAllErrors()) {
      return;
    }

    // A new search starts from the first page.
    setPage(0);
    // Push the timber mark into the URL; the query reacts to the param. The rows are ordered by the
    // results' headers (timber mark, then MSD #, when none is chosen).
    setSearchParams({ timberMark: formData.timberMark });
    setSearchRun((run) => run + 1);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch();
  };

  const handleReset = () => {
    setFormData({ timberMark: '' });
    resetFieldErrors();
    setPersistedMark('');
    setPage(0);
    setPageSize(DEFAULT_PAGE_SIZE);
    setSort([]);
    setSearchParams({});
  };

  const serverError = searchQuery.isError
    ? extractApiError(searchQuery.error, 'An error occurred while searching. Please try again.')
    : null;

  // A failed search shows its banner, not the previous search's rows as if they answered it.
  const resultsTable = searchQuery.isError ? null : (
    <SearchResultsTable
      title="Mark Site Designations"
      emptyText="No mark site designations found."
      testId="mark-site-designation-search"
      columns={COLUMNS}
      rows={searchQuery.data?.content ?? []}
      rowKey={(msd) => String(msd.haulingMarkAuthorizationId ?? '')}
      totalItems={searchQuery.data?.totalElements ?? 0}
      loading={searchQuery.isFetching}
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
    // Laid out as Scaler Search / nr-cbr's Site Search: title, criteria, Clear / Search right-aligned
    // under them, then the results, which appear only once a search has been run.
    <Grid fullWidth className="default-grid mark-site-designation-search-page">
      <PageTitle
        title="Mark Site Designation Search"
        subtitle="Find the mark site designations for a timber mark."
        breadCrumbs={[{ name: 'Queries', path: '/client' }]}
      >
        {/* A page action, at the right of the title: available whether or not a search has run. */}
        <PermissionGate permission={PERMISSIONS.MSD_CREATE}>
          <div className="page-title-actions">
            <Button type="button" kind="primary" onClick={() => trailNavigate('/mark-site-designations/create')}>
              Create MSD
            </Button>
          </div>
        </PermissionGate>
      </PageTitle>

      {serverError || hasErrors ? (
        <Column sm={4} md={8} lg={16}>
          {serverError ? (
            <InlineNotification
              kind="error"
              lowContrast
              title="Search failed"
              subtitle={serverError}
              className="mark-site-designation-notification"
            />
          ) : null}

          {hasErrors ? (
            <InlineNotification
              kind="error"
              lowContrast
              title="Fix the errors below"
              subtitle="One or more fields are invalid."
              hideCloseButton
              className="mark-site-designation-notification"
            />
          ) : null}
        </Column>
      ) : null}

      <Column sm={4} md={8} lg={16}>
        <Form onSubmit={handleSubmit} className="mark-site-designation-search-form">
          {/* One criterion, in one column of the shared four-column criteria grid. */}
          <div className="criteria-grid">
            <TextInput
              id="timberMark"
              name="timberMark"
              labelText={requiredLabel('Timber Mark', 'mark-site-designation-search__required')}
              value={formData.timberMark}
              onChange={handleInputChange}
              onBlur={() => leave('timberMark')}
              maxLength={20}
              required
              invalid={Boolean(errors.timberMark)}
              invalidText={errors.timberMark}
              disabled={searchQuery.isFetching}
            />
          </div>

          {/* Clear / Search on a row of their own, right-aligned (nr-cbr, Scaler Search). */}
          <div className="criteria-actions">
            <Button
              type="button"
              kind="ghost"
              onMouseDown={holdFocus}
              onClick={handleReset}
              disabled={searchQuery.isFetching}
            >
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
              disabled={searchQuery.isFetching}
            >
              Search
            </Button>
          </div>
        </Form>
      </Column>

      {hasSearched ? (
        <Column sm={4} md={8} lg={16} className="mark-site-designation-search-results">
          {resultsTable}
        </Column>
      ) : null}
    </Grid>
  );
};

export default MarkSiteDesignationSearchPage;
