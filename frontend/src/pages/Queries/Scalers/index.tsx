import { Search as SearchIcon, TrashCan } from '@carbon/icons-react';
import {
  Button as CarbonButton,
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
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import ClientCombo from '@/components/core/ClientCombo';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import DistrictSelect from '@/components/core/DistrictSelect';
import PageTitle from '@/components/core/PageTitle';
import SearchResultsTable, { type SearchResultsColumn } from '@/components/core/SearchResultsTable';
import LockedClientField from '@/components/core/LockedClientField';
import { useLockedClientLabel } from '@/components/core/LockedClientField/useLockedClientLabel';
import { useActiveClient } from '@/context/activeClient/useActiveClient';
import { useAuth } from '@/context/auth/useAuth';
import { seesScalerLicencesOnly } from '@/context/auth/authUtils';
import { usePermissions } from '@/context/auth/usePermissions';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { useLovOptions } from '@/hooks/useLovOptions';
import usePersistentState from '@/hooks/usePersistentState';
import API from '@/services/APIs';
import type { AppointmentTypeLov, ScalerTrainingTypeLov, StaticLov } from '@/services/lov.service';
import type { Scaler, ScalerSearchParams, ScalerSortColumn } from '@/services/scalers.service';

import { clientLabel } from '@/utils/clientSearch';
import { asText } from '@/utils/display';
import { extractApiError } from '@/utils/extractApiError';
import { APPOINTMENT_TYPE_LOV } from '@/utils/lovCache';

import { sortParams, type SortOrder } from '@/utils/headerSort';

import { useScalerDelete } from './useScalerDelete';
import './index.scss';

type ScalerDeleteButtonProps = {
  licenceNo: Scaler['scalerLicenceNo'];
  disabled: boolean;
  onDelete: (scalerLicenceNo: string) => void;
};

/**
 * A result row's Delete: danger--ghost with the word, as nr-cbr's Site Search and every Actions column
 * here; the licence it deletes is read out to a screen reader. Nothing for a row with no licence #.
 */
const ScalerDeleteButton = ({ licenceNo, disabled, onDelete }: ScalerDeleteButtonProps) => {
  if (!licenceNo) {
    return null;
  }
  return (
    <CarbonButton
      kind="danger--ghost"
      size="sm"
      type="button"
      renderIcon={TrashCan}
      data-testid={`scaler-delete-${licenceNo}`}
      disabled={disabled}
      onClick={() => onDelete(String(licenceNo))}
    >
      Delete <span className="cds--visually-hidden">scaler {licenceNo}</span>
    </CarbonButton>
  );
};
interface ScalerSearchForm {
  scalerLicenceNo: string;
  orgUnitNo: string;
  clientNumber: string;
  clientLocnCode: string;
  /** The picked client's label in the type-ahead ('' when none is picked). Display only. */
  clientLabel: string;
  /**
   * Text in the Scaler (Client) type-ahead that is neither a picked client nor a client number:
   * Search refuses it rather than silently searching without a client.
   */
  clientTextUnrecognised?: boolean;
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

/** Shown under the Scaler (Client) type-ahead when its text is neither a pick nor a client number. */
const UNRECOGNISED_CLIENT_MESSAGE = 'Pick a client from the list or type a client number';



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
  // Leaving for the create page carries the breadcrumb trail (context/breadcrumbTrail), so the
  // create page shows how it was reached; opened from the Create menu it carries none.
  const trailNavigate = useTrailNavigate();

  const isClientRestricted = user?.isClientRestricted ?? false;
  // A Scale Site Owner sees scalers as licence numbers only — those authorized at its sites — and
  // searches by licence # alone (business decision, 2026-12-15; the API applies the same rule).
  const licencesOnly = seesScalerLicencesOnly(user);
  // The client currently switched to, not simply the first one held: a multi-client user searches as
  // one client at a time, and this must agree with the scope the API will apply to the same request.
  const { activeClient: restrictedClient } = useActiveClient();
  // A client-restricted user's header names its client: an owner's scalers are those authorized at that
  // client's sites, and an Industry Scaler's is that client's own.
  const restrictedClientLabel = useLockedClientLabel(isClientRestricted ? (restrictedClient ?? '') : '');

  // Persist list state across navigation only for the standalone route, never for the modal picker.
  const isModal = Boolean(modalMode);
  const persist = !isModal;
  const { can } = usePermissions();
  // nr-cbr's Site Search: Delete sits on the result row, for a role that may delete. Never in the picker.
  const canDelete = !isModal && can(PERMISSIONS.SCALER_DELETE);
  const scalerDelete = useScalerDelete();

  const [formData, setFormData] = usePersistentState<ScalerSearchForm>('scalerQuery.formData', DEFAULT_FORM, persist);

  // The criteria the current results belong to — a snapshot taken when Search was pressed, so editing
  // a field after a search neither runs a query per keystroke nor changes what the visible results
  // claim to be. `undefined` means no search has been run, which keeps the table off the screen.
  // Persisted (not the rows), so returning to the page re-fetches fresh data.
  const [submitted, setSubmitted] = usePersistentState<ScalerSearchParams | undefined>(
    'scalerQuery.lastSearchParams',
    undefined,
    persist,
  );
  // A client-restricted user's list is fixed, so the page lists it straight away, with no criteria and no
  // Search, as the Clients page does: a Scale Site Owner's is the licence numbers authorized at its sites
  // (and its own scaler), an Industry Scaler's is its own client's scaler — the one row legacy's locked
  // search could return. The API binds the caller's client whatever is sent. The picker dialog keeps its
  // form.
  const listsOwnClientScalers = isClientRestricted && !isModal;
  const searchParams: ScalerSearchParams | undefined = listsOwnClientScalers ? {} : submitted;
  const hasSearched = searchParams !== undefined;
  let pageSubtitle = 'Find a scaler by licence, district, client, name, licence type, appointment or exam.';
  if (licencesOnly) {
    pageSubtitle = `Scalers currently authorized at the scale sites of: ${restrictedClientLabel}`;
  } else if (isClientRestricted) {
    pageSubtitle = `Scaler record of: ${restrictedClientLabel}`;
  }

  const [page, setPage] = usePersistentState('scalerQuery.page', 0, persist);
  const [storedPageSize, setPageSize] = usePersistentState('scalerQuery.pageSize', DEFAULT_PAGE_SIZE, persist);
  // A size saved before the choices changed (10 or 25) falls back to the default.
  const pageSize = PAGE_SIZES.includes(storedPageSize) ? storedPageSize : DEFAULT_PAGE_SIZE;
  // The headers the results are sorted by, most significant first (nr-cbr's multi-column header
  // sort, done in the database). Kept across new searches; cleared by Clear.
  const [sort, setSort] = usePersistentState<SortOrder<ScalerSortColumn>>('scalerQuery.sortOrder', [], persist);
  // Bumped by Search, so pressing it again with the same criteria re-runs the query.
  const [searchRun, setSearchRun] = useState(0);

  // One page at a time, paged, sorted and counted in the database (as nr-cbr's useSiteSearch and
  // Client Search): any change of criteria, page, page size or sort is a different query.
  const query = useQuery({
    queryKey: ['scalerSearch', searchParams, page, pageSize, sort, searchRun],
    queryFn: async () => {
      const token = await userToken();
      return API.scalers.searchScalers(
        searchParams ?? {},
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

  // A filled-in Check Scale # (page only) opens that check scale and ignores the other criteria.
  const checkScaleId = formData.checkScaleIdDisplay.trim();
  const usesCheckScale = !isModal && Boolean(checkScaleId);
  // The criteria's inline errors, from the criteria on every render, shown as nr-cbr shows errors
  // (useFieldErrors): a field's once it has been left, all of them on Search. The Scaler (Client)
  // type-ahead refuses text that is not a client, unless the check scale # search ignores it.
  const validation = useMemo(
    () => ({
      checkScaleIdDisplay:
        usesCheckScale && !/^-?\d+$/.test(checkScaleId) ? 'Check Scale # must be a number.' : undefined,
      scalerClient:
        !usesCheckScale && !isClientRestricted && formData.clientTextUnrecognised
          ? UNRECOGNISED_CLIENT_MESSAGE
          : undefined,
    }),
    [checkScaleId, formData.clientTextUnrecognised, isClientRestricted, usesCheckScale],
  );
  // The check scale # search looks the record up before leaving the form, as legacy
  // QueriesScalersSearchAction.search() did: a miss is a field error here, not the view's generic one,
  // shown until the field is changed.
  const [lookupErrors, setLookupErrors] = useState<{ checkScaleIdDisplay?: string }>({});
  const {
    shown: criteriaErrors,
    leave,
    change,
    submit: showAllErrors,
    reset: resetFieldErrors,
  } = useFieldErrors<'checkScaleIdDisplay' | 'scalerClient'>(validation, lookupErrors);
  const checkScaleError = criteriaErrors.checkScaleIdDisplay;
  const clientError = criteriaErrors.scalerClient;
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
        setLookupErrors({ checkScaleIdDisplay: 'No records were found.' });
      }
    },
  });

  // Seed + lock the client filter to a restricted user's own client (the server enforces this too).
  useEffect(() => {
    if (isClientRestricted && restrictedClient && formData.clientNumber !== restrictedClient) {
      setFormData((prev) => ({ ...prev, clientNumber: restrictedClient }));
    }
  }, [isClientRestricted, restrictedClient, formData.clientNumber, setFormData]);

  // Surface a failed search as an error banner. Without this, an errored request left the prior
  // successful results on screen unchanged — the stale-results-instead-of-error bug.
  const serverError = useMemo(() => {
    // doSearch clears the other search's error before running one, so at most one of these is set.
    let error: unknown = null;
    if (checkScaleLookup.isError) {
      error = checkScaleLookup.error;
    } else if (searchFailed) {
      error = query.error;
    }
    if (!error) {
      return null;
    }
    return extractApiError(error, 'An error occurred while searching. Please try again.');
  }, [searchFailed, query.error, checkScaleLookup.isError, checkScaleLookup.error]);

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
      // An owner opens only its own client's scaler; every other row is a licence number to it (the API
      // fills the client only on the owner's own row).
      const isOwnersOwn = Boolean(restrictedClient && scaler.scalerClientLoc?.startsWith(restrictedClient));
      if (licencesOnly && !isOwnersOwn) {
        return display;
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
    [handleModalScalerSelect, isModal, licencesOnly, onScalerSelect, restrictedClient, stopModalSelectEvent],
  );

  const licenceColumn: SearchResultsColumn<Scaler, ScalerSortColumn> = {
    column: 'LICENCE',
    label: 'Licence #',
    value: renderLicence,
  };
  // An owner sees every column, but only its own scaler carries values: another person's scaler is a
  // licence number to it, so the rest of that row reads "—". It sorts by licence # alone (the API
  // ignores any other sort, which would hint at whose licence is whose), so the other headers are plain.
  const detailColumns: SearchResultsColumn<Scaler, ScalerSortColumn>[] = [
    { column: 'REG_DIST', label: 'Reg / Dist', value: (s) => s.orgUnitName },
    { column: 'LAST_NAME', label: 'Last Name', value: (s) => s.clientName },
    { column: 'FIRST_NAME', label: 'First Name', value: (s) => s.legalFirstName },
    { column: 'MIDDLE_NAME', label: 'Middle Name', value: (s) => s.legalMiddleName },
    { column: 'LICENCE_TYPE', label: 'Licence Type', value: (s) => s.licenceType },
    { column: 'SCALER_CLIENT_LOC', label: 'Scaler (Client / Loc)', value: (s) => s.scalerClientLoc },
  ];
  const columns: SearchResultsColumn<Scaler, ScalerSortColumn>[] = licencesOnly
    ? [
        licenceColumn,
        ...detailColumns.map((detail) => ({
          ...detail,
          sortable: false,
          value: (s: Scaler) => asText(detail.value(s)),
        })),
      ]
    : [licenceColumn, ...detailColumns];

  /** A header click (nr-cbr): add the column ascending, flip it to descending, then drop it. */
  const handleSortChange = (next: SortOrder<ScalerSortColumn>) => {
    setSort(next);
    // Back to the first page: page 4 in one order is a different twenty scalers in another.
    setPage(0);
  };

  const handleElementChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'checkScaleIdDisplay') {
      change('checkScaleIdDisplay');
    }
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };


  const doSearch = () => {
    // The last lookup's miss is replaced by this search's outcome.
    setLookupErrors({});
    checkScaleLookup.reset();
    // An empty check scale # falls through to the parameter search, as it did in legacy.
    if (usesCheckScale) {
      // Drop a failed parameter search's banner so it can't sit beside the check scale # result.
      setErrorDismissed(true);
      if (!showAllErrors()) {
        return;
      }
      checkScaleLookup.mutate(checkScaleId);
      return;
    }

    if (!showAllErrors()) {
      return;
    }
    setErrorDismissed(false);
    setPage(0);

    // An owner's search takes the licence # alone; the API ignores anything else it is sent.
    const params: ScalerSearchParams = licencesOnly
      ? { scalerLicenceNo: formData.scalerLicenceNo || undefined }
      : {
          scalerLicenceNo: formData.scalerLicenceNo || undefined,
          clientNumber: formData.clientNumber || undefined,
          orgUnitNo: formData.orgUnitNo ? Number(formData.orgUnitNo) : undefined,
          clientName: formData.clientName || undefined,
          legalFirstName: formData.legalFirstName || undefined,
          scalarTrainingType: formData.scalarTrainingType || undefined,
          scalerLicenceTypeCode: formData.scalerLicenceTypeCode || undefined,
          scalerAppointmentType: formData.scalerAppointmentType || undefined,
        };

    // The rows are ordered by the results' headers (licence # when none is chosen).
    setSubmitted(params);
    setSearchRun((run) => run + 1);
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
    setSubmitted(undefined);
    setPage(0);
    setPageSize(DEFAULT_PAGE_SIZE);
    setSort([]);
    setErrorDismissed(false);
    checkScaleLookup.reset();
    setLookupErrors({});
    resetFieldErrors();
  };

  const busy = query.isFetching || checkScaleLookup.isPending;

  const licenceInput = (
    <TextInput
      id="scalerLicenceNo"
      name="scalerLicenceNo"
      labelText="Licence #"
      value={formData.scalerLicenceNo}
      onChange={handleElementChange}
      disabled={query.isFetching}
    />
  );

  // A Scale Site Owner searches the scalers authorized at its sites by licence # alone.
  const formFields = licencesOnly ? (
    <div className="scaler-search__criteria">{licenceInput}</div>
  ) : (
    // Four criteria per row, as Client Search and nr-cbr's Site Search. Ordering is by the results'
    // column headers.
    <div className="scaler-search__criteria">
      {/* A client-restricted user's own client, as read-only text: first, since it scopes every other
          criterion. */}
      {isClientRestricted ? (
        <div className="scaler-search__client-loc">
          {/* An external user only ever searches their own client (the API enforces it too): shown as
              read-only text, number and name. */}
          <LockedClientField label="Scaler (Client)" clientNumber={formData.clientNumber} valueId="scalerClient" />
        </div>
      ) : null}
      {licenceInput}
      <DistrictSelect
        id="orgUnitNo"
        value={formData.orgUnitNo}
        onChange={(value) => setFormData((prev) => ({ ...prev, orgUnitNo: value }))}
        hideLabel={false}
        labelText="Reg / Dist"
        placeholder="Any district"
        disabled={query.isFetching}
      />
      {isClientRestricted ? null : (
        <div className="scaler-search__client-loc" onBlur={() => leave('scalerClient')}>
          {/* nr-cbr's type-ahead client picker. A scaler is always client location 00, so only
              location-00 clients are suggested. */}
          <ClientCombo
            // Not "clientNumber": the client-search dialog (also mounted on this page) uses that id.
            id="scalerClient"
            titleText="Scaler (Client)"
            placeholder="Search for a client"
            clientLocnCode="00"
            selectedLabel={formData.clientLabel}
            disabled={query.isFetching}
            onSelect={(client) => {
              setFormData((prev) => ({
                ...prev,
                clientNumber: client?.clientNumber ?? '',
                clientLabel: client ? clientLabel(client) : '',
                clientTextUnrecognised: false,
              }));
            }}
            // A client number typed in full (all digits) still searches by number, as the old
            // client box allowed. Any other text is not a client: Search refuses it with an inline
            // error rather than searching without a client.
            onTermChange={(term) => {
              const typed = term.trim();
              const isNumber = /^\d{1,8}$/.test(typed);
              setFormData((prev) => ({
                ...prev,
                clientNumber: isNumber ? typed : '',
                clientLabel: '',
                clientTextUnrecognised: typed !== '' && !isNumber,
              }));
            }}
            invalid={Boolean(clientError)}
            invalidText={clientError}
          />
        </div>
      )}
      <Select
        id="scalerLicenceTypeCode"
        name="scalerLicenceTypeCode"
        labelText="Licence Type"
        value={formData.scalerLicenceTypeCode}
        onChange={handleElementChange}
        disabled={query.isFetching}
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
        disabled={query.isFetching}
      />
      <TextInput
        id="legalFirstName"
        name="legalFirstName"
        labelText="First Name"
        value={formData.legalFirstName}
        onChange={handleElementChange}
        disabled={query.isFetching}
      />
      <Select
        id="scalerAppointmentType"
        name="scalerAppointmentType"
        labelText="Appointment Type"
        value={formData.scalerAppointmentType}
        onChange={handleElementChange}
        disabled={isLoadingAppointmentTypes || query.isFetching}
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
        disabled={isLoadingTrainingTypes || query.isFetching}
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
          <div className="scaler-search__check-scale" onBlur={() => leave('checkScaleIdDisplay')}>
            <TextInput
              id="checkScaleIdDisplay"
              name="checkScaleIdDisplay"
              labelText="Check Scale #"
              helperText="Opens that check scale directly; the other criteria are ignored."
              value={formData.checkScaleIdDisplay}
              onChange={handleElementChange}
              maxLength={15}
              invalid={Boolean(checkScaleError)}
              invalidText={checkScaleError}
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
        // The picker's form is not submitted (Enter does not search there), so its Search is a plain button.
        type={isModal ? 'button' : 'submit'}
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
        setErrorDismissed(true);
        checkScaleLookup.reset();
      }}
      className="scaler-search__notification"
    />
  ) : null;

  // A failed search shows its banner, not the previous search's rows as if they answered it.
  const resultsTable = query.isError ? null : (
    <SearchResultsTable
      title="Scalers"
      emptyText="No scalers found."
      testId="scaler-search"
      columns={columns}
      rows={query.data?.content ?? []}
      rowKey={(scaler) => String(scaler.scalerLicenceNo ?? scaler.scalerClientLoc ?? '')}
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
      renderRowActions={
        canDelete
          ? (scaler) => (
              <ScalerDeleteButton
                licenceNo={scaler.scalerLicenceNo}
                disabled={scalerDelete.isDeleting}
                onDelete={scalerDelete.requestDelete}
              />
            )
          : undefined
      }
    />
  );

  const deleteDialog = scalerDelete.pending ? (
    <Dialog
      open
      heading={`Delete Scaler ${scalerDelete.pending}`}
      variant="confirm"
      data-testid="scaler-delete-dialog"
      onRequestClose={scalerDelete.cancelDelete}
    >
      <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
      <DialogActions>
        <CarbonButton kind="tertiary" size="md" type="button" onClick={scalerDelete.cancelDelete}>
          Cancel
        </CarbonButton>
        <CarbonButton
          kind="danger"
          size="md"
          type="button"
          onClick={scalerDelete.confirmDelete}
          disabled={scalerDelete.isDeleting}
        >
          Delete
        </CarbonButton>
      </DialogActions>
    </Dialog>
  ) : null;

  // The picker dialog (choosing a scaler from another screen): no page title or breadcrumb, and
  // results under the form once a search has been run.
  if (isModal) {
    return (
      <Grid className="scaler-search-page scaler-search-page--modal">
        <Column lg={16} md={8} sm={4}>
          {!hidePageTitle ? <PageTitle title="Queries - Scalers" noGutter useColumn={false} trail={false} /> : null}
          {/* Search runs from the Search button's click only, as before: the form is never submitted. */}
          <form
            className="scaler-search-form scs__form"
            aria-label="Scaler search parameters"
            onSubmit={(e) => e.preventDefault()}
          >
            <h4 className="scs__form__section-title">Choose your search parameters.</h4>
            {errorBanner}
            {formFields}
            {actions}
          </form>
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
        // As the Clients page for a client-restricted user: the heading names the record, not a search.
        title={listsOwnClientScalers ? 'Scaler' : 'Scaler Search'}
        subtitle={pageSubtitle}
        // A link, as nr-cbr's "Inventory": the Queries section opens on its first screen.
        breadCrumbs={[{ name: 'Queries', path: '/client' }]}
      >
        {/* A page action, at the right of the title: available whether or not a search has run. */}
        <PermissionGate permission={PERMISSIONS.SCALER_CREATE}>
          <div className="page-title-actions">
            <Button type="button" kind="primary" onClick={() => trailNavigate('/scalers/create')}>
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

      {listsOwnClientScalers ? null : (
        <Column sm={4} md={8} lg={16}>
          <Form onSubmit={handleSubmit} className="scaler-search-form">
            {formFields}
            {actions}
          </Form>
        </Column>
      )}

      {hasSearched && (
        <Column sm={4} md={8} lg={16} className="scaler-search-results">
          {resultsTable}
        </Column>
      )}

      {deleteDialog}
    </Grid>
  );
};

export { ScalerSearch };
export default ScalerSearch;
