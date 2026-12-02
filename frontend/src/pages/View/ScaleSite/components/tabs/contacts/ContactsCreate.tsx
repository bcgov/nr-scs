import { UserFollow } from '@carbon/icons-react';
import { InlineNotification } from '@carbon/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FC } from 'react';

import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import { extractApiError } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';

import ContactSearchModal from './ContactSearchModal';
import ScaleSiteContactForm from './ScaleSiteContactForm';
import {
  buildCreateRequest,
  createEmptyContactFormValues,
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
  const [searchOpen, setSearchOpen] = useState(false);

  const createMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      return API.scaleSiteContacts.createScaleSiteContact(scaleSiteIdNmbr, buildCreateRequest(formValues), token);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scale-site-contacts', scaleSiteIdNmbr] });
      onClose();
    },
    onError: (error: unknown) => setBannerMessage(extractApiError(error, 'Could not create contact.')),
  });

  const isSubmitting = createMutation.isPending;

  const handleFieldChange = <K extends keyof ContactFormValues>(field: K, value: ContactFormValues[K]) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    setFormErrors((prev) => ({ ...prev, [field]: undefined }));
    setBannerMessage(null);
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
            onOpenSearch={() => setSearchOpen(true)}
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

      <ContactSearchModal
        open={searchOpen}
        defaultClientNumber={ownerClientNumber}
        onClose={() => setSearchOpen(false)}
        onSelect={(clientContactId) => handleFieldChange('clientContactId', String(clientContactId))}
      />
    </div>
  );
};

export default ContactsCreate;
