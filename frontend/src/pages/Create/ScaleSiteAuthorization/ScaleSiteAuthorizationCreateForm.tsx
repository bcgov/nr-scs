import { Certificate } from '@carbon/icons-react';
import { Form, InlineNotification, TextInput } from '@carbon/react';
import type { ChangeEvent, FC } from 'react';

import DateInput from '@/components/core/DateInput';
import RecordCard from '@/components/core/RecordCard';
import ScaleSiteCombo from '@/components/core/ScaleSiteCombo';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import API from '@/services/APIs';
import { requiredLabel } from '@/utils/requiredLabel';

import type { ScaleSiteAuthorizationCreateState } from './useScaleSiteAuthorizationCreate';

import './index.scss';

const REQUIRED = 'scale-site-authorization-create__required';

type Props = {
  form: ScaleSiteAuthorizationCreateState;
};

/**
 * The Add Scale Site Authorization page's form: the authorization and its conditions together, as
 * record cards on a grey pane (nr-cbr's Add Site). State, validation and save live in
 * {@link useScaleSiteAuthorizationCreate}; Cancel and Save are in the page title. The Scale Site # is a
 * type-ahead picker (no search dialog).
 */
const ScaleSiteAuthorizationCreateForm: FC<Props> = ({ form }) => {
  const {
    scaleSiteNumber,
    setScaleSiteNumber,
    effectiveDate,
    setEffectiveDate,
    expiryDate,
    setExpiryDate,
    expectedAnnualScaleVolume,
    setExpectedAnnualScaleVolume,
    formError,
    fieldErrors,
    clearFieldError,
    leaveField,
    showError,
    isSubmitting,
    conditions,
    setConditions,
  } = form;

  const notice = formError ? (
    <InlineNotification
      kind="error"
      lowContrast
      hideCloseButton
      title="Unable to save scale site authorization"
      subtitle={formError}
    />
  ) : null;

  const basicFields = (
    <>
      <div onBlur={() => leaveField('scaleSiteNumber')}>
        <ScaleSiteCombo
          id="scale-site-number"
          titleText={requiredLabel('Scale Site #', REQUIRED)}
          value={scaleSiteNumber}
          onChange={(value) => {
            setScaleSiteNumber(value);
            clearFieldError('scaleSiteNumber');
          }}
          invalid={Boolean(fieldErrors.scaleSiteNumber)}
          invalidText={fieldErrors.scaleSiteNumber}
        />
      </div>

      <div onBlur={() => leaveField('effectiveDate')}>
        <DateInput
          id="effective-date"
          value={effectiveDate}
          onChange={(v: string) => {
            setEffectiveDate(v);
            clearFieldError('effectiveDate');
            clearFieldError('expiryDate');
          }}
          placeholder="YYYY-MM-DD"
          ariaLabel="Effective Date"
          labelText={requiredLabel('Effective Date', REQUIRED)}
          hideLabel={false}
          invalid={Boolean(fieldErrors.effectiveDate)}
          invalidText={fieldErrors.effectiveDate}
        />
      </div>

      <div onBlur={() => leaveField('expiryDate')}>
        <DateInput
          id="expiry-date"
          value={expiryDate}
          onChange={(v: string) => {
            setExpiryDate(v);
            clearFieldError('expiryDate');
            clearFieldError('effectiveDate');
          }}
          placeholder="YYYY-MM-DD"
          ariaLabel="Expiry Date"
          labelText={requiredLabel('Expiry Date', REQUIRED)}
          hideLabel={false}
          invalid={Boolean(fieldErrors.expiryDate)}
          invalidText={fieldErrors.expiryDate}
        />
      </div>

      <div onBlur={() => leaveField('expectedAnnualScaleVolume')}>
        <TextInput
          id="expected-annual-scale-volume"
          value={expectedAnnualScaleVolume}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            setExpectedAnnualScaleVolume(e.target.value);
            clearFieldError('expectedAnnualScaleVolume');
          }}
          labelText={requiredLabel('Expected Annual Scale Volume', REQUIRED)}
          maxLength={10}
          invalid={showError('expectedAnnualScaleVolume')}
          invalidText={fieldErrors.expectedAnnualScaleVolume}
        />
      </div>
    </>
  );

  // Its mandatory conditions and templates load when it mounts, so with the page.
  const conditionsSection = (
    <AuthorizationConditionsSection
      asCard
      conditionClassCode="SIA"
      templateFilterField="SIA"
      conditions={conditions}
      setConditions={setConditions}
      disabled={isSubmitting}
      conditionLinkPath="/maintenance/conditions"
      searchConditions={API.scaleSiteAuthorizations.searchActiveScaleSiteAuthConditions}
      getTemplateConditions={API.scaleSiteAuthorizations.getScaleSiteAuthTemplateConditions}
    />
  );

  return (
    <Form onSubmit={(e) => e.preventDefault()} className="scale-site-authorization-create-form scs__form">
      <fieldset disabled={isSubmitting} className="scale-site-authorization-create__fieldset">
        <div className="record-page__pane">
          {notice}
          <RecordCard
            title="Scale Site Authorization"
            icon={Certificate}
            testId="scale-site-authorization-form"
          >
            <div className="criteria-grid">{basicFields}</div>
          </RecordCard>
          {conditionsSection}
        </div>
      </fieldset>
    </Form>
  );
};

export default ScaleSiteAuthorizationCreateForm;
