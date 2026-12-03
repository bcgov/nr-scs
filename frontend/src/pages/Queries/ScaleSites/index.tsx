import PermissionLink from '@/components/core/PermissionLink';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import { Search as SearchIcon } from '@carbon/icons-react';
import {
    Column,
    Form,
    Grid,
    InlineNotification,
    TextInput
} from '@carbon/react';
import { useMutation } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import TableResource from '@/components/Form/TableResource';
import { type PageableResponse, type TableHeaderType } from '@/components/Form/TableResource/types';
import ClientLocCombo from '@/components/core/ClientLocCombo';
import ClientLocSearch from '@/components/core/ClientLocSearch';
import DistrictSelect from '@/components/core/DistrictSelect';
import PageTitle from '@/components/core/PageTitle';
import SortOptions from '@/components/core/SortOptions';
import { useAuth } from '@/context/auth/useAuth';
import { usePermissions } from '@/context/auth/usePermissions';
import { useLovOptions } from '@/hooks/useLovOptions';
import usePersistentState from '@/hooks/usePersistentState';
import API from '@/services/APIs';
import type { ScaleMethodTypeLov } from '@/services/lov.service';
import type { ScaleSiteSearchParams, ScaleSiteSearchResult } from '@/services/scaleSites.service';

import { extractApiError } from '@/utils/extractApiError';
import { trimToUndefined } from '@/utils/queryUtils';

import './index.scss';

import { toPagedResponse } from '@/utils/toPagedResponse';
type SearchMode = 'parameters' | 'inspection';

type ScaleSiteSearchForm = {
  scaleSiteIdNmbr: string;
  orgUnitNo: string;
  siteName: string;
  ownerClientNumber: string;
  ownerClientLocnCode: string;
  inspectionId: string;
  primarySort: number;
  secondarySort: number;
};

type ScaleSiteRow = ScaleSiteSearchResult & { id: string; ownerClientDisplay: string };
type MethodTypeOption = { code: string; description: string };

const DEFAULT_FORM: ScaleSiteSearchForm = {
  scaleSiteIdNmbr: '',
  orgUnitNo: '',
  siteName: '',
  ownerClientNumber: '',
  ownerClientLocnCode: '',
  inspectionId: '',
  primarySort: 1,
  secondarySort: 0,
};

const TABLE_HEADERS: TableHeaderType<ScaleSiteRow>[] = [
  { key: 'scaleSiteIdNmbr', header: 'Scale Site #', selected: true },
  { key: 'siteName', header: 'Scale Site Name', selected: true },
  { key: 'region', header: 'Region', selected: true },
  { key: 'district', header: 'District', selected: true },
  { key: 'methodTypeCodeName', header: 'Site Type', selected: true },
  { key: 'ownerClientDisplay', header: 'Site Owner (Client / Loc)', selected: true },
];

const SORT_OPTIONS = [
  { label: 'Scale Site #', value: '1' },
  { label: 'Region', value: '11' },
  { label: 'District', value: '10' },
  { label: 'Site Type', value: '3' },
  { label: 'Scale Site Name', value: '8' },
  { label: 'Site Owner', value: '7' },
];

const EMPTY_RESPONSE: PageableResponse<ScaleSiteRow> = {
  content: [],
  page: { size: 10, number: 0, totalElements: 0, totalPages: 1 },
};

const toOwnerClientDisplay = (ownerClientNumber?: string | null, ownerClientLocnCode?: string | null): string => {
  if (!ownerClientNumber && !ownerClientLocnCode) {
    return '';
  }
  return `${ownerClientNumber ?? ''}/${ownerClientLocnCode ?? ''}`;
};

type ScaleSitesSearchPageProps = {
  modalMode?: boolean;
  onScaleSiteSelect?: (site: ScaleSiteSearchResult) => void;
};

const ScaleSitesSearchPage: React.FC<ScaleSitesSearchPageProps> = ({ modalMode, onScaleSiteSelect }) => {
  const { userToken, user } = useAuth();
  const navigate = useNavigate();

  const isClientRestricted = user?.isClientRestricted ?? false;
  const restrictedClient = user?.clientNumbers?.[0];
  const isMultiClient = isClientRestricted && (user?.clientNumbers?.length ?? 0) > 1;

  // Persist list state across navigation only for the standalone route, never for the modal picker.
  const isModal = Boolean(modalMode);
  const persist = !isModal;

  // Which search ran last — the inspection # lookup or the parameter search — so the error banner
  // shows that one's failure. Set by Search: a filled-in Inspection # runs the lookup (as Scaler
  // Search's Check Scale #). Intentionally NOT persisted: the inspection path navigates away rather
  // than producing list results.
  const [searchMode, setSearchMode] = useState<SearchMode>('parameters');
  const { can } = usePermissions();
  // The Inspection # box is the page's only (not the picker dialog's), and only for a role that can
  // open the inspection it jumps to.
  const canSearchInspection = !isModal && can(PERMISSIONS.SCALE_SITE_INSPECTION_QUERY);
  const [formData, setFormData] = usePersistentState<ScaleSiteSearchForm>('scaleSiteQuery.formData', DEFAULT_FORM, persist);
  const [selectedMethodOptions, setSelectedMethodOptions] = usePersistentState<MethodTypeOption[]>(
    'scaleSiteQuery.selectedMethodOptions',
    [],
    persist,
  );
  const [hasSearched, setHasSearched] = usePersistentState('scaleSiteQuery.hasSearched', false, persist);
  // Cache the submitted search params (not the result rows) so returning to the page re-fetches
  // fresh data — any create/edit/delete done elsewhere is reflected instead of a stale cached list.
  const [lastSearchParams, setLastSearchParams] = usePersistentState<ScaleSiteSearchParams | undefined>(
    'scaleSiteQuery.lastSearchParams',
    undefined,
    persist,
  );
  // Result rows are ephemeral: re-fetched on mount from the cached params, never persisted.
  const [lastData, setLastData] = useState<ScaleSiteSearchResult[] | undefined>(undefined);
  const [page, setPage] = usePersistentState('scaleSiteQuery.page', 0, persist);
  const [pageSize, setPageSize] = usePersistentState('scaleSiteQuery.pageSize', 10, persist);
  const [clientError, setClientError] = useState<string | null>(null);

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
      .filter((m): m is Required<Pick<ScaleMethodTypeLov, 'code' | 'description'>> => Boolean(m.code && m.description))
      .map((m) => ({ code: String(m.code).trim(), description: String(m.description).trim() }));
  }, [scaleMethodTypes]);

  const mutation = useMutation({
    mutationFn: async (params: ScaleSiteSearchParams) => {
      const token = await userToken();
      return API.scaleSites.searchScaleSites(params, token);
    },
    onSuccess: (data) => setLastData(data),
  });

  // On return to the page (remount), re-run the last parameter search so the list reflects any
  // changes made elsewhere. Mount-only: a fresh page with no prior search leaves this inert.
  useEffect(() => {
    if (hasSearched && lastSearchParams) {
      mutation.mutate(lastSearchParams);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      navigate(`/scale-sites/${encodeURIComponent(data.scaleSiteIdNmbr)}/inspections/view/${encodeURIComponent(String(data.inspectionId))}`);
    },
  });

  const isBusy = mutation.isPending || inspectionMutation.isPending;

  const results: PageableResponse<ScaleSiteRow> = useMemo(() => {
    const data = lastData;
    if (!data) {
      return hasSearched ? EMPTY_RESPONSE : ({} as PageableResponse<ScaleSiteRow>);
    }

    const mapped: ScaleSiteRow[] = data.map((row, idx) => ({
      ...row,
      id: row.scaleSiteIdNmbr ?? `${row.siteName ?? 'scale-site'}-${idx}`,
      ownerClientDisplay: toOwnerClientDisplay(row.ownerClientNumber, row.ownerClientLocnCode),
    }));

    return toPagedResponse(mapped, page, pageSize);
  }, [hasSearched, lastData, page, pageSize]);

  const serverError = useMemo(() => {
    if (clientError) {
      return clientError;
    }
    const activeIsError = searchMode === 'inspection' ? inspectionMutation.isError : mutation.isError;
    const activeError = searchMode === 'inspection' ? inspectionMutation.error : mutation.error;
    if (!activeIsError) {
      return null;
    }
    return extractApiError(activeError, 'An error occurred while searching. Please try again.');
  }, [clientError, inspectionMutation.error, inspectionMutation.isError, mutation.error, mutation.isError, searchMode]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setClientError(null);
    setFormData((prev) => ({ ...prev, [name]: value }));
  };


  const doSearch = () => {
    setClientError(null);
    // A filled-in Inspection # opens that inspection directly and the other criteria are ignored; left
    // blank, Search runs the criteria (as Scaler Search's Check Scale #).
    const inspectionIdValue = canSearchInspection ? trimToUndefined(formData.inspectionId) : undefined;
    if (inspectionIdValue) {
      setSearchMode('inspection');
      mutation.reset();
      inspectionMutation.reset();
      const inspectionId = Number(inspectionIdValue);
      if (!Number.isInteger(inspectionId) || inspectionId <= 0) {
        setClientError('Inspection id must be a positive whole number.');
        return;
      }
      inspectionMutation.mutate(inspectionId);
      return;
    }
    setSearchMode('parameters');
    inspectionMutation.reset();
    setHasSearched(true);
    setPage(0);
    const params: ScaleSiteSearchParams = {
      scaleSiteIdNmbr: trimToUndefined(formData.scaleSiteIdNmbr),
      orgUnitNo: formData.orgUnitNo ? Number(formData.orgUnitNo) : undefined,
      siteName: trimToUndefined(formData.siteName),
      ownerClientNumber: trimToUndefined(formData.ownerClientNumber),
      ownerClientLocnCode: trimToUndefined(formData.ownerClientLocnCode),
      methodTypes: (selectedMethodOptions ?? []).map((o) => o.code).filter(Boolean).length > 0 ? (selectedMethodOptions ?? []).map((o) => o.code) : undefined,
      primarySort: formData.primarySort,
      secondarySort: formData.secondarySort,
    };
    setLastSearchParams(params);
    mutation.mutate(params);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch();
  };
  const handleReset = () => {
    setSearchMode('parameters');
    setFormData(
      isClientRestricted && restrictedClient ? { ...DEFAULT_FORM, ownerClientNumber: restrictedClient } : DEFAULT_FORM,
    );
    setSelectedMethodOptions([]);
    setHasSearched(false);
    setLastSearchParams(undefined);
    setLastData(undefined);
    setPage(0);
    setPageSize(10);
    setClientError(null);
    mutation.reset();
    inspectionMutation.reset();
  };

  const stopModalSelectEvent = useCallback((e: React.SyntheticEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);
  // In the modal picker the action buttons sit inside Carbon's scrollable modal body. When the
  // body overflows (small screens), Carbon's Modal focus-trap `handleBlur` calls
  // `scrollIntoView({ block: 'center' })` on whatever element receives focus. Clicking a button
  // focuses it on mousedown, so Carbon re-centers it mid-click — moving it out from under the
  // pointer before mouseup, so `click` never fires (the press is "eaten" and the modal scrolls).
  // Preventing the mousedown default stops the button taking focus via pointer, so Carbon's
  // scroll never triggers and the click lands first time. Keyboard focus (Tab) is unaffected.
  const preventFocusScroll = useCallback((e: React.MouseEvent<HTMLButtonElement>) => { e.preventDefault(); }, []);
  const handleModalSiteSelect = useCallback((e: React.MouseEvent<HTMLButtonElement>, site: ScaleSiteSearchResult) => {
    stopModalSelectEvent(e);
    onScaleSiteSelect?.(site);
  }, [onScaleSiteSelect, stopModalSelectEvent]);

  const renderScaleSiteCell = useCallback((value: unknown, row?: ScaleSiteRow) => {
    const display = typeof value === 'string' || typeof value === 'number' ? String(value) : String(row?.scaleSiteIdNmbr ?? '');
    if (isModal && onScaleSiteSelect && row) {
      return (
        <button
          type="button"
          onPointerDown={stopModalSelectEvent}
          onMouseDown={stopModalSelectEvent}
          onTouchStart={stopModalSelectEvent}
          onClick={(e) => handleModalSiteSelect(e, row)}
          style={{ background: 'none', border: 'none', padding: 0, margin: 0, color: 'var(--cds-text-link, #0f62fe)', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
        >
          {display}
        </button>
      );
    }

    return (
      <PermissionLink permission={PERMISSIONS.SCALE_SITE_READ} to={`/scale-sites/view/${encodeURIComponent(display)}`} title="Scale Site Record">
        {display}
      </PermissionLink>
    );
  }, [handleModalSiteSelect, isModal, onScaleSiteSelect, stopModalSelectEvent]);

  const headersWithRender: TableHeaderType<ScaleSiteRow>[] = useMemo(() => TABLE_HEADERS.map((h) => (h.key === 'scaleSiteIdNmbr' ? { ...h, renderAs: renderScaleSiteCell } : h)), [renderScaleSiteCell]);

  const total = results?.page?.totalElements ?? 0;

  const errorBanner = serverError ? (
    <InlineNotification
      kind="error"
      lowContrast
      title="Search failed"
      subtitle={serverError}
      onCloseButtonClick={() => mutation.reset()}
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

  const setSort = (field: 'primarySort' | 'secondarySort') => (value: string) =>
    setFormData((prev) => ({ ...prev, [field]: Number(value) }));

  // Four criteria per row, as Scaler Search and nr-cbr's Site Search.
  const formFields = (
    <>
      <div className="criteria-grid">
        <TextInput id="scaleSiteIdNmbr" name="scaleSiteIdNmbr" labelText="Scale Site #" value={formData.scaleSiteIdNmbr} onChange={handleInputChange} maxLength={8} disabled={isBusy} />

        <DistrictSelect id="orgUnitNo" value={formData.orgUnitNo} onChange={(value) => setFormData((prev) => ({ ...prev, orgUnitNo: value }))} hideLabel={false} labelText="Reg / Dist" disabled={isBusy} />

        <TextInput id="siteName" name="siteName" labelText="Scale Site Name" value={formData.siteName} onChange={handleInputChange} maxLength={40} disabled={isBusy} />

        <div>
          {scaleMethodTypesError ? (<InlineNotification kind="error" lowContrast hideCloseButton title="Could not load site types" subtitle={scaleMethodTypesError} className="scale-site-search__inline-notification" />) : null}
          <ActiveMultiSelect<MethodTypeOption>
            id="method-types"
            items={methodTypeOptions}
            itemToString={(item) => (item?.description ? String(item.description) : '')}
            titleText="Site Type"
            selectedItems={selectedMethodOptions}
            onChange={(event) => setSelectedMethodOptions(event.selectedItems ?? [])}
          />
        </div>

        <div className="criteria-grid__wide scale-site-search__client-loc">
          {isClientRestricted ? (
            // An external user only ever searches their own client (the API enforces it too); only the
            // location is theirs to choose.
            <ClientLocSearch
              labelText="Site Owner (Client / Loc)"
              client={formData.ownerClientNumber}
              loc={formData.ownerClientLocnCode}
              onClientChange={(value) => setFormData((prev) => ({ ...prev, ownerClientNumber: value }))}
              onLocChange={(value) => setFormData((prev) => ({ ...prev, ownerClientLocnCode: value }))}
              showSearchButton={false}
              clientId="ownerClientNumber"
              locId="ownerClientLocnCode"
              clientReadOnly
            />
          ) : (
            // nr-cbr's type-ahead client picker, across every location.
            <ClientLocCombo
              id="ownerClientNumber"
              titleText="Site Owner (Client / Loc)"
              clientNumber={formData.ownerClientNumber}
              clientLocnCode={formData.ownerClientLocnCode}
              onChange={(ownerClientNumber, ownerClientLocnCode) =>
                setFormData((prev) => ({ ...prev, ownerClientNumber, ownerClientLocnCode }))
              }
            />
          )}
        </div>

        {/* Legacy's "OR enter inspection #": a filled-in Inspection # opens that inspection directly and the
            criteria are ignored; left blank, Search runs the criteria. Page only, and gated on the
            permission behind the record it opens: it resolves an arbitrary inspection id and jumps
            straight to it, so a role without inspection access would otherwise get a search that always
            fails. (The server is scoped independently — `ScaleSiteInspectionService` guards the resolved
            site — so this gate is the usability half, not the containment half.) */}
        {canSearchInspection ? (
          <TextInput
            id="inspectionId"
            name="inspectionId"
            labelText="Inspection #"
            helperText="Opens that inspection directly; the other criteria are ignored."
            value={formData.inspectionId}
            onChange={handleInputChange}
            maxLength={10}
            disabled={isBusy}
          />
        ) : null}
      </div>

      {/* The order is the search's own (sent with it), so it stays a pair of selects on a row of their own
          rather than the results' column headers. */}
      <div className="criteria-grid scale-site-search__sort">
        <SortOptions layout="cells" options={SORT_OPTIONS} primarySort={String(formData.primarySort)} onPrimarySortChange={setSort('primarySort')} secondarySort={String(formData.secondarySort)} onSecondarySortChange={setSort('secondarySort')} disabled={isBusy} />
      </div>
    </>
  );

  // Clear / Search on a row of their own, right-aligned (nr-cbr, Scaler Search).
  const actions = (
    <div className="criteria-actions scale-site-search__actions">
      <Button type="button" kind="ghost" onMouseDown={preventFocusScroll} onClick={handleReset} disabled={isBusy}>Clear</Button>
      <Button
        type={isModal ? 'button' : 'submit'}
        onMouseDown={preventFocusScroll}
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

  const resultsTable = (
    <TableResource
      title={`Scale Sites — ${total} match${total === 1 ? '' : 'es'}`}
      headers={headersWithRender}
      content={results}
      loading={mutation.isPending || (hasSearched && !lastData && !mutation.isError)}
      error={mutation.isError}
      onPageChange={({ page, pageSize }) => {
        setPage(page - 1);
        setPageSize(pageSize);
      }}
    />
  );

  // The picker dialog (choosing a scale site from another screen): no page title or breadcrumb, and
  // results under the form once a search has been run.
  if (isModal) {
    return (
      <Grid className="scale-site-search-page scale-site-search-page--modal">
        <Column lg={16} md={8} sm={4}>
          {multiClientNotice}
          <div className="scale-site-search-form scs__form" role="form">
            <h4 className="scs__form__section-title">Choose your search parameters.</h4>
            {errorBanner}
            {formFields}
            {actions}
          </div>
        </Column>
        {hasSearched ? (
          <Column lg={16} md={8} sm={4} className="scale-site-search-results">
            {resultsTable}
          </Column>
        ) : null}
      </Grid>
    );
  }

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
            <Button type="button" kind="primary" onClick={() => navigate('/scale-sites/create')}>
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
