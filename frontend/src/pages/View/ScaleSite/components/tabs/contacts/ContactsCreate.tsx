import { UserFollow } from '@carbon/icons-react';
import { InlineNotification } from '@carbon/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FC } from 'react';

import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { ClientContactSearchResult } from '@/services/scaleSiteContacts.types';
import { scrollToError } from '@/utils/scrollToError';

import { contactLabel } from './contactSuggestions';
import ScaleSiteContactForm from './ScaleSiteContactForm';
import {
  buildCreateRequest,
  createEmptyContactFormValues,
  mapContactSaveError,
  validateContactForm,
  type ContactFormErrors,
  type ContactFormValues,
} from './contactFormUtils';

interface Props {
  scaleSiteIdNmbr: string;
  primaryContactInd: 'Y' | 'N';
  ownerClientNumber: string;
  onClose: () => void;
}

const ContactsCreate: FC<Props> = ({ scaleSiteIdNmbr, primaryContactInd, ownerClientNumber, onClose }) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [formValues, setFormValues] = useState<ContactFormValues>(() => ({
    ...createEmptyContactFormValues(),
    primaryContactInd,
  }));
  const [formErrors, setFormErrors] = useState<ContactFormErrors>({});
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  // The picked business contact's label, shown in the Client Contact ID type-ahead.
  const [pickedContactLabel, setPickedContactLabel] = useState('');

  const createMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      return API.scaleSiteContacts.createScaleSiteContact(scaleSiteIdNmbr, buildCreateRequest(formValues), token);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scale-site-contacts', scaleSiteIdNmbr] });
      onClose();
    },
    onError: (error: unknown) => {
      // API field errors go under their inputs; only what has no input here goes in the banner.
      const { errors, banner } = mapContactSaveError(error, 'Could not create contact.');
      if (Object.keys(errors).length > 0) {
        setFormErrors((prev) => ({ ...prev, ...errors }));
        scrollToError();
      }
      setBannerMessage(banner);
    },
  });

  const isSubmitting = createMutation.isPending;

  const handleFieldChange = <K extends keyof ContactFormValues>(field: K, value: ContactFormValues[K]) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    setFormErrors((prev) => ({ ...prev, [field]: undefined }));
    setBannerMessage(null);
  };

  const handleContactPick = (contact: ClientContactSearchResult | null) => {
    setPickedContactLabel(contact ? contactLabel(contact) : '');
    handleFieldChange('clientContactId', contact?.clientContactId != null ? String(contact.clientContactId) : '');
  };

  const handleSave = () => {
    const nextErrors = validateContactForm(formValues);
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setBannerMessage(null);
      scrollToError();
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="scs__tab-view__panel">
      {/* Laid out as the contact's edit in place: grey inputs on the white card, Cancel / Save changes
          small at the right under them. Cancel drops what was typed (Add again starts empty). */}
      <RecordCard title="Scale Site Contact - Create" icon={UserFollow} testId="scale-site-contact-form">
        <div className="record-edit">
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
            errors={formErrors}
            isSubmitting={isSubmitting}
            ownerClientNumber={ownerClientNumber}
            contactLabel={pickedContactLabel}
            onContactPick={handleContactPick}
          />
          <div className="record-edit__actions">
            <Button kind="tertiary" size="sm" type="button" noIcon onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button kind="primary" size="sm" type="button" noIcon onClick={handleSave} disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
      </RecordCard>
    </div>
  );
};

export default ContactsCreate;
