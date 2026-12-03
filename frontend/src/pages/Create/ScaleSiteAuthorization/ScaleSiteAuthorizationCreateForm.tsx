import { Certificate } from '@carbon/icons-react';
import { Form, InlineNotification, TextInput } from '@carbon/react';
import type { ChangeEvent, FC, ReactNode } from 'react';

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
  /**
   * 'page': the create page's record cards on a grey pane (nr-cbr's Add Site).
   * 'dialog': the Add Scale Site Authorization dialog's groups — a subtitle over each set of fields.
   */
  layout: 'page' | 'dialog';
};

/**
 * The Scale Site Authorization create form's fields, laid out for the create page or for the Scale Site
 * record's dialog. State, validation and save live in {@link useScaleSiteAuthorizationCreate}; the
 * buttons belong to whoever renders this. The Scale Site # is a type-ahead picker (no search dialog).
 */
const ScaleSiteAuthorizationCreateForm: FC<Props> = ({ form, layout }) => {
  const {
    authorizationNumber,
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
    showError,
    isSubmitting,
    showConditions,
    conditions,
    setConditions,
  } = form;
  const isDialog = layout === 'dialog';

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
      <div>
        <TextInput
          id="authorization-number"
          value={authorizationNumber}
          onChange={() => undefined}
          labelText="Authorization #"
          disabled
        />
      </div>

      <div>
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

      <div>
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

      <div>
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

      <div>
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

  const conditionsSection = showConditions ? (
    <AuthorizationConditionsSection
      asCard={!isDialog}
      conditionClassCode="SIA"
      templateFilterField="SIA"
      conditions={conditions}
      setConditions={setConditions}
      disabled={isSubmitting}
      conditionLinkPath="/maintenance/conditions"
      searchConditions={API.scaleSiteAuthorizations.searchActiveScaleSiteAuthConditions}
      getTemplateConditions={API.scaleSiteAuthorizations.getScaleSiteAuthTemplateConditions}
    />
  ) : null;

  const wrap = (body: ReactNode, paneClass?: string) => (
    <Form onSubmit={(e) => e.preventDefault()} className="scale-site-authorization-create-form scs__form">
      <fieldset disabled={isSubmitting} className="scale-site-authorization-create__fieldset">
        <div className={paneClass}>{body}</div>
      </fieldset>
    </Form>
  );

  if (isDialog) {
    return wrap(
      <>
        {notice}
        <section className="scs-dialog__section" aria-label="Authorization">
          <h3 className="scs-dialog__subtitle">Authorization</h3>
          <div className="scs-dialog__fields">{basicFields}</div>
        </section>
        {conditionsSection ? (
          <section className="scs-dialog__section authorization-create-dialog__embedded">
            {conditionsSection}
          </section>
        ) : null}
      </>,
    );
  }

  return wrap(
    <>
      {notice}
      <RecordCard title="Scale Site Authorization" icon={Certificate} testId="scale-site-authorization-form">
        <div className="criteria-grid">{basicFields}</div>
      </RecordCard>
      {conditionsSection}
    </>,
    'record-page__pane',
  );
};

export default ScaleSiteAuthorizationCreateForm;
