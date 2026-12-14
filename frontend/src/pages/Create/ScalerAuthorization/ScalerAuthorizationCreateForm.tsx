import { Certificate, Tools } from '@carbon/icons-react';
import { Form, InlineNotification } from '@carbon/react';
import type { FC } from 'react';

import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import FormSelect from '@/components/core/FormSelect';
import RecordCard from '@/components/core/RecordCard';
import ScalerCombo from '@/components/core/ScalerCombo';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import ScaleSitesSection from '@/components/Form/ScaleSitesSection';
import { DISTRICT_WIDE_OPTIONS } from '@/pages/authorizations/authorizationValidation';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import { requiredLabel } from '@/utils/requiredLabel';

import type { ScalerAuthorizationCreateState } from './useScalerAuthorizationCreate';

import './index.scss';

const REQUIRED = 'scaler-authorization-create__required';

type Props = {
  form: ScalerAuthorizationCreateState;
};

/**
 * The Add Scaler Authorization page's form: every section at once, as record cards on a grey pane
 * (nr-cbr's Add Site) — the authorization, its job functions and special forest products, its scale
 * sites (only while District Wide is No) and its conditions. State, validation and save live in
 * {@link useScalerAuthorizationCreate}; Cancel and Save are in the page title. The scaler licence # and
 * the scale sites are type-ahead pickers (no search dialogs).
 */
const ScalerAuthorizationCreateForm: FC<Props> = ({ form }) => {
  const {
    scalerLicenceNo,
    setScalerLicenceNo,
    effectiveDate,
    setEffectiveDate,
    expiryDate,
    setExpiryDate,
    regDist,
    setRegDist,
    districtWideInd,
    setDistrictWideInd,
    formError,
    fieldErrors,
    clearFieldError,
    leaveField,
    showError,
    isSubmitting,
    conditions,
    setConditions,
    scaleSitesState,
    jobFunctionOptions,
    selectedJobFunctions,
    setSelectedJobFunctions,
    authForestProducts,
    selectedForestProducts,
    setSelectedForestProducts,
  } = form;
  const {
    scaleSites,
    scaleSiteInput,
    setScaleSiteInput,
    scaleSitesError,
    setScaleSitesError,
    handleScaleSiteSelect,
    onAddScaleSite,
    onRemoveScaleSite,
  } = scaleSitesState;

  const notice = formError ? (
    // A failed save only: client-side validation shows under the fields.
    <InlineNotification
      kind="error"
      lowContrast
      title="Could not save scaler authorization."
      subtitle={formError}
    />
  ) : null;

  const basicFields = (
    <>
      <div onBlur={() => leaveField('scalerLicenceNo')}>
        <ScalerCombo
          id="authorized-scaler-licence"
          titleText={requiredLabel('Authorized Scaler Licence #', REQUIRED)}
          value={scalerLicenceNo}
          onChange={(value) => {
            setScalerLicenceNo(value);
            clearFieldError('scalerLicenceNo');
          }}
          invalid={showError('scalerLicenceNo')}
          invalidText={fieldErrors.scalerLicenceNo}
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

      <div onBlur={() => leaveField('regDist')}>
        <DistrictSelect
          value={regDist}
          onChange={(v) => {
            setRegDist(v);
            clearFieldError('regDist');
          }}
          hideLabel={false}
          labelText={requiredLabel('Reg / Dist', REQUIRED)}
          invalid={showError('regDist')}
          invalidText={fieldErrors.regDist}
        />
      </div>

      <div onBlur={() => leaveField('districtWideInd')}>
        <FormSelect
          id="district-wide"
          value={districtWideInd}
          options={DISTRICT_WIDE_OPTIONS}
          onChange={(value) => {
            setDistrictWideInd(value as '' | 'Y' | 'N');
            clearFieldError('districtWideInd');
            // Scale Sites hides unless District Wide is No: its errors go with it (its own rule only
            // applies while District Wide is No, so it drops by itself).
            if (value !== 'N') {
              setScaleSitesError(null);
              clearFieldError('scaleSites');
            }
          }}
          labelText={requiredLabel('District Wide?', REQUIRED)}
          invalid={showError('districtWideInd')}
          invalidText={fieldErrors.districtWideInd}
        />
      </div>
    </>
  );

  // Side by side, two columns each of the card's four (as the record's edit form lays them out).
  const wideClass = 'criteria-grid__wide';
  const productFields = (
    <>
      <div className={wideClass} onBlur={() => leaveField('jobFunctions')}>
        <ActiveMultiSelect<StaticLov>
          id="job-functions"
          items={jobFunctionOptions}
          itemToString={(item) => (item?.description ? String(item.description) : '')}
          titleText={requiredLabel('Job Functions', REQUIRED)}
          selectedItems={selectedJobFunctions}
          onChange={(event) => {
            setSelectedJobFunctions(event.selectedItems ?? []);
            clearFieldError('jobFunctions');
          }}
          invalid={Boolean(fieldErrors.jobFunctions)}
          invalidText={fieldErrors.jobFunctions}
          disabled={isSubmitting}
        />
      </div>

      <div className={wideClass} onBlur={() => leaveField('sfpProducts')}>
        <ActiveMultiSelect<StaticLov>
          id="sfp-products"
          items={authForestProducts}
          itemToString={(item) => (item?.description ? String(item.description) : '')}
          titleText={
            (selectedJobFunctions ?? []).some((j) => String(j?.code ?? '') === 'S')
              ? requiredLabel('Special Forest Products', REQUIRED)
              : 'Special Forest Products'
          }
          selectedItems={selectedForestProducts}
          onChange={(event) => {
            setSelectedForestProducts(event.selectedItems ?? []);
            clearFieldError('sfpProducts');
          }}
          invalid={Boolean(fieldErrors.sfpProducts)}
          invalidText={fieldErrors.sfpProducts}
          disabled={isSubmitting}
        />
      </div>
    </>
  );

  // Shown only while District Wide is No (ScaleSitesSection draws nothing otherwise), following the
  // select as it changes: legacy's scaleSiteRequired() dependency.
  const scaleSitesSection = (
    <ScaleSitesSection
      asCard
      districtWideInd={districtWideInd}
      scaleSiteInput={scaleSiteInput}
      onScaleSiteInputChange={(value) => {
        setScaleSiteInput(value);
        setScaleSitesError(null);
        clearFieldError('scaleSites');
      }}
      scaleSites={scaleSites}
      onAddScaleSite={onAddScaleSite}
      onPickScaleSite={(site) => {
        setScaleSitesError(null);
        clearFieldError('scaleSites');
        handleScaleSiteSelect(site);
      }}
      onRemoveScaleSite={(scaleSiteIdNmbr) => {
        onRemoveScaleSite(scaleSiteIdNmbr);
        clearFieldError('scaleSites');
      }}
      onFieldBlur={() => leaveField('scaleSites')}
      addDisabled={isSubmitting || !scaleSiteInput.trim()}
      pickDisabled={isSubmitting}
      labelText={requiredLabel('Site #', REQUIRED)}
      invalid={showError('scaleSites') || Boolean(scaleSitesError)}
      invalidText={fieldErrors.scaleSites ?? scaleSitesError ?? ''}
      sectionError={scaleSitesError}
    />
  );

  // Its mandatory conditions and templates load when it mounts, so with the page.
  const conditionsSection = (
    <AuthorizationConditionsSection
      asCard
      conditionClassCode="SCA"
      templateFilterField="SCA"
      conditions={conditions}
      setConditions={setConditions}
      disabled={isSubmitting}
      conditionLinkPath="/maintenance/conditions"
      searchConditions={API.scalerAuthorizations.searchActiveScaleAuthConditions}
      getTemplateConditions={API.scalerAuthorizations.getScaleAuthTemplateConditions}
    />
  );

  return (
    <Form onSubmit={(e) => e.preventDefault()} className="scaler-authorization-create-form scs__form">
      <fieldset disabled={isSubmitting} className="scaler-authorization-create__fieldset">
        <div className="record-page__pane">
          {notice}
          <RecordCard title="Scaler Authorization" icon={Certificate} testId="scaler-authorization-form">
            <div className="criteria-grid">{basicFields}</div>
          </RecordCard>
          <RecordCard
            title="Job Functions and Special Forest Products"
            icon={Tools}
            testId="scaler-authorization-job-functions-sfp"
          >
            <div className="criteria-grid">{productFields}</div>
          </RecordCard>
          {scaleSitesSection}
          {conditionsSection}
        </div>
      </fieldset>
    </Form>
  );
};

export default ScalerAuthorizationCreateForm;
