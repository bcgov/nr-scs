import { Column, Form, Grid, Select, SelectItem, TextArea, TextInput } from '@carbon/react';
import type { ChangeEvent, FC } from 'react';

import DateInput from '@/components/core/DateInput';
import type { ClientContactSearchResult } from '@/services/scaleSiteContacts.types';
import { requiredLabel } from '@/utils/requiredLabel';

import ContactCombo from './ContactCombo';
import type {
  ContactFormErrors,
  ContactFormValues,
} from './contactFormUtils';

import './ScaleSiteContactForm.scss';

interface Props {
  values: ContactFormValues;
  onChange: <K extends keyof ContactFormValues>(field: K, value: ContactFormValues[K]) => void;
  errors: ContactFormErrors;
  isSubmitting: boolean;
  // Edit flows pre-fill an existing contact, so the Client Contact ID is fixed
  // (read-only, no lookup). Create flows look one up with the contact type-ahead.
  readOnlyClientId?: boolean;
  /** Create: the site owner's client #, whose business contacts the type-ahead suggests. */
  ownerClientNumber?: string;
  /** Create: the picked contact's label in the type-ahead ('' when none is picked). */
  contactLabel?: string;
  /** Create: a contact was picked from the type-ahead, or the pick was cleared. */
  onContactPick?: (contact: ClientContactSearchResult | null) => void;
}

const ScaleSiteContactForm: FC<Props> = ({
  values,
  onChange,
  errors,
  isSubmitting,
  readOnlyClientId = false,
  ownerClientNumber = '',
  contactLabel = '',
  onContactPick,
}) => {
  return (
    <Form>
      <Grid className="scs__modal-grid">
        <Column lg={8} md={4} sm={4}>
          {readOnlyClientId ? (
            <TextInput
              id="contact-client-contact-id"
              labelText="Client Contact ID"
              value={values.clientContactId}
              disabled
              readOnly
            />
          ) : (
            // The typed text is the Client Contact ID, as in the plain box this replaced (a whole ID typed
            // without picking still saves); a pick sets the picked contact's ID.
            <ContactCombo
              id="contact-client-contact-id"
              titleText={requiredLabel('Client Contact ID', 'scs__required')}
              clientNumber={ownerClientNumber}
              selectedLabel={contactLabel}
              onSelect={(contact) => onContactPick?.(contact)}
              onTermChange={(term) => {
                onContactPick?.(null);
                onChange('clientContactId', term);
              }}
              invalid={Boolean(errors.clientContactId)}
              invalidText={errors.clientContactId}
              disabled={isSubmitting}
            />
          )}
        </Column>
        <Column lg={8} md={4} sm={4}>
          <Select
            id="contact-site-info-access-ind"
            labelText={requiredLabel('Access to Site Information?', 'scs__required')}
            value={values.siteInformationAccessInd}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onChange(
                'siteInformationAccessInd',
                event.target.value as ContactFormValues['siteInformationAccessInd'],
              )
            }
            invalid={Boolean(errors.siteInformationAccessInd)}
            invalidText={errors.siteInformationAccessInd}
            disabled={isSubmitting}
          >
            <SelectItem value="" text="" />
            <SelectItem value="Y" text="Yes" />
            <SelectItem value="N" text="No" />
          </Select>
        </Column>

        <Column lg={8} md={4} sm={4}>
          <DateInput
            id="contact-effective-date"
            value={values.effectiveDate}
            onChange={(value: string) => onChange('effectiveDate', value)}
            placeholder="YYYY-MM-DD"
            ariaLabel="Effective Date"
            labelText={requiredLabel('Effective Date', 'scs__required')}
            hideLabel={false}
            invalid={Boolean(errors.effectiveDate)}
            invalidText={errors.effectiveDate}
            disabled={isSubmitting}
          />
        </Column>

        <Column lg={8} md={4} sm={4}>
          <DateInput
            id="contact-expiry-date"
            value={values.expiryDate}
            onChange={(value: string) => onChange('expiryDate', value)}
            placeholder="YYYY-MM-DD"
            ariaLabel="Expiry Date"
            labelText="Expiry Date"
            hideLabel={false}
            invalid={Boolean(errors.expiryDate)}
            invalidText={errors.expiryDate}
            disabled={isSubmitting}
          />
        </Column>

        <Column lg={16} md={8} sm={4}>
          <TextArea
            id="contact-role-description"
            labelText={requiredLabel('Contact Role', 'scs__required')}
            value={values.contactRoleDescription}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
              onChange('contactRoleDescription', event.target.value)
            }
            invalid={Boolean(errors.contactRoleDescription)}
            invalidText={errors.contactRoleDescription}
            disabled={isSubmitting}
            rows={3}
            maxCount={40}
            enableCounter
          />
        </Column>
      </Grid>
    </Form>
  );
};

export default ScaleSiteContactForm;
