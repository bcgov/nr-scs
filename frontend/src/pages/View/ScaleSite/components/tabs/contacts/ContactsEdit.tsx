import { InlineNotification } from '@carbon/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type FC } from 'react';

import Button from '@/components/core/Button';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { ScaleSiteContact } from '@/services/scaleSiteContacts.types';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { scrollToError } from '@/utils/scrollToError';

import ScaleSiteContactForm from './ScaleSiteContactForm';
import {
  buildUpdateRequest,
  mapContactSaveError,
  toContactFormValues,
  validateContactForm,
  type ContactFormErrors,
  type ContactFormValues,
} from './contactFormUtils';

interface Props {
  scaleSiteIdNmbr: string;
  /** The full contact record, as ContactsView fetched it (the list omits the dates). */
  contact: ScaleSiteContact;
  /** Back to the card's values: after a save, or on Cancel (what was typed is dropped). */
  onDone: () => void;
}

/**
 * The Site Contact card's edit in place, as nr-cbr edits a card: "Edit Site Contact" turns the card's
 * values into this form, Cancel / Save changes turn it back. The Client Contact ID is fixed on an edit.
 */
const ContactsEdit: FC<Props> = ({ scaleSiteIdNmbr, contact, onDone }) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [formValues, setFormValues] = useState<ContactFormValues>(() => toContactFormValues(contact));
  // A failed save's field errors are kept apart from the form's own rules, which are worked out from the
  // values on every render and shown as nr-cbr shows them (useFieldErrors).
  const [serverErrors, setServerErrors] = useState<ContactFormErrors>({});
  const validation = useMemo(() => validateContactForm(formValues), [formValues]);
  const { shown, leave, change, submit } = useFieldErrors<keyof ContactFormValues>(validation, serverErrors);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (contact.clientContactId == null) {
        throw new Error('No contact selected for update.');
      }
      const token = await userToken();
      return API.scaleSiteContacts.updateScaleSiteContact(
        scaleSiteIdNmbr,
        contact.clientContactId,
        buildUpdateRequest(formValues),
        token,
      );
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['scale-site-contacts', scaleSiteIdNmbr] }),
        queryClient.invalidateQueries({
          queryKey: ['scale-site-contact', scaleSiteIdNmbr, contact.clientContactId],
        }),
      ]);
      onDone();
    },
    onError: (error: unknown) => {
      // API field errors go under their inputs; only what has no input here goes in the banner.
      const { errors, banner } = mapContactSaveError(error, 'Could not update contact.');
      setServerErrors(errors);
      if (Object.keys(errors).length > 0) {
        scrollToError();
      }
      setBannerMessage(banner);
    },
  });

  const isSubmitting = updateMutation.isPending;

  const handleFieldChange = <K extends keyof ContactFormValues>(field: K, value: ContactFormValues[K]) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    change(field);
    setBannerMessage(null);
  };

  const handleSave = () => {
    if (!submit()) {
      setBannerMessage(null);
      scrollToError();
      return;
    }
    updateMutation.mutate();
  };

  return (
    // nr-cbr's edit in place: the inputs where the values stood (grey on the white card), then the
    // actions small at the right.
    <div className="record-edit" data-testid="scale-site-contact-edit-form">
      {bannerMessage ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Could not save contact."
          subtitle={bannerMessage}
          className="scs__notification"
        />
      ) : null}
      <ScaleSiteContactForm
        values={formValues}
        onChange={handleFieldChange}
        errors={shown}
        onFieldBlur={leave}
        isSubmitting={isSubmitting}
        readOnlyClientId
      />
      <div className="record-edit__actions">
        <Button
          kind="tertiary"
          size="sm"
          type="button"
          noIcon
          onMouseDown={holdFocus}
          onClick={onDone}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button
          kind="primary"
          size="sm"
          type="button"
          noIcon
          onMouseDown={holdFocus}
          onClick={handleSave}
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </div>
  );
};

export default ContactsEdit;
