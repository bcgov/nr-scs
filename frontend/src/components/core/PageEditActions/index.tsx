import { Save } from '@carbon/icons-react';
import { Button as CarbonButton } from '@carbon/react';
import type { FC } from 'react';

import { holdFocus } from '@/hooks/useFieldErrors';

type Props = {
  /** Leaves the edit, dropping what was typed. */
  onCancel: () => void;
  /** Runs the form's save (its own validation first). */
  onSave: () => void;
  /** A save is in flight. */
  saving: boolean;
  /** The form can be saved at all; Save changes is disabled when not. */
  canSave?: boolean;
};

/**
 * A whole-page edit's title-bar actions (AGENTS.md's editing rules): when one Edit turns every card of
 * the page into its form, the title bar shows only Cancel and Save changes while it is open, in place of
 * the page's record actions. Render it inside the page's `page-title-actions`.
 */
const PageEditActions: FC<Props> = ({ onCancel, onSave, saving, canSave = true }) => (
  <>
    {/* holdFocus: pressing these must not first take focus from the field being typed in, or its error
        would appear, shift the layout and make the click miss (useFieldErrors). */}
    <CarbonButton kind="secondary" size="md" type="button" onMouseDown={holdFocus} onClick={onCancel} disabled={saving}>
      Cancel
    </CarbonButton>
    <CarbonButton
      kind="primary"
      size="md"
      type="button"
      renderIcon={Save}
      onMouseDown={holdFocus}
      onClick={onSave}
      disabled={saving || !canSave}
    >
      {saving ? 'Saving…' : 'Save changes'}
    </CarbonButton>
  </>
);

export default PageEditActions;
