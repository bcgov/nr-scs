import { Search as SearchIcon } from "@carbon/icons-react";
import {
  Column,
  Form,
  Grid,
  InlineNotification,
  TextInput,
} from "@carbon/react";
import { useQuery } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useState } from "react";

import Button from "@/components/core/Button";
import ClientCombo from "@/components/core/ClientCombo";
import PageTitle from "@/components/core/PageTitle";
import { useLockedClientLabel } from "@/components/core/LockedClientField/useLockedClientLabel";

import ClientSearchResults from "./ClientSearchResults";

import { useActiveClient } from "@/context/activeClient/useActiveClient";
import { useAuth } from "@/context/auth/useAuth";
import { useFieldErrors } from "@/hooks/useFieldErrors";
import usePersistentState from "@/hooks/usePersistentState";
import API from "@/services/APIs";
import {
  type Client,
  type ClientSearchParams,
  type ClientSortColumn,
} from "@/services/clients.service";
import { clientLabel } from "@/utils/clientSearch";
import { extractApiError } from "@/utils/extractApiError";
import { sortParams, type SortOrder } from "@/utils/headerSort";

import "./index.scss";

interface FormData {
  clientNumber: string;
  clientLocnCode: string;
  /** The picked suggestion's label, shown in the type-ahead (not a criterion). */
  clientLabel?: string;
  /**
   * Text in the Client type-ahead that is neither a picked client nor a client number: Search refuses
   * it rather than silently searching without a client.
   */
  clientTextUnrecognised?: boolean;
  companyName: string;
  lastName: string;
  firstName: string;
}

/** Page sizes, as nr-cbr's search tables. */
const PAGE_SIZES = [20, 50, 100];

/**
 * A client typed in full rather than picked: a client number ("00012345"), or one with a location
 * ("00012345-01", "00012345 / 01") — up to 8 digits, then a "-", "/" or space (whitespace around it
 * allowed) and 1–2 digits. Null for any other text. Parsed in two steps, with no overlapping
 * quantifiers, so a long run of spaces cannot make the match backtrack.
 */
const parseTypedClient = (term: string): { clientNumber: string; clientLocnCode: string } | null => {
  const match = /^(\d{1,8})(\D*)(\d{0,2})$/.exec(term.trim());
  if (!match) {
    return null;
  }
  const [, clientNumber, separator, clientLocnCode] = match;
  if (!clientLocnCode) {
    return separator ? null : { clientNumber, clientLocnCode: "" };
  }
  const mark = separator.trim();
  const validSeparator = mark === "-" || mark === "/" || (mark === "" && separator.includes(" "));
  return validSeparator ? { clientNumber, clientLocnCode } : null;
};
const DEFAULT_PAGE_SIZE = 20;

/** Shown under the Client type-ahead when its text is neither a pick nor a client number. */
const UNRECOGNISED_CLIENT_MESSAGE = "Pick a client from the list or type a client number";

/** Legacy clientSearch.jsp's maxlengths. */
const MAX_LENGTH = { companyName: 60, lastName: 30, firstName: 30 } as const;

type ClientSearchPageProps = {
  // When true, this page is rendered in a modal; infer modal-specific UI like no breadcrumbs and no gutters.
  modalMode?: boolean;
  onClientSelect?: (client: Client) => void;
  hidePageTitle?: boolean;
};

/**
 * The search the page shows: a client-restricted user's own client, listed straight away (nothing until
 * the active client is known), or else the criteria last submitted (nothing before the first Search).
 */
const currentSearchParams = (
  listsOwnClient: boolean,
  restrictedClient: string | undefined,
  submitted: ClientSearchParams | undefined,
): ClientSearchParams | undefined => {
  if (!listsOwnClient) {
    return submitted;
  }
  return restrictedClient ? { clientNumber: restrictedClient } : undefined;
};

const ClientSearchPage: React.FC<ClientSearchPageProps> = ({
  modalMode,
  onClientSelect,
  hidePageTitle = false,
}) => {
  const { userToken, user } = useAuth();

  const isClientRestricted = user?.isClientRestricted ?? false;
  const { activeClient: restrictedClient } = useActiveClient();
  // A client-restricted user's header names the one client they can search.
  const restrictedClientLabel = useLockedClientLabel(isClientRestricted ? (restrictedClient ?? "") : "");

  // Persist list state across navigation only for the standalone route, never for the modal picker.
  const isModal = Boolean(modalMode);
  const persist = !isModal;

  const [formData, setFormData] = usePersistentState<FormData>(
    "clientQuery.formData",
    {
      clientNumber: "",
      clientLocnCode: "",
      companyName: "",
      lastName: "",
      firstName: "",
    },
    persist,
  );

  // The criteria the current results belong to — a snapshot taken when Search was pressed, so editing
  // a field after a search neither runs a query per keystroke nor changes what the visible results
  // claim to be. `undefined` means no search has been run, which keeps the table off the screen.
  // Persisted (not the rows), so returning to the page re-fetches fresh data.
  const [submitted, setSubmitted] = usePersistentState<
    ClientSearchParams | undefined
  >("clientQuery.lastSearchParams", undefined, persist);
  // A client-restricted user (Scale Site Owner, Industry Scaler) can only ever see their own client's
  // locations, so the page lists them straight away, with no criteria to fill in and no Search to press.
  // The picker dialog keeps its form.
  const listsOwnClient = isClientRestricted && !isModal;
  const searchParams = currentSearchParams(listsOwnClient, restrictedClient, submitted);
  const hasSearched = searchParams !== undefined;

  // Zero-based, as the backend.
  const [page, setPage] = usePersistentState("clientQuery.page", 0, persist);
  const [storedPageSize, setPageSize] = usePersistentState(
    "clientQuery.pageSize",
    DEFAULT_PAGE_SIZE,
    persist,
  );
  // A size saved before the choices changed (10 or 25) falls back to the default.
  const pageSize = PAGE_SIZES.includes(storedPageSize)
    ? storedPageSize
    : DEFAULT_PAGE_SIZE;
  // The headers the results are sorted by, most significant first (nr-cbr's multi-column header
  // sort, done in the database). Kept across new searches; cleared by Clear.
  const [sort, setSort] = usePersistentState<SortOrder<ClientSortColumn>>(
    "clientQuery.sortOrder",
    [],
    persist,
  );
  // The Client type-ahead's inline error: text that is not a client. Computed from the criteria on
  // every render and shown as nr-cbr shows errors (useFieldErrors): once the field has been left, and
  // on Search.
  const validation = useMemo(
    () => ({
      clientNumber:
        !isClientRestricted && formData.clientTextUnrecognised ? UNRECOGNISED_CLIENT_MESSAGE : undefined,
    }),
    [isClientRestricted, formData.clientTextUnrecognised],
  );
  const {
    shown: criteriaErrors,
    leave,
    submit: showAllErrors,
    reset: resetFieldErrors,
  } = useFieldErrors<"clientNumber">(validation);
  const clientError = criteriaErrors.clientNumber;
  // Bumped by Search, so pressing it again with the same criteria re-runs the query.
  const [searchRun, setSearchRun] = useState(0);

  // One page at a time, paged, sorted and counted in the database (as nr-cbr's useSiteSearch): any
  // change of criteria, page, page size or sort is a different query.
  const query = useQuery({
    queryKey: ["clientSearch", searchParams, page, pageSize, sort, searchRun],
    queryFn: async () => {
      const token = await userToken();
      return API.client.searchClients(
        searchParams ?? {},
        { pageNumber: page, pageSize, ...sortParams(sort) },
        token,
      );
    },
    enabled: hasSearched,
    retry: false,
  });

  useEffect(() => {
    if (
      isClientRestricted &&
      restrictedClient &&
      formData.clientNumber !== restrictedClient
    ) {
      setFormData((prev) => ({ ...prev, clientNumber: restrictedClient }));
    }
  }, [
    isClientRestricted,
    restrictedClient,
    formData.clientNumber,
    setFormData,
  ]);

  // A failed search's banner is closed by its close button, until the next search.
  const [errorDismissed, setErrorDismissed] = useState(false);
  const serverError = useMemo(() => {
    if (!query.isError || errorDismissed) {
      return null;
    }
    return extractApiError(
      query.error,
      "An error occurred while searching. Please try again.",
    );
  }, [query.isError, query.error, errorDismissed]);

  /** A header click (nr-cbr): add the column ascending, flip it to descending, then drop it. */
  const handleSortChange = useCallback(
    (next: SortOrder<ClientSortColumn>) => {
      setSort(next);
      // Back to the first page: page 4 in one order is a different twenty clients in another.
      setPage(0);
    },
    [setSort, setPage],
  );

  const stopModalSelectEvent = useCallback(
    (e: React.SyntheticEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
    },
    [],
  );

  // In the modal picker the action buttons sit inside Carbon's scrollable modal body. When the
  // body overflows (small screens), Carbon's Modal focus-trap `handleBlur` calls
  // `scrollIntoView({ block: 'center' })` on whatever element receives focus. Clicking a button
  // focuses it on mousedown, so Carbon re-centers it mid-click — moving it out from under the
  // pointer before mouseup, so `click` never fires (the press is "eaten" and the modal scrolls).
  // Preventing the mousedown default stops the button taking focus via pointer, so Carbon's
  // scroll never triggers and the click lands first time. Keyboard focus (Tab) is unaffected.
  const preventFocusScroll = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
    },
    [],
  );

  const handleModalClientSelect = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>, client: Client) => {
      stopModalSelectEvent(e);

      const nativeEvent = e.nativeEvent as Event & {
        stopImmediatePropagation?: () => void;
      };
      nativeEvent.stopImmediatePropagation?.();

      const activeElement = document.activeElement as HTMLElement | null;
      activeElement?.blur?.();

      onClientSelect?.(client);
    },
    [onClientSelect, stopModalSelectEvent],
  );

  // In the picker dialog the Client cell is a button that chooses that client; on the page it is text.
  const renderClient = useCallback(
    (client: Client) => {
      const display =
        client.client ??
        `${client.clientNumber ?? ""}/${client.clientLocnCode ?? ""}`;
      if (!(isModal && onClientSelect)) {
        return display;
      }
      return (
        <button
          type="button"
          className="client-search__choose"
          onPointerDown={stopModalSelectEvent}
          onMouseDown={stopModalSelectEvent}
          onTouchStart={stopModalSelectEvent}
          onClick={(e) => handleModalClientSelect(e, client)}
        >
          {display}
        </button>
      );
    },
    [handleModalClientSelect, isModal, onClientSelect, stopModalSelectEvent],
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const doSearch = () => {
    if (!showAllErrors()) {
      return;
    }
    // Back to page one: the previous page number belongs to the previous result set.
    setPage(0);
    setErrorDismissed(false);
    setSubmitted({
      clientNumber: formData.clientNumber || undefined,
      clientLocnCode: formData.clientLocnCode || undefined,
      companyName: formData.companyName || undefined,
      lastName: formData.lastName || undefined,
      firstName: formData.firstName || undefined,
    });
    setSearchRun((run) => run + 1);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch();
  };

  const handleReset = () => {
    setFormData({
      clientNumber:
        isClientRestricted && restrictedClient ? restrictedClient : "",
      clientLocnCode: "",
      clientLabel: "",
      clientTextUnrecognised: false,
      companyName: "",
      lastName: "",
      firstName: "",
    });
    resetFieldErrors();
    setSubmitted(undefined);
    setPage(0);
    setPageSize(DEFAULT_PAGE_SIZE);
    setSort([]);
  };

  const formFields = (
    // Four criteria per row, as nr-cbr's Site Search lays out its criteria. Ordering is by the
    // results' column headers.
    <div className="client-search__criteria">
      {/* A client-restricted user is held to their own client (the API enforces it too), which the
          page header names, so the form has no client field for them. */}
      {isClientRestricted ? null : (
        // The type-ahead used on Scaler Search (nr-cbr's client picker), across every location.
        <div onBlur={() => leave("clientNumber")}>
          <ClientCombo
            id="clientNumber"
            titleText="Client"
            placeholder="Search for a client"
            selectedLabel={formData.clientLabel ?? ""}
            onSelect={(client) => {
              setFormData((prev) => ({
                ...prev,
                clientNumber: client?.clientNumber ?? "",
                clientLocnCode: client?.clientLocnCode ?? "",
                clientLabel: client ? clientLabel(client) : "",
                clientTextUnrecognised: false,
              }));
            }}
            // Typed rather than picked: a client number ("00012345") searches by number, and one with a
            // location ("00012345-01", "00012345 / 01") by both. Any other text is not a client: Search
            // refuses it with an inline error rather than searching without a client.
            onTermChange={(term) => {
              const typed = parseTypedClient(term);
              setFormData((prev) => ({
                ...prev,
                clientNumber: typed?.clientNumber ?? "",
                clientLocnCode: typed?.clientLocnCode ?? "",
                clientLabel: "",
                clientTextUnrecognised: term.trim() !== "" && typed === null,
              }));
            }}
            invalid={Boolean(clientError)}
            invalidText={clientError}
          />
        </div>
      )}
      <TextInput
        id="companyName"
        name="companyName"
        maxLength={MAX_LENGTH.companyName}
        labelText="Company Name"
        value={formData.companyName}
        onChange={handleInputChange}
      />
      <TextInput
        id="lastName"
        name="lastName"
        maxLength={MAX_LENGTH.lastName}
        labelText="Last Name"
        value={formData.lastName}
        onChange={handleInputChange}
      />
      <TextInput
        id="firstName"
        name="firstName"
        maxLength={MAX_LENGTH.firstName}
        labelText="First Name"
        value={formData.firstName}
        onChange={handleInputChange}
      />
    </div>
  );

  // Clear / Search on a row of their own, right-aligned (nr-cbr).
  const actions = (
    <div className="client-search__actions">
      <Button
        type="button"
        kind="ghost"
        onMouseDown={preventFocusScroll}
        onClick={handleReset}
        disabled={query.isFetching}
      >
        Clear
      </Button>
      <Button
        type={isModal ? "button" : "submit"}
        onMouseDown={preventFocusScroll}
        onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
          e.preventDefault();
          doSearch();
        }}
        renderIcon={SearchIcon}
        disabled={query.isFetching}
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
        setSubmitted(undefined);
      }}
      className="client-search__notification"
    />
  ) : null;

  const resultsTable = query.isError ? null : (
    <ClientSearchResults
      results={query.data?.content ?? []}
      totalItems={query.data?.totalElements ?? 0}
      loading={query.isFetching}
      // Carbon's Pagination is one-based; the backend is zero-based.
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
      renderClient={renderClient}
    />
  );

  // The modal picker (choosing a client from another screen) keeps its own compact layout: no page
  // title or breadcrumb. Results appear under the form once a search has been run, as on the page.
  if (isModal) {
    return (
      <Grid className="client-search-page client-search-page--modal">
        <Column lg={16} md={8} sm={4}>
          {!hidePageTitle ? (
            <PageTitle title="Queries - Client" noGutter useColumn={false} trail={false} />
          ) : null}
          {/* No submit button here (Search is a plain button in the picker), so Enter submits nothing,
              and a submit never reaches a form the picker was opened from. */}
          <form
            className="client-search-form scs__form"
            aria-label="Client search"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <h4 className="scs__form__section-title ">
              Choose your search parameters.
            </h4>
            {errorBanner}
            {formFields}
            {actions}
          </form>
        </Column>
        {hasSearched && (
          <Column lg={16} md={8} sm={4} className="client-search-results">
            {resultsTable}
          </Column>
        )}
      </Grid>
    );
  }

  return (
    // Laid out as nr-cbr's Site Search: the page title, the criteria form, then the results — which
    // appear only once a search has been run, so an untouched page is the form alone.
    <Grid fullWidth className="default-grid client-search-page">
      <PageTitle
        // A client-restricted user is listed their own client, not given a search.
        title={listsOwnClient ? "Client" : "Client Search"}
        subtitle={
          isClientRestricted
            ? `Client locations of: ${restrictedClientLabel}`
            : "Find a client by client number and location, company name or person's name."
        }
        // A link, as nr-cbr's "Inventory": the Queries section opens on its first screen, this one.
        breadCrumbs={[{ name: "Queries", path: "/client" }]}
      />

      {errorBanner && (
        <Column sm={4} md={8} lg={16}>
          {errorBanner}
        </Column>
      )}

      {listsOwnClient ? null : (
        <Column sm={4} md={8} lg={16}>
          {/* Not `scs__form`: that older shared style caps the form at 82rem and adds 2rem above it,
              which left a gap on the right and under the title. The grid's row gap spaces it here. */}
          <Form onSubmit={handleSubmit} className="client-search-form">
            {formFields}
            {actions}
          </Form>
        </Column>
      )}

      {hasSearched && (
        <Column sm={4} md={8} lg={16} className="client-search-results">
          {resultsTable}
        </Column>
      )}
    </Grid>
  );
};

export default ClientSearchPage;
