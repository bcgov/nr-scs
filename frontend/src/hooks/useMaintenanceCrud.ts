import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { extractApiError, extractFieldErrors } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';

export type MaintenanceModalMode = 'create' | 'edit' | 'view' | null;
export type FormErrors = Record<string, string>;

export type MaintenanceCrudMessages = {
  load?: string;
  detail?: string;
  save?: string;
  delete?: string;
  deleteBlocked?: string;
};

export type MaintenanceCrudConfig<TListItem, TDetail, TForm, TCreate, TUpdate> = {
  /** Fetch the list. Called on mount and after every mutation, with the last params. */
  search: (params: Record<string, unknown> | undefined, token?: string) => Promise<TListItem[]>;
  /**
   * Fetch a full detail record when a row is opened for view. Omit (with
   * `fetchDetailOnView: false`) for entities whose list rows already carry every
   * field — then the row itself is used as the selected detail.
   */
  getDetail?: (entity: TListItem, token?: string) => Promise<TDetail>;
  create: (payload: TCreate, token?: string) => Promise<TDetail>;
  update: (selected: TDetail, payload: TUpdate, token?: string) => Promise<TDetail>;
  remove: (selected: TDetail, token?: string) => Promise<void>;

  emptyForm: TForm;
  applyToForm: (entity: TDetail) => TForm;
  buildCreatePayload: (form: TForm) => TCreate;
  buildUpdatePayload: (form: TForm, selected: TDetail) => TUpdate;
  validate: (form: TForm, mode: 'create' | 'edit') => FormErrors;

  /** Defaults to true. When false, `getDetail` is not called and the row is the detail. */
  fetchDetailOnView?: boolean;
  /**
   * Optional guard run before delete. Resolve `true` when the record has dependent
   * children and must not be deleted — the confirm dialog is suppressed and
   * `deleteBlocked` is set (drive the modal's "cannot delete" warning from it).
   */
  checkDependents?: (entity: TDetail, token?: string) => Promise<boolean>;

  messages?: MaintenanceCrudMessages;
  /** Params for the initial load (e.g. a default filter value). */
  initialParams?: Record<string, unknown>;
  /**
   * Called after any successful create/update/delete (once the list reload has been kicked off).
   * Use it to invalidate caches downstream of the mutated data — e.g. the LOV caches that feed
   * dropdowns elsewhere in the app, which have no TTL and would otherwise stay stale for the
   * session. Errors thrown here are swallowed so they can't fail an otherwise successful save.
   */
  onMutationSuccess?: () => void | Promise<void>;
  /**
   * Maps a server `fieldErrors[].field` (the request's field name) onto the form key whose input shows
   * it. A field not listed maps to the form key of the same name when the form has one (most forms name
   * their keys after the request); anything else goes to the dialog's error banner.
   */
  serverFieldMap?: Record<string, string>;
};

export type UseMaintenanceCrudResult<TListItem, TDetail, TForm> = {
  items: TListItem[];
  loading: boolean;
  error: string | null;
  reload: (params?: Record<string, unknown>) => Promise<void>;

  modalMode: MaintenanceModalMode;
  selected: TDetail | null;
  detailLoading: boolean;
  formState: TForm;
  /**
   * The errors to show now, by nr-cbr's rule (`useFieldErrors`): `validate` is applied to the form on
   * every render, and a field's error shows once the user has left it (`leaveField`) or after Save;
   * a server error shows beside its field until that field is changed.
   */
  formErrors: FormErrors;
  formMessage: string | null;
  isSubmitting: boolean;
  deleteModalOpen: boolean;
  deleteBlocked: boolean;
  /**
   * A failure from a row action (a row Delete), raised while no record dialog is open — show it on the
   * list, e.g. through `MaintenanceListPage`'s `bannerNotification`. Dialog failures stay in `formMessage`.
   */
  listMessage: string | null;

  openView: (entity: TListItem) => Promise<void>;
  openCreate: () => void;
  openEdit: () => void;
  /** A row's Edit: open the record's dialog straight into its edit form. Cancel then closes it. */
  openEditRow: (entity: TListItem) => Promise<void>;
  cancelEdit: () => void;
  closeModal: () => void;
  updateForm: (patch: Partial<TForm>) => void;
  /** For a field's blur: its error, if any, shows from now on (`MaintenanceFormModal`'s `onFieldBlur`). */
  leaveField: (field: string) => void;
  onSave: () => Promise<void>;
  resetForm: () => void;

  requestDelete: () => Promise<void>;
  /**
   * A row's Delete: run the dependents guard (fetching the detail first when the guard needs it) and
   * open the delete confirmation, or set `deleteBlocked` — no record dialog is opened.
   */
  requestDeleteRow: (entity: TListItem) => Promise<void>;
  confirmDelete: () => Promise<void>;
  cancelDelete: () => void;
  /** Dismiss the "cannot delete" notice a row Delete raised. */
  dismissDeleteBlocked: () => void;
  clearListMessage: () => void;
};

/**
 * Config-driven state machine shared by the maintenance CRUD pages.
 *
 * Owns the list (load + reload after mutations), the create/view/edit modal mode,
 * the form state/errors/message, submit + delete orchestration, and the optional
 * dependent-child delete guard — everything that was hand-written and near-identical
 * across the pages. Per-entity specifics (services, payload shapes, validation,
 * form mapping) arrive through {@link MaintenanceCrudConfig}. Filtering stays with
 * the page: hold the filter value there and call {@link reload} with params.
 *
 * `Reset` restores the original record in edit mode and clears the form in create mode.
 */
export const useMaintenanceCrud = <TListItem, TDetail, TForm, TCreate, TUpdate>(
  config: MaintenanceCrudConfig<TListItem, TDetail, TForm, TCreate, TUpdate>,
): UseMaintenanceCrudResult<TListItem, TDetail, TForm> => {
  const { userToken } = useAuth();

  const {
    getDetail,
    create,
    update,
    remove,
    emptyForm,
    applyToForm,
    buildCreatePayload,
    buildUpdatePayload,
    validate,
    fetchDetailOnView = true,
    checkDependents,
    messages,
    initialParams,
    onMutationSuccess,
    serverFieldMap,
  } = config;

  /**
   * A save's 400 `VALIDATION_ERROR` carries `fieldErrors` (ReferenceDataValidator, FieldValidationException):
   * show each under its input, and only what has no input of its own in the banner.
   */
  const applyServerErrors = (err: unknown) => {
    const formKeys = new Set(Object.keys(emptyForm as object));
    const fieldErrors: FormErrors = {};
    const banner: string[] = [];
    extractFieldErrors(err).forEach(({ field, message }) => {
      const key = serverFieldMap?.[field] ?? (formKeys.has(field) ? field : undefined);
      if (key) {
        fieldErrors[key] = message;
      } else if (message) {
        banner.push(message);
      }
    });
    if (Object.keys(fieldErrors).length === 0 && banner.length === 0) {
      setFormMessage(extractApiError(err, messages?.save ?? 'Could not save record.'));
      return;
    }
    // Errors placed under their inputs get no banner; only those with no input of their own do.
    setServerErrors(fieldErrors);
    setFormMessage(banner.length > 0 ? banner.join(' ') : null);
    if (Object.keys(fieldErrors).length > 0) {
      scrollToError();
    }
  };

  // Run the post-mutation hook without letting a downstream cache-invalidation error surface as a
  // save/delete failure — the record was already persisted and the list reloaded.
  const runMutationSuccess = async () => {
    if (!onMutationSuccess) {
      return;
    }
    try {
      await onMutationSuccess();
    } catch (err) {
      // Best-effort: a failed cache purge must not fail an already-persisted mutation. But a silent
      // swallow re-introduces the exact stale-LOV bug this hook exists to prevent, with no trace —
      // so leave a breadcrumb while still not surfacing it as a save/delete failure.
      console.warn('Post-mutation cache purge failed; dropdowns may serve stale data.', err);
    }
  };

  // Keep the latest config reachable from the memoized `reload` without stale
  // captures, and give reload/detail fetches monotonic sequence numbers so a
  // slow response from a superseded request can't overwrite a newer one.
  const configRef = useRef(config);
  configRef.current = config;
  const reloadSeq = useRef(0);
  const detailSeq = useRef(0);

  const [items, setItems] = useState<TListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<MaintenanceModalMode>(null);
  const [selected, setSelected] = useState<TDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [formState, setFormState] = useState<TForm>(emptyForm);
  // What the server refused on the last save, keyed by form field (see `applyServerErrors`).
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteBlocked, setDeleteBlocked] = useState(false);
  const [listMessage, setListMessage] = useState<string | null>(null);
  // True while the edit form was opened from a row's Edit rather than from the view dialog, so that
  // Cancel closes the dialog instead of falling back to a view the user never opened.
  const editFromRow = useRef(false);

  // Remember the params used for the current list so post-mutation reloads keep
  // the active filter. Seeded with the initial params.
  const lastParams = useRef<Record<string, unknown> | undefined>(initialParams);

  const reload = useCallback(
    async (params?: Record<string, unknown>) => {
      if (params !== undefined) {
        lastParams.current = params;
      }
      const seq = (reloadSeq.current += 1);
      try {
        setLoading(true);
        setError(null);
        const token = await userToken();
        const results = await configRef.current.search(lastParams.current, token);
        if (seq !== reloadSeq.current) { // superseded by a newer reload
          return;
        }
        setItems(Array.isArray(results) ? results : []);
      } catch (err) {
        if (seq !== reloadSeq.current) {
          return;
        }
        setError(extractApiError(err, configRef.current.messages?.load ?? 'Could not load records.'));
        setItems([]);
      } finally {
        if (seq === reloadSeq.current) {
          setLoading(false);
        }
      }
    },
    // Reads config through configRef, so it only needs to change with the token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userToken],
  );

  useEffect(() => {
    void reload(initialParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The form's own errors, from its current values on every render; `useFieldErrors` decides which show.
  const ownErrors = useMemo<FormErrors>(
    () => (modalMode === 'create' || modalMode === 'edit' ? validate(formState, modalMode) : {}),
    [validate, formState, modalMode],
  );
  const {
    shown,
    leave: leaveField,
    change: changeField,
    submit,
    reset: resetFieldErrors,
  } = useFieldErrors<string>(ownErrors, serverErrors);
  const formErrors = shown as FormErrors;

  // Each opening of the form (and each Reset) starts fresh: nothing visited, nothing submitted.
  const clearFormFeedback = () => {
    setServerErrors({});
    resetFieldErrors();
    setFormMessage(null);
  };

  const resetForm = () => {
    clearFormFeedback();
    setDeleteBlocked(false);
    if (modalMode === 'edit' && selected) {
      setFormState(applyToForm(selected));
    } else {
      setFormState(emptyForm);
      if (modalMode !== 'edit') {
        setSelected(null);
      }
    }
  };

  const closeModal = () => {
    detailSeq.current += 1; // invalidate any in-flight detail fetch
    editFromRow.current = false;
    setDetailLoading(false); // the superseded fetch will not clear it
    setModalMode(null);
    setSelected(null);
    setFormState(emptyForm);
    clearFormFeedback();
    setDeleteBlocked(false);
    setDeleteModalOpen(false);
  };

  const openCreate = () => {
    detailSeq.current += 1; // invalidate any in-flight detail fetch
    editFromRow.current = false;
    setDetailLoading(false); // the superseded fetch will not clear it
    setSelected(null);
    setFormState(emptyForm);
    clearFormFeedback();
    setDeleteBlocked(false);
    setModalMode('create');
  };

  /**
   * Load the record behind a list row into `selected` and the form: fetched when the config fetches
   * details, otherwise the row itself. A failed fetch leaves the dialog in view mode with the error.
   */
  const loadDetail = async (entity: TListItem) => {
    if (fetchDetailOnView && getDetail) {
      const seq = (detailSeq.current += 1);
      try {
        setDetailLoading(true);
        const token = await userToken();
        const detail = await getDetail(entity, token);
        if (seq !== detailSeq.current) { // superseded by a newer open/navigation
          return;
        }
        setSelected(detail);
        setFormState(applyToForm(detail));
      } catch (err) {
        if (seq !== detailSeq.current) {
          return;
        }
        setSelected(null);
        setFormMessage(extractApiError(err, messages?.detail ?? 'Could not load record details.'));
        // No record to edit: fall back to the view, which shows the error.
        editFromRow.current = false;
        setModalMode('view');
      } finally {
        if (seq === detailSeq.current) {
          setDetailLoading(false);
        }
      }
      return;
    }

    // No detail fetch: the list row already carries the full record.
    const detail = entity as unknown as TDetail;
    setSelected(detail);
    setFormState(applyToForm(detail));
  };

  const openView = async (entity: TListItem) => {
    editFromRow.current = false;
    clearFormFeedback();
    setDeleteBlocked(false);
    setModalMode('view');
    await loadDetail(entity);
  };

  const openEditRow = async (entity: TListItem) => {
    editFromRow.current = true;
    clearFormFeedback();
    setDeleteBlocked(false);
    setListMessage(null);
    setModalMode('edit');
    await loadDetail(entity);
  };

  const openEdit = () => {
    editFromRow.current = false;
    clearFormFeedback();
    setDeleteBlocked(false);
    if (selected) {
      setFormState(applyToForm(selected));
    }
    setModalMode('edit');
  };

  const cancelEdit = () => {
    if (editFromRow.current) {
      closeModal();
      return;
    }
    clearFormFeedback();
    if (selected) {
      setFormState(applyToForm(selected));
    }
    setModalMode('view');
  };

  const updateForm = (patch: Partial<TForm>) => {
    setFormState((prev) => ({ ...prev, ...patch }));
    // A changed field's server message no longer applies; its own error follows the new value.
    Object.keys(patch).forEach((key) => changeField(key));
  };

  const onSave = async () => {
    if (modalMode !== 'create' && modalMode !== 'edit') {
      return;
    }
    // Save shows every error; the server's messages are taken afresh from this save's response.
    setServerErrors({});
    if (!submit()) {
      scrollToError();
      return;
    }

    try {
      setIsSubmitting(true);
      setFormMessage(null);
      const token = await userToken();

      let saved: TDetail;
      if (modalMode === 'create') {
        saved = await create(buildCreatePayload(formState), token);
      } else {
        if (!selected) {
          setFormMessage(messages?.save ?? 'Could not save record.');
          return;
        }
        saved = await update(selected, buildUpdatePayload(formState, selected), token);
      }

      setSelected(saved);
      setFormState(applyToForm(saved));
      setModalMode('view');
      // Purge before the list reload, not after: the reload is an independent round-trip and the
      // purge depends on nothing in it, so sequencing the purge behind it leaves a window where the
      // save has visibly succeeded but the stale LOV is still cached for any observer.
      await runMutationSuccess();
      await reload();
    } catch (err) {
      applyServerErrors(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestDelete = async () => {
    if (!selected) {
      return;
    }
    if (checkDependents) {
      try {
        const token = await userToken();
        const blocked = await checkDependents(selected, token);
        if (blocked) {
          setDeleteBlocked(true);
          return;
        }
      } catch (err) {
        setFormMessage(extractApiError(err, messages?.delete ?? 'Could not delete record.'));
        return;
      }
    }
    setDeleteBlocked(false);
    setDeleteModalOpen(true);
  };

  const requestDeleteRow = async (entity: TListItem) => {
    setListMessage(null);
    setDeleteBlocked(false);
    try {
      const token = await userToken();
      // Only the dependents guard needs more than the row: the delete itself keys on the row's ids.
      const detail =
        checkDependents && fetchDetailOnView && getDetail
          ? await getDetail(entity, token)
          : (entity as unknown as TDetail);
      setSelected(detail);
      if (checkDependents && (await checkDependents(detail, token))) {
        setDeleteBlocked(true);
        return;
      }
    } catch (err) {
      setListMessage(extractApiError(err, messages?.delete ?? 'Could not delete record.'));
      return;
    }
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!selected) {
      return;
    }
    // A row Delete has no dialog behind the confirmation, so its failure is reported on the list.
    const fromRow = modalMode === null;
    try {
      setIsSubmitting(true);
      setFormMessage(null);
      setListMessage(null);
      const token = await userToken();
      await remove(selected, token);
      // Purge before the list reload (see onSave): the purge depends on nothing in the reload, so
      // running it first closes the window where the delete has succeeded but the LOV is still stale.
      await runMutationSuccess();
      await reload();
      closeModal();
    } catch (err) {
      const message = extractApiError(err, messages?.delete ?? 'Could not delete record.');
      if (fromRow) {
        setListMessage(message);
      } else {
        setFormMessage(message);
      }
      setDeleteModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const cancelDelete = () => {
    setDeleteModalOpen(false);
    if (modalMode === null) {
      setSelected(null);
    }
  };

  const dismissDeleteBlocked = () => {
    setDeleteBlocked(false);
    if (modalMode === null) {
      setSelected(null);
    }
  };

  const clearListMessage = () => setListMessage(null);

  return {
    items,
    loading,
    error,
    reload,

    modalMode,
    selected,
    detailLoading,
    formState,
    formErrors,
    formMessage,
    isSubmitting,
    deleteModalOpen,
    deleteBlocked,
    listMessage,

    openView,
    openCreate,
    openEdit,
    openEditRow,
    cancelEdit,
    closeModal,
    updateForm,
    leaveField,
    onSave,
    resetForm,

    requestDelete,
    requestDeleteRow,
    confirmDelete,
    cancelDelete,
    dismissDeleteBlocked,
    clearListMessage,
  };
};
