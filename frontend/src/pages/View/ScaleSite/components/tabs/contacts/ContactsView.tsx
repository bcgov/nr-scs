import { Edit as EditIcon, User, UserFavorite } from '@carbon/icons-react';
import { useState, type FC, type ReactNode } from 'react';

import Button from '@/components/core/Button';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import AuditFields from '@/components/core/AuditFields';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import type { ScaleSiteContact } from '@/services/scaleSiteContacts.types';
import { extractApiError } from '@/utils/extractApiError';

import { asText, ynToDisplay } from '../../../utils';
import { ContactLoadError, ContactLoadingPanel } from './ContactStatePanels';
import ContactsEdit from './ContactsEdit';
import { useScaleSiteContactQuery } from './useScaleSiteContactQuery';

interface Props {
  scaleSiteIdNmbr: string;
  contact: ScaleSiteContact;
  onClose: () => void;
  /** Open with the Site Contact card already in edit (the list row's Edit). */
  initialEditing?: boolean;
}

interface DetailRow {
  label: string;
  value: string;
}

const DetailFields: FC<{ rows: DetailRow[]; ariaLabel: string; children?: ReactNode }> = ({
  rows,
  ariaLabel,
  children,
}) => (
  <div className="record-card__fields" role="group" aria-label={ariaLabel}>
    {rows.map((row) => (
      <ReadOnlyField key={row.label} label={row.label} value={row.value} />
    ))}
    {children}
  </div>
);

// Read-only view of a single scale site contact, mirroring the legacy viewContact.jsp
// (Contact Information + Site Contact). Like ContactsCreate it replaces the Contacts tab
// content while the record header and tabs stay visible. The contacts list does not return
// cell phone / effective / expiry dates, so the full record is fetched and a fetch failure is
// treated as blocking (rather than silently showing partial list data).
//
// The Site Contact card is edited in place (nr-cbr's pattern): "Edit Site Contact" in its header
// turns its values into ContactsEdit, whose Cancel / Save changes turn it back. The contact's own
// details (Contact Information) belong to the client contact and are not edited here.
const ContactsView: FC<Props> = ({ scaleSiteIdNmbr, contact, onClose, initialEditing = false }) => {
  const [editing, setEditing] = useState(initialEditing);
  const hasContactId = contact.clientContactId != null;
  const contactQuery = useScaleSiteContactQuery(scaleSiteIdNmbr, contact.clientContactId);

  if (!hasContactId) {
    return <ContactLoadError subtitle="This contact has no client contact id and cannot be viewed." onClose={onClose} />;
  }
  if (contactQuery.error) {
    return <ContactLoadError subtitle={extractApiError(contactQuery.error, 'Could not load contact.')} onClose={onClose} />;
  }
  if (contactQuery.isLoading || !contactQuery.data) {
    return <ContactLoadingPanel lineCount={10} />;
  }

  const data = contactQuery.data;

  const contactInfoRows: DetailRow[] = [
    { label: 'Contact Name', value: asText(data.contactName) },
    { label: 'Bus. Phone #', value: asText(data.businessPhone) },
    { label: 'Cell Phone #', value: asText(data.cellPhone) },
    { label: 'Fax #', value: asText(data.faxNumber) },
    { label: 'Email', value: asText(data.emailAddress) },
  ];

  const siteContactRows: DetailRow[] = [
    { label: 'Client Contact Id', value: asText(data.clientContactId) },
    { label: 'Contact Role', value: asText(data.contactRoleDescription) },
    { label: 'Access to Site Information', value: ynToDisplay(data.siteInformationAccessInd) },
    { label: 'Effective Date', value: asText(data.effectiveDate) },
    { label: 'Expiry Date', value: asText(data.expiryDate) },
  ];

  return (
    <div className="scs__tab-view__panel record-card-stack">
      <RecordCard
        title="Contact Information"
        icon={User}
        testId="scale-site-contact-information"
      >
        <DetailFields rows={contactInfoRows} ariaLabel="Contact information">
          <AuditFields audit={data} />
        </DetailFields>
      </RecordCard>

      <RecordCard
        title="Site Contact"
        icon={UserFavorite}
        testId="scale-site-contact-site-contact"
        action={
          // Gone while the card is being edited: its own Cancel / Save changes end the edit.
          !editing ? (
            <PermissionGate permission={PERMISSIONS.SCALE_SITE_CONTACT_UPDATE}>
              <Button kind="tertiary" type="button" size="sm" renderIcon={EditIcon} onClick={() => setEditing(true)}>
                Edit Site Contact
              </Button>
            </PermissionGate>
          ) : undefined
        }
      >
        {editing ? (
          <ContactsEdit scaleSiteIdNmbr={scaleSiteIdNmbr} contact={data} onDone={() => setEditing(false)} />
        ) : (
          <>
            <DetailFields rows={siteContactRows} ariaLabel="Site contact" />
            <div className="form-actions view-scale-site__card-actions">
              <Button kind="secondary" type="button" onClick={onClose}>Back</Button>
            </div>
          </>
        )}
      </RecordCard>
    </div>
  );
};

export default ContactsView;
