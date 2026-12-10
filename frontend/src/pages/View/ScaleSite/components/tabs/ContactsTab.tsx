import { Edit, Enterprise, Identification, TrashCan, UserFavorite, UserMultiple } from '@carbon/icons-react';
import {
  Button as CarbonButton,
  InlineNotification,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FC, type ReactNode } from 'react';

import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import { usePermissions } from '@/context/auth/usePermissions';
import { env } from '@/env';
import API from '@/services/APIs';
import type { ScaleSiteContact, ScaleSiteOwner } from '@/services/scaleSiteContacts.types';
import { extractApiError } from '@/utils/extractApiError';

import { asText, ynToDisplay } from '../../utils';
import ContactsCreate from './contacts/ContactsCreate';
import ContactsView from './contacts/ContactsView';

// External Client Application URL is environment-specific, so it lives in the
// gitignored .env.local (VITE_CLIENT_APPLICATION_URL) rather than in source.
const CLIENT_APPLICATION_URL = env.VITE_CLIENT_APPLICATION_URL?.trim() || null;

interface Props {
  isActive: boolean;
  scaleSiteIdNmbr: string;
}

const CONTACT_COLUMNS = ['Contact Name', 'Contact Role', 'Phone #', 'Fax #', 'Email Address', 'Access to Site Info?'];

const OWNER_INFORMATION_FIELDS: ReadonlyArray<{ label: string; key: keyof ScaleSiteOwner }> = [
  { label: 'Company Name', key: 'companyName' },
  { label: 'Last Name', key: 'lastName' },
  { label: 'First Name', key: 'firstName' },
  { label: 'Email', key: 'email' },
  { label: 'Bus. Phone #', key: 'businessPhone' },
  { label: 'Res. Phone #', key: 'residentPhone' },
  { label: 'Cell Phone #', key: 'cellPhone' },
  { label: 'Fax #', key: 'fax' },
  { label: 'Address Line 1', key: 'address1' },
  { label: 'Address Line 2', key: 'address2' },
  { label: 'Address Line 3', key: 'address3' },
  { label: 'City', key: 'city' },
  { label: 'Province', key: 'province' },
  { label: 'Country', key: 'country' },
  { label: 'Postal Code', key: 'postalCode' },
];

const ContactsTab: FC<Props> = ({ isActive, scaleSiteIdNmbr }) => {
  const { userToken } = useAuth();
  const { canAny } = usePermissions();
  const showRowActions = canAny([
    PERMISSIONS.SCALE_SITE_CONTACT_UPDATE,
    PERMISSIONS.SCALE_SITE_CONTACT_DELETE,
  ]);
  const queryClient = useQueryClient();
  // null = read-only list view; 'Y' / 'N' = inline create form with that primary default
  const [createPrimaryInd, setCreatePrimaryInd] = useState<'Y' | 'N' | null>(null);
  // null = the lists; a contact = that contact's detail, its Site Contact card in edit when `editing`
  // (a row's Edit opens it so; the name opens it read-only).
  const [openContact, setOpenContact] = useState<{ contact: ScaleSiteContact; editing: boolean } | null>(null);
  const viewContact = (contact: ScaleSiteContact) => setOpenContact({ contact, editing: false });
  const editContact = (contact: ScaleSiteContact) => setOpenContact({ contact, editing: true });
  const [deleteCandidate, setDeleteCandidate] = useState<ScaleSiteContact | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const ownerQuery = useQuery<ScaleSiteOwner>({
    queryKey: ['scale-site-owner', scaleSiteIdNmbr],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSiteContacts.getScaleSiteOwner(scaleSiteIdNmbr, token);
    },
    enabled: isActive && Boolean(scaleSiteIdNmbr),
    staleTime: 5 * 60 * 1000,
  });

  const contactsQuery = useQuery({
    queryKey: ['scale-site-contacts', scaleSiteIdNmbr],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSiteContacts.getScaleSiteContacts(scaleSiteIdNmbr, token);
    },
    enabled: isActive && Boolean(scaleSiteIdNmbr),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (deleteCandidate?.clientContactId == null) {
        throw new Error('No contact selected for delete.');
      }
      const token = await userToken();
      await API.scaleSiteContacts.deleteScaleSiteContact(scaleSiteIdNmbr, deleteCandidate.clientContactId, token);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scale-site-contacts', scaleSiteIdNmbr] });
      if (deleteCandidate?.clientContactId != null) {
        queryClient.removeQueries({
          queryKey: ['scale-site-contact', scaleSiteIdNmbr, deleteCandidate.clientContactId],
        });
      }
      setDeleteCandidate(null);
      setBannerError(null);
    },
    onError: (error: unknown) => {
      setBannerError(extractApiError(error, 'Could not delete contact.'));
      setDeleteCandidate(null);
    },
  });

  const allContacts: ScaleSiteContact[] = contactsQuery.data ?? [];
  const rowHandlers = { showActions: showRowActions, onView: viewContact, onEdit: editContact, onDelete: setDeleteCandidate };
  const primaryContacts = allContacts.filter((c) => c.primaryContactInd === 'Y');
  const additionalContacts = allContacts.filter((c) => c.primaryContactInd !== 'Y');
  const hasPrimary = primaryContacts.length > 0;
  const owner = ownerQuery.data;
  const contactsLoading = contactsQuery.isLoading && !contactsQuery.data;
  const loadError = contactsQuery.error?.message ?? null;

  // The create form replaces the Contacts tab content while the record header and
  // tabs stay visible (mirrors the original Scale Site Record page flow).
  if (createPrimaryInd) {
    return (
      <ContactsCreate
        scaleSiteIdNmbr={scaleSiteIdNmbr}
        primaryContactInd={createPrimaryInd}
        ownerClientNumber={owner?.clientNumber ?? ''}
        onClose={() => setCreatePrimaryInd(null)}
      />
    );
  }

  // A contact's detail replaces the tab content too: its name opens it read-only, its row's Edit
  // opens it with the Site Contact card already in edit (Cancel / Save changes return to the detail).
  if (openContact) {
    return (
      <ContactsView
        scaleSiteIdNmbr={scaleSiteIdNmbr}
        contact={openContact.contact}
        initialEditing={openContact.editing}
        onClose={() => setOpenContact(null)}
      />
    );
  }

  // The contact lists' Add buttons, in their cards' headers as nr-cbr's "Add …" buttons. Shown once the
  // list has loaded, as before: "Add Primary Contact" is disabled while the site has a primary contact.
  const addPrimaryContact = (
    <AddContactButton hidden={contactsLoading} disabled={hasPrimary} onClick={() => setCreatePrimaryInd('Y')}>
      Add Primary Contact
    </AddContactButton>
  );
  const addSiteContact = (
    <AddContactButton hidden={contactsLoading} onClick={() => setCreatePrimaryInd('N')}>
      Add Site Contact
    </AddContactButton>
  );

  return (
    <div className="scs__tab-view__panel record-card-stack">

      {/* ── Site Owner ──────────────────────────────────────────── */}
      <RecordCard title="Site Owner" icon={Enterprise} testId="scale-site-section-site-owner">
        {ownerQuery.isLoading ? <SkeletonText paragraph lineCount={2} /> : (
          <fieldset className="record-card__fields" aria-label="Site owner">
            <ReadOnlyField label="Client #" value={asText(owner?.clientNumber)} />
            <ReadOnlyField label="Client Location Code" value={asText(owner?.clientLocnCode)} />
          </fieldset>
        )}
      </RecordCard>

      {/* ── Site Owner Information ──────────────────────────────── */}
      <RecordCard title="Site Owner Information" icon={Identification} testId="scale-site-section-site-owner-information">
        {ownerQuery.isLoading ? <SkeletonText paragraph lineCount={8} /> : (
          <fieldset className="record-card__fields" aria-label="Site owner information">
            {OWNER_INFORMATION_FIELDS.map(({ label, key }) => (
              <ReadOnlyField key={key} label={label} value={asText(owner?.[key])} />
            ))}
          </fieldset>
        )}
      </RecordCard>

      {/* ── Error / loading banners ─────────────────────────────── */}
      {loadError ? (
        <InlineNotification kind="error" lowContrast title="Contacts unavailable." subtitle={loadError} className="scs__notification" />
      ) : null}
      {bannerError ? (
        <InlineNotification kind="error" lowContrast title="Contact action failed." subtitle={bannerError} className="scs__notification" />
      ) : null}

      {/* ── Primary Site Contact ────────────────────────────────── */}
      <RecordCard
        title="Primary Site Contact"
        icon={UserFavorite}
        testId="scale-site-section-primary-contact"
        action={
          <>
            <a
              href={CLIENT_APPLICATION_URL ?? undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!CLIENT_APPLICATION_URL}
              onClick={CLIENT_APPLICATION_URL ? undefined : (e) => e.preventDefault()}
            >
              <Button kind="tertiary" size="sm" type="button" disabled={!CLIENT_APPLICATION_URL}>
                Client Application
              </Button>
            </a>
            {addPrimaryContact}
          </>
        }
      >
        <ContactListBody
          loading={contactsLoading}
          contacts={primaryContacts}
          emptyText="No primary contact for this scale site."
          {...rowHandlers}
        />
      </RecordCard>

      {/* ── Additional Site Contacts ────────────────────────────── */}
      <RecordCard
        title="Additional Site Contacts"
        icon={UserMultiple}
        testId="scale-site-section-additional-contacts"
        action={addSiteContact}
      >
        <ContactListBody
          loading={contactsLoading}
          contacts={additionalContacts}
          emptyText="No additional contacts for this scale site."
          {...rowHandlers}
        />
      </RecordCard>

      {deleteCandidate ? (
        <Dialog
          open
          onRequestClose={() => setDeleteCandidate(null)}
          heading="Delete Contact"
          variant="confirm"
          data-testid="scale-site-contact-delete-dialog"
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton kind="tertiary" size="md" type="button" onClick={() => setDeleteCandidate(null)}>
              Cancel
            </CarbonButton>
            <CarbonButton
              kind="danger"
              size="md"
              type="button"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              Delete
            </CarbonButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </div>
  );
};

interface AddContactButtonProps {
  /** True while the contact list loads: the button is not shown until it has. */
  hidden: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

const AddContactButton: FC<AddContactButtonProps> = ({ hidden, disabled, onClick, children }) => {
  if (hidden) {
    return null;
  }
  return (
    <PermissionGate permission={PERMISSIONS.SCALE_SITE_CONTACT_CREATE}>
      <Button kind="tertiary" size="sm" type="button" onClick={onClick} disabled={disabled}>
        {children}
      </Button>
    </PermissionGate>
  );
};

interface ContactListBodyProps extends ContactTableProps {
  loading: boolean;
  emptyText: string;
}

/** A contact card's content: a skeleton while the list loads, then the table, or a sentence when empty. */
const ContactListBody: FC<ContactListBodyProps> = ({ loading, emptyText, ...tableProps }) => {
  if (loading) {
    return <SkeletonText paragraph lineCount={3} />;
  }
  if (tableProps.contacts.length === 0) {
    return <p className="record-card__empty">{emptyText}</p>;
  }
  return <ContactTable {...tableProps} />;
};

interface ContactTableProps {
  contacts: ScaleSiteContact[];
  /** False for a read-only role — the Actions column is omitted rather than rendered empty. */
  showActions: boolean;
  onView: (contact: ScaleSiteContact) => void;
  onEdit: (contact: ScaleSiteContact) => void;
  onDelete: (contact: ScaleSiteContact) => void;
}

const ContactTable: FC<ContactTableProps> = ({ contacts, showActions, onView, onEdit, onDelete }) => (
  <div className="record-card__table-scroll">
    <Table size="md" useZebraStyles aria-label="Scale site contacts" className="view-scale-site__contacts-table">
      <TableHead>
        <TableRow>
          {[...CONTACT_COLUMNS, ...(showActions ? ['Actions'] : [])].map((h) => <TableHeader key={h}>{h}</TableHeader>)}
        </TableRow>
      </TableHead>
      <TableBody>
        {contacts.map((contact) => {
          const rowKey = contact.clientContactId ?? `${contact.contactName}-${contact.effectiveDate}`;
          return (
            <TableRow key={String(rowKey)}>
              <TableCell>
                {contact.clientContactId != null ? (
                  <button type="button" className="view-scale-site__table-link" onClick={() => onView(contact)}>
                    {asText(contact.contactName)}
                  </button>
                ) : (
                  asText(contact.contactName)
                )}
              </TableCell>
              <TableCell>{asText(contact.contactRoleDescription)}</TableCell>
              <TableCell>{asText(contact.businessPhone)}</TableCell>
              <TableCell>{asText(contact.faxNumber)}</TableCell>
              <TableCell>{asText(contact.emailAddress)}</TableCell>
              <TableCell>{ynToDisplay(contact.siteInformationAccessInd)}</TableCell>
              {showActions ? (
                <TableCell>
                  <div className="record-card__row-actions">
                    <PermissionGate permission={PERMISSIONS.SCALE_SITE_CONTACT_UPDATE}>
                      <Button kind="ghost" size="sm" type="button" renderIcon={Edit} onClick={() => onEdit(contact)}>Edit</Button>
                    </PermissionGate>
                    <PermissionGate permission={PERMISSIONS.SCALE_SITE_CONTACT_DELETE}>
                      <Button kind="danger--ghost" size="sm" type="button" renderIcon={TrashCan} onClick={() => onDelete(contact)}>Delete</Button>
                    </PermissionGate>
                  </div>
                </TableCell>
              ) : null}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  </div>
);

export default ContactsTab;
