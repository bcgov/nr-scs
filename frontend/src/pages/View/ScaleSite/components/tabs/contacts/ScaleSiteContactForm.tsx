import { Column, Form, Grid, TextArea } from '@carbon/react';
import type { ChangeEvent, FC, ReactNode } from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import type { ClientContactSearchResult } from '@/services/scaleSiteContacts.types';
import { requiredLabel } from '@/utils/requiredLabel';

import ContactCombo from './ContactCombo';
import type {
  ContactFormErrors,
  ContactFormValues,
} from './contactFormUtils';

import './ScaleSiteContactForm.scss';

const YES_NO_OPTIONS = [
  { value: 'Y', text: 'Yes' },
  { value: 'N', text: 'No' },
];

interface Props {
  values: ContactFormValues;
  onChange: <K extends keyof ContactFormValues>(field: K, value: ContactFormValues[K]) => void;
  /** The errors to show now (the parent decides when: `useFieldErrors`); the form shows all it is given. */
  errors: ContactFormErrors;
  /** Reports a field the user has left (its error shows from then on). */
  onFieldBlur?: (field: keyof ContactFormValues) => void;
  isSubmitting: boolean;
  // Edit flows pre-fill an existing contact, so the Client Contact ID is fixed
  // (shown as a value, no lookup). Create flows look one up with the contact type-ahead.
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
  onFieldBlur,
  isSubmitting,
  readOnlyClientId = false,
  ownerClientNumber = '',
  contactLabel = '',
  onContactPick,
}) => {
  // Leaving a field reports it (React's onBlur bubbles, so the wrapper hears any input inside).
  const leaving = (field: keyof ContactFormValues, children: ReactNode) =>
    onFieldBlur ? <div onBlur={() => onFieldBlur(field)}>{children}</div> : children;

  return (
    <Form>
      <Grid className="scs__modal-grid">
        <Column lg={8} md={4} sm={4}>
          {readOnlyClientId ? (
            <ReadOnlyField
              label="Client Contact ID"
              valueId="contact-client-contact-id"
              value={values.clientContactId}
            />
          ) : (
            // The typed text is the Client Contact ID, as in the plain box this replaced (a whole ID typed
            // without picking still saves); a pick sets the picked contact's ID.
            leaving(
              'clientContactId',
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
              />,
            )
          )}
        </Column>
        <Column lg={8} md={4} sm={4}>
          {leaving(
            'siteInformationAccessInd',
            <FormSelect
              id="contact-site-info-access-ind"
              labelText={requiredLabel('Access to Site Information?', 'scs__required')}
              value={values.siteInformationAccessInd}
              options={YES_NO_OPTIONS}
              onChange={(value) =>
                onChange('siteInformationAccessInd', value as ContactFormValues['siteInformationAccessInd'])
              }
              invalid={Boolean(errors.siteInformationAccessInd)}
              invalidText={errors.siteInformationAccessInd}
              disabled={isSubmitting}
            />,
          )}
        </Column>

        <Column lg={8} md={4} sm={4}>
          {leaving(
            'effectiveDate',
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
            />,
          )}
        </Column>

        <Column lg={8} md={4} sm={4}>
          {leaving(
            'expiryDate',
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
            />,
          )}
        </Column>

        <Column lg={16} md={8} sm={4}>
          {leaving(
            'contactRoleDescription',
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
            />,
          )}
        </Column>
      </Grid>
    </Form>
  );
};

export default ScaleSiteContactForm;
