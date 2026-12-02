import { Search as SearchIcon } from '@carbon/icons-react';
import {
  Column,
  Form,
  Grid,
  InlineNotification,
  Select,
  SelectItem,
  TextInput
} from '@carbon/react';
import PermissionLink from '@/components/core/PermissionLink';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import { useMutation } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import ClientCombo from '@/components/core/ClientCombo';
import DistrictSelect from '@/components/core/DistrictSelect';
import PageTitle from '@/components/core/PageTitle';
import SearchResultsTable, { type SearchResultsColumn } from '@/components/core/SearchResultsTable';
import { useActiveClient } from '@/context/activeClient/useActiveClient';
import { useAuth } from '@/context/auth/useAuth';
import { useLovOptions } from '@/hooks/useLovOptions';
import usePersistentState from '@/hooks/usePersistentState';
import API from '@/services/APIs';
import type { AppointmentTypeLov, ScalerTrainingTypeLov, StaticLov } from '@/services/lov.service';
import type { Scaler, ScalerSearchParams } from '@/services/scalers.service';

import { clientLabel } from '@/utils/clientSearch';
import { extractApiError } from '@/utils/extractApiError';
import { APPOINTMENT_TYPE_LOV } from '@/utils/lovCache';

import { sortRows, type SortOrder, type SortValue } from '@/utils/headerSort';

import './index.scss';
interface ScalerSearchForm {
  scalerLicenceNo: string;
  orgUnitNo: string;
  clientNumber: string;
  clientLocnCode: string;
  /** The picked client's label in the type-ahead ('' when none is picked). Display only. */
  clientLabel: string;
  scalerLicenceTypeCode: string;
  clientName: string;
  legalFirstName: string;
  scalerAppointmentType: string;
  scalarTrainingType: string;
  checkScaleIdDisplay: string;
}

const DEFAULT_FORM: ScalerSearchForm = {
  scalerLicenceNo: '',
  orgUnitNo: '',
  clientNumber: '',
  clientLocnCode: '00',
  clientLabel: '',
  scalerLicenceTypeCode: '',
  clientName: '',
  legalFirstName: '',
  scalerAppointmentType: '',
  scalarTrainingType: '',
  checkScaleIdDisplay: '',
};

/** Page sizes, as nr-cbr's search tables (and Client Search). */
const PAGE_SIZES = [20, 50, 100];
const DEFAULT_PAGE_SIZE = 20;

/** The results' sortable columns. Sorted in the browser over the rows the search returns. */
type ScalerSortColumn =
  | 'LICENCE'
  | 'REG_DIST'
  | 'LAST_NAME'
  | 'FIRST_NAME'
  | 'MIDDLE_NAME'
  | 'LICENCE_TYPE'
  | 'SCALER_CLIENT_LOC';

/** What each column sorts on. Licence # is a number, so 9 comes before 10. */
const sortValue = (scaler: Scaler, column: ScalerSortColumn): SortValue => {
  switch (column) {
    case 'LICENCE': {
      const n = Number(scaler.scalerLicenceNo);
      return Number.isFinite(n) && scaler.scalerLicenceNo ? n : scaler.scalerLicenceNo;
    }
    case 'REG_DIST':
      return scaler.orgUnitName;
    case 'LAST_NAME':
      return scaler.clientName;
    case 'FIRST_NAME':
      return scaler.legalFirstName;
    case 'MIDDLE_NAME':
      return scaler.legalMiddleName;
    case 'LICENCE_TYPE':
      return scaler.licenceType;
    case 'SCALER_CLIENT_LOC':
      return scaler.scalerClientLoc;
  }
};


type ScalerSearchPageProps = {
  // When true, this page is rendered in a modal; infer modal-specific UI like no breadcrumbs and no gutters.
  modalMode?: boolean;
  onScalerSelect?: (scaler: Scaler) => void;
  hidePageTitle?: boolean;
};

const ScalerSearch: React.FC<ScalerSearchPageProps> = ({
  modalMode,
  onScalerSelect,
  hidePageTitle = false,
}) => {
  const { userToken, user } = useAuth();
  const navigate = useNavigate();

  const isClientRestricted = user?.isClientRestricted ?? false;
  // The client currently switched to, not simply the first one held: a multi-client user searches as
  // one client at a time, and this must agree with the scope the API will apply to the same request.
  const { activeClient: restrictedClient } = useActiveClient();

  // Persist list state across navigation only for the standalone route, never for the modal picker.
  const isModal = Boolean(modalMode);
  const persist = !isModal;

  const [formData, setFormData] = usePersistentState<ScalerSearchForm>('scalerQuery.formData', DEFAULT_FORM, persist);

  const [hasSearched, setHasSearched] = usePersistentState('scalerQuery.hasSearched', false, persist);
  // Cache the submitted search params (not the result rows) so returning to the page re-fetches
  // fresh data — any create/edit/delete done elsewhere is reflected instead of a stale cached list.
  const [lastSearchParams, setLastSearchParams] = usePersistentState<ScalerSearchParams | undefined>(
    'scalerQuery.lastSearchParams',
    undefined,
    persist,
  );
  // Result rows are ephemeral: re-fetched on mount from the cached params, never persisted.
  const [lastData, setLastData] = useState<Scaler[] | undefined>(undefined);

  const [page, setPage] = usePersistentState('scalerQuery.page', 0, persist);
  const [storedPageSize, setPageSize] = usePersistentState('scalerQuery.pageSize', DEFAULT_PAGE_SIZE, persist);
  // A size saved before the choices changed (10 or 25) falls back to the default.
  const pageSize = PAGE_SIZES.includes(storedPageSize) ? storedPageSize : DEFAULT_PAGE_SIZE;
  // Header sort (nr-cbr's combination sort). Kept across new searches; cleared by Clear.
  const [sort, setSort] = usePersistentState<SortOrder<ScalerSortColumn>>('scalerQuery.sortOrder', [], persist);

  const mutation = useMutation({
    mutationFn: async (params: ScalerSearchParams) => {
      const token = await userToken();
      return API.scalers.searchScalers(params, token);
    },
    onSuccess: (data) => {
      setLastData(data);
    },
  });

  // The check scale # search looks the record up before leaving the form, as legacy
  // QueriesScalersSearchAction.search() did: a miss is a field error here, not the view's generic one.
  const [checkScaleError, setCheckScaleError] = useState<string | null>(null);
  const checkScaleLookup = useMutation({
    mutationFn: async (checkScaleId: string) => {
      const token = await userToken();
      return API.checkScale.findCheckScale(checkScaleId, token);
    },
    onSuccess: (checkScale) => {
      if (checkScale) {
        // The record's own id, so "0042" opens /check-scales/view/42.
        navigate(`/check-scales/view/${checkScale.checkScaleId}`);
      } else {
        setCheckScaleError('No records were found.');
      }
    },
  });

  // On return to the page (remount), re-run the last search so the list reflects any changes
  // made elsewhere. Mount-only: a fresh page with no prior search leaves this inert.
  useEffect(() => {
    if (hasSearched && lastSearchParams) {
      mutation.mutate(lastSearchParams);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seed + lock the client filter to a restricted user's own client (the server enforces this too).
  useEffect(() => {
    if (isClientRestricted && restrictedClient && formData.clientNumber !== restrictedClient) {
      setFormData((prev) => ({ ...prev, clientNumber: restrictedClient }));
    }
  }, [isClientRestricted, restrictedClient, formData.clientNumber, setFormData]);

  // The search returns every match (up to the system maximum), so sorting and paging happen here, over
  // those rows. With no header sort they stay in the search's own order (by licence #).
  const sortedRows = useMemo(
    () => (lastData ? sortRows(lastData, sort, sortValue) : []),
    [lastData, sort],
  );
  const pageRows = useMemo(
    () => sortedRows.slice(page * pageSize, page * pageSize + pageSize),
    [sortedRows, page, pageSize],
  );

  // Surface a failed search as an error banner. Without this, an errored request left the prior
  // successful results on screen unchanged — the stale-results-instead-of-error bug.
  const serverError = useMemo(() => {
    // doSearch clears the other search's error before running one, so at most one of these is set.
    const error = checkScaleLookup.isError ? checkScaleLookup.error : mutation.isError ? mutation.error : null;
    if (!error) {
      return null;
    }
    return extractApiError(error, 'An error occurred while searching. Please try again.');
  }, [mutation.isError, mutation.error, checkScaleLookup.isError, checkScaleLookup.error]);

  const loadAppointmentTypes = useCallback(async () => {
    const token = await userToken();
    return API.lov.getAppointmentTypeLov(undefined, token);
  }, [userToken]);

  const {
    data: appointmentTypes,
    isLoading: isLoadingAppointmentTypes,
    error: appointmentTypesError,
  } = useLovOptions<AppointmentTypeLov>(loadAppointmentTypes, {
    errorMessage: 'Could not load appointment types.',
    cacheKey: APPOINTMENT_TYPE_LOV,
  });

  // Exam / Upgrade is the SCALER_TRAINING_TYPE LOV (legacy scalerSearch.jsp dropList), the same
  // list the scaler create/edit Exams & Upgrades section uses — not a two-value Exam/Upgrade choice.
  const loadTrainingTypes = useCallback(async () => {
    const token = await userToken();
    return API.lov.getScalerTrainingTypeLov(token);
  }, [userToken]);

  const {
    data: trainingTypes,
    isLoading: isLoadingTrainingTypes,
    error: trainingTypesError,
  } = useLovOptions<ScalerTrainingTypeLov>(loadTrainingTypes, {
    errorMessage: 'Could not load exam / upgrade types.',
    cacheKey: 'scaler-training-type-lov',
  });

  const loadLicenceTypes = useCallback(async () => {
    const token = await userToken();
    return API.lov.getStaticLov({ tableKey: 'SCALER_LICENCE_TYPE_CODE' }, token);
  }, [userToken]);

  const { data: licenceTypes } = useLovOptions<StaticLov>(loadLicenceTypes, {
    errorMessage: 'Could not load licence types.',
    cacheKey: 'static-lov-scaler-licence-type-code',
  });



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
  const preventFocusScroll = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  }, []);

  const handleModalScalerSelect = useCallback((e: React.MouseEvent<HTMLButtonElement>, scaler: Scaler) => {
    stopModalSelectEvent(e);

    const nativeEvent = e.nativeEvent as Event & {
      stopImmediatePropagation?: () => void;
    };
    nativeEvent.stopImmediatePropagation?.();

    const activeElement = document.activeElement as HTMLElement | null;
    activeElement?.blur?.();

    onScalerSelect?.(scaler);
  }, [onScalerSelect, stopModalSelectEvent]);

  // The Licence # cell: in the picker dialog a button that chooses that scaler; on the page a link to
  // the scaler's record.
  const renderLicence = useCallback(
    (scaler: Scaler) => {
      const display = String(scaler.scalerLicenceNo ?? '');
      if (isModal && onScalerSelect) {
        return (
          <button
            type="button"
            className="scaler-search__choose"
            onPointerDown={stopModalSelectEvent}
            onMouseDown={stopModalSelectEvent}
            onTouchStart={stopModalSelectEvent}
            onClick={(e) => handleModalScalerSelect(e, scaler)}
          >
            {display}
          </button>
        );
      }
      return (
        <PermissionLink
          permission={PERMISSIONS.SCALER_READ}
          to={`/scalers/view/${encodeURIComponent(display)}`}
          title="Scaler Record"
        >
          {display}
        </PermissionLink>
      );
    },
    [handleModalScalerSelect, isModal, onScalerSelect, stopModalSelectEvent],
  );

  const columns: SearchResultsColumn<Scaler, ScalerSortColumn>[] = [
    { column: 'LICENCE', label: 'Licence #', value: renderLicence },
    { column: 'REG_DIST', label: 'Reg / Dist', value: (s) => s.orgUnitName },
    { column: 'LAST_NAME', label: 'Last Name', value: (s) => s.clientName },
    { column: 'FIRST_NAME', label: 'First Name', value: (s) => s.legalFirstName },
    { column: 'MIDDLE_NAME', label: 'Middle Name', value: (s) => s.legalMiddleName },
    { column: 'LICENCE_TYPE', label: 'Licence Type', value: (s) => s.licenceType },
    { column: 'SCALER_CLIENT_LOC', label: 'Scaler (Client / Loc)', value: (s) => s.scalerClientLoc },
  ];

  /** A header click (nr-cbr): add the column ascending, flip it to descending, then drop it. */
  const handleSortChange = (next: SortOrder<ScalerSortColumn>) => {
    setSort(next);
    // Back to the first page: page 4 in one order is a different twenty scalers in another.
    setPage(0);
  };

  const handleElementChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'checkScaleIdDisplay') {
      setCheckScaleError(null);
    }
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };


  const doSearch = () => {
    // An empty check scale # falls through to the parameter search, as it did in legacy.
    const checkScaleId = formData.checkScaleIdDisplay.trim();
    if (!isModal && checkScaleId) {
      checkScaleLookup.reset();
      // Drop a failed parameter search's banner so it can't sit beside the check scale # result.
      if (mutation.isError) {
        mutation.reset();
      }
      if (!/^-?\d+$/.test(checkScaleId)) {
        setCheckScaleError('Check Scale # must be a number.');
        return;
      }
      setCheckScaleError(null);
      checkScaleLookup.mutate(checkScaleId);
      return;
    }

    checkScaleLookup.reset();
    setCheckScaleError(null);
    setHasSearched(true);
    setPage(0);

    const params: ScalerSearchParams = {
      scalerLicenceNo: formData.scalerLicenceNo || undefined,
      clientNumber: formData.clientNumber || undefined,
      orgUnitNo: formData.orgUnitNo ? Number(formData.orgUnitNo) : undefined,
      clientName: formData.clientName || undefined,
      legalFirstName: formData.legalFirstName || undefined,
      scalarTrainingType: formData.scalarTrainingType || undefined,
      scalerLicenceTypeCode: formData.scalerLicenceTypeCode || undefined,
      scalerAppointmentType: formData.scalerAppointmentType || undefined,
      // The search's own order (licence #); the results' headers re-sort it.
      primarySort: 1,
      secondarySort: 0,
    };

    setLastSearchParams(params);
    mutation.mutate(params);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch();
  };

  const handleReset = () => {
    setFormData(
      isClientRestricted && restrictedClient
        ? { ...DEFAULT_FORM, clientNumber: restrictedClient }
        : DEFAULT_FORM,
    );
    setHasSearched(false);
    setLastSearchParams(undefined);
    setLastData(undefined);
    setPage(0);
    setPageSize(DEFAULT_PAGE_SIZE);
    setSort([]);
    mutation.reset();
    checkScaleLookup.reset();
    setCheckScaleError(null);
  };

  const busy = mutation.isPending || checkScaleLookup.isPending;

  const formFields = (
    // Four criteria per row, as Client Search and nr-cbr's Site Search. Ordering is by the results'
    // column headers.
    <div className="scaler-search__criteria">
      <TextInput
        id="scalerLicenceNo"
        name="scalerLicenceNo"
        labelText="Licence #"
        value={formData.scalerLicenceNo}
        onChange={handleElementChange}
        disabled={mutation.isPending}
      />
      <DistrictSelect
        id="orgUnitNo"
        value={formData.orgUnitNo}
        onChange={(value) => setFormData((prev) => ({ ...prev, orgUnitNo: value }))}
        hideLabel={false}
        labelText="Reg / Dist"
        emptyText="Any district"
        disabled={mutation.isPending}
      />
      <div className="scaler-search__client-loc">
        {isClientRestricted ? (
          // An external user only ever searches their own client (the API enforces it too).
          <TextInput
            id="scalerClient"
            labelText="Scaler (Client)"
            value={formData.clientNumber}
            readOnly
          />
        ) : (
          // nr-cbr's type-ahead client picker. A scaler is always client location 00, so only
          // location-00 clients are suggested.
          <ClientCombo
            // Not "clientNumber": the client-search dialog (also mounted on this page) uses that id.
            id="scalerClient"
            titleText="Scaler (Client)"
            placeholder="Search for a client"
            clientLocnCode="00"
            selectedLabel={formData.clientLabel}
            disabled={mutation.isPending}
            onSelect={(client) =>
              setFormData((prev) => ({
                ...prev,
                clientNumber: client?.clientNumber ?? '',
                clientLabel: client ? clientLabel(client) : '',
              }))
            }
            // A client number typed in full (all digits) still searches by number, as the old
            // client box allowed; other text that matches no suggestion filters nothing.
            onTermChange={(term) =>
              setFormData((prev) => ({
                ...prev,
                clientNumber: /^\d{1,8}$/.test(term.trim()) ? term.trim() : '',
                clientLabel: '',
              }))
            }
          />
        )}
      </div>
      <Select
        id="scalerLicenceTypeCode"
        name="scalerLicenceTypeCode"
        labelText="Licence Type"
        value={formData.scalerLicenceTypeCode}
        onChange={handleElementChange}
        disabled={mutation.isPending}
      >
        <SelectItem value="" text="Any licence type" />
        {(licenceTypes ?? [])
          .filter((lov) => lov.code && lov.description)
          .map((lov) => (
            <SelectItem key={String(lov.code)} value={String(lov.code)} text={String(lov.description)} />
          ))}
      </Select>
      <TextInput
        id="clientName"
        name="clientName"
        labelText="Last Name"
        value={formData.clientName}
        onChange={handleElementChange}
        disabled={mutation.isPending}
      />
      <TextInput
        id="legalFirstName"
        name="legalFirstName"
        labelText="First Name"
        value={formData.legalFirstName}
        onChange={handleElementChange}
        disabled={mutation.isPending}
      />
      <Select
        id="scalerAppointmentType"
        name="scalerAppointmentType"
        labelText="Appointment Type"
        value={formData.scalerAppointmentType}
        onChange={handleElementChange}
        disabled={isLoadingAppointmentTypes || mutation.isPending}
        invalid={Boolean(appointmentTypesError)}
        invalidText={appointmentTypesError ?? undefined}
      >
        <SelectItem value="" text="Any appointment type" />
        {(appointmentTypes ?? [])
          .filter((t) => t.code)
          .map((t) => (
            <SelectItem key={String(t.code)} value={String(t.code)} text={String(t.description)} />
          ))}
      </Select>
      <Select
        id="scalarTrainingType"
        name="scalarTrainingType"
        labelText="Exam / Upgrade"
        value={formData.scalarTrainingType}
        onChange={handleElementChange}
        disabled={isLoadingTrainingTypes || mutation.isPending}
        invalid={Boolean(trainingTypesError)}
        invalidText={trainingTypesError ?? undefined}
      >
        <SelectItem value="" text="Any exam / upgrade" />
        {(trainingTypes ?? [])
          .filter((t) => t.code)
          .map((t) => (
            <SelectItem key={String(t.code)} value={String(t.code)} text={String(t.description ?? t.code)} />
          ))}
      </Select>

      {/* Legacy's "OR enter check scale #": a filled-in Check Scale # opens that check scale directly
          and the criteria above are ignored; left blank, Search runs the criteria. Page only — the
          picker dialog chooses a scaler. */}
      {!isModal && (
        <PermissionGate permission={PERMISSIONS.CHECK_SCALE_QUERY}>
          <div className="scaler-search__check-scale">
            <TextInput
              id="checkScaleIdDisplay"
              name="checkScaleIdDisplay"
              labelText="Check Scale #"
              helperText="Opens that check scale directly; the other criteria are ignored."
              value={formData.checkScaleIdDisplay}
              onChange={handleElementChange}
              maxLength={15}
              invalid={Boolean(checkScaleError)}
              invalidText={checkScaleError ?? undefined}
              readOnly={checkScaleLookup.isPending}
            />
          </div>
        </PermissionGate>
      )}
    </div>
  );

  // Clear / Search on a row of their own, right-aligned (nr-cbr, Client Search).
  const actions = (
    <div className="scaler-search__actions">
      <Button
        type="button"
        kind="ghost"
        onMouseDown={preventFocusScroll}
        onClick={handleReset}
        disabled={busy}
      >
        Clear
      </Button>
      <Button
        type="submit"
        onMouseDown={preventFocusScroll}
        onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
          e.preventDefault();
          doSearch();
        }}
        renderIcon={SearchIcon}
        disabled={busy}
      >
        Search
      </Button>
    </div>
  );

  const errorBanner = serverError ? (
    <InlineNotification
      kind="error"
      lowContrast
      title="Search failed"
      subtitle={serverError}
      onCloseButtonClick={() => {
        mutation.reset();
        checkScaleLookup.reset();
      }}
      className="scaler-search__notification"
    />
  ) : null;

  const resultsTable = mutation.isError ? null : (
    <SearchResultsTable
      title="Scalers"
      emptyText="No scalers found."
      testId="scaler-search"
      columns={columns}
      rows={pageRows}
      rowKey={(scaler) => String(scaler.scalerLicenceNo ?? scaler.scalerClientLoc ?? '')}
      totalItems={sortedRows.length}
      loading={mutation.isPending || (hasSearched && !lastData)}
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

  // The picker dialog (choosing a scaler from another screen): no page title or breadcrumb, and
  // results under the form once a search has been run.
  if (isModal) {
    return (
      <Grid className="scaler-search-page scaler-search-page--modal">
        <Column lg={16} md={8} sm={4}>
          {!hidePageTitle ? <PageTitle title="Queries - Scalers" noGutter useColumn={false} /> : null}
          <div className="scaler-search-form scs__form" role="form">
            <h4 className="scs__form__section-title">Choose your search parameters.</h4>
            {errorBanner}
            {formFields}
            {actions}
          </div>
        </Column>
        {hasSearched && (
          <Column lg={16} md={8} sm={4} className="scaler-search-results">
            {resultsTable}
          </Column>
        )}
      </Grid>
    );
  }

  return (
    // Laid out as Client Search / nr-cbr's Site Search: title, criteria, then the results, which
    // appear only once a search has been run.
    <Grid fullWidth className="default-grid scaler-search-page">
      <PageTitle
        title="Scaler Search"
        subtitle="Find a scaler by licence, district, client, name, licence type, appointment or exam."
        // A link, as nr-cbr's "Inventory": the Queries section opens on its first screen.
        breadCrumbs={[{ name: 'Queries', path: '/client' }]}
      >
        {/* A page action, at the right of the title: available whether or not a search has run. */}
        <PermissionGate permission={PERMISSIONS.SCALER_CREATE}>
          <div className="page-title-actions">
            <Button type="button" kind="primary" onClick={() => navigate('/scalers/create')}>
              Create Scaler
            </Button>
          </div>
        </PermissionGate>
      </PageTitle>

      {errorBanner && (
        <Column sm={4} md={8} lg={16}>
          {errorBanner}
        </Column>
      )}

      <Column sm={4} md={8} lg={16}>
        <Form onSubmit={handleSubmit} className="scaler-search-form">
          {formFields}
          {actions}
        </Form>
      </Column>

      {hasSearched && (
        <Column sm={4} md={8} lg={16} className="scaler-search-results">
          {resultsTable}
        </Column>
      )}
    </Grid>
  );
};

export { ScalerSearch };
export default ScalerSearch;
