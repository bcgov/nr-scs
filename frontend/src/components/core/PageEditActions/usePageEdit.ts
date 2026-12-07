import { type RefObject, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';

/** What the page's title-bar Save changes calls on the open edit form. */
export type PageEditHandle = {
  /** The form's own save: its validation (banner, scroll to the first error), then its write. */
  save: () => void;
};

/** What the title bar needs to know about the open edit form. */
export type PageEditStatus = {
  /** A save is in flight: Cancel and Save changes are disabled, Save changes reads "Saving…". */
  saving: boolean;
  /** The form can be saved at all (e.g. it has loaded); Save changes is disabled when not. */
  canSave: boolean;
};

const IDLE_STATUS: PageEditStatus = { saving: false, canSave: true };

/** Handed from the page to its edit form: the form registers its save and reports its status. */
export type PageEditBinding = {
  editRef: RefObject<PageEditHandle | null>;
  onStatusChange: (status: PageEditStatus) => void;
};

/**
 * The page side of a whole-page edit whose Cancel / Save changes sit in the title bar (AGENTS.md's
 * editing rules). Pass `binding` to the edit form; wire `save` and `saving` / `canSave` to
 * `PageEditActions`.
 */
export function usePageEdit() {
  const editRef = useRef<PageEditHandle | null>(null);
  const [status, setStatus] = useState<PageEditStatus>(IDLE_STATUS);
  const save = useCallback(() => editRef.current?.save(), []);
  const binding = useMemo<PageEditBinding>(() => ({ editRef, onStatusChange: setStatus }), []);
  return { ...status, save, binding };
}

/**
 * The form side: registers the form's save with the page's title bar and reports whether it is saving.
 * The status returns to idle when the form closes, so the next edit starts with the buttons enabled.
 */
export function usePageEditForm(
  binding: PageEditBinding,
  save: () => void,
  saving: boolean,
  canSave = true,
): void {
  useImperativeHandle(binding.editRef, () => ({ save }));
  const { onStatusChange } = binding;
  useEffect(() => {
    onStatusChange({ saving, canSave });
  }, [onStatusChange, saving, canSave]);
  useEffect(() => () => onStatusChange(IDLE_STATUS), [onStatusChange]);
}
