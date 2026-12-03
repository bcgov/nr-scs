import { Certificate } from '@carbon/icons-react';
import { Form, InlineNotification, Select, SelectItem, TextInput } from '@carbon/react';
import type { ChangeEvent, FC, ReactNode } from 'react';

import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import RecordCard from '@/components/core/RecordCard';
import ScalerCombo from '@/components/core/ScalerCombo';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import ScaleSitesSection from '@/components/Form/ScaleSitesSection';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import { requiredLabel } from '@/utils/requiredLabel';

import type { ScalerAuthorizationCreateState } from './useScalerAuthorizationCreate';

import './index.scss';

const REQUIRED = 'scaler-authorization-create__required';

type Props = {
  form: ScalerAuthorizationCreateState;
  /**
   * 'page': the create page's record cards on a grey pane (nr-cbr's Add Site).
   * 'dialog': the Add Scaler Authorization dialog's groups — a subtitle over each set of fields.
   */
  layout: 'page' | 'dialog';
};

/**
 * The Scaler Authorization create form's fields, laid out for the create page or for the record tabs'
 * dialog. State, validation and save live in {@link useScalerAuthorizationCreate}; the buttons belong
 * to whoever renders this (the page title's, or the dialog's own). The scaler licence # and the scale
 * sites are type-ahead pickers (no search dialogs).
 */
const ScalerAuthorizationCreateForm: FC<Props> = ({ form, layout }) => {
  const {
    authorizationNumber,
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
    setFieldErrors,
    clearFieldError,
    showError,
    isSubmitting,
    showConditions,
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
  const isDialog = layout === 'dialog';

  const notice = formError ? (
    <InlineNotification kind="error" lowContrast title="Please fix the errors below." subtitle={formError} />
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

      <div>
        <Select
          id="district-wide"
          value={districtWideInd}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => {
            setDistrictWideInd(e.target.value as '' | 'Y' | 'N');
            clearFieldError('districtWideInd');
            if (e?.target?.value === 'Y') {
              setScaleSitesError(null);
              setFieldErrors((p) => {
                const q = { ...p };
                delete q.scaleSites;
                return q;
              });
            }
          }}
          labelText={requiredLabel('District Wide?', REQUIRED)}
          invalid={showError('districtWideInd')}
          invalidText={fieldErrors.districtWideInd}
        >
          <SelectItem value="" text="" />
          <SelectItem value="Y" text="Yes" />
          <SelectItem value="N" text="No" />
        </Select>
      </div>
    </>
  );

  const wideClass = isDialog ? 'scs-dialog__wide' : 'criteria-grid__wide';
  const productFields = (
    <>
      <div className={wideClass}>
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

      <div className={wideClass}>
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

  // The later stage's sections exist only once "Add Conditions" has passed the basics.
  const scaleSitesSection =
    !showConditions || districtWideInd === 'Y' ? null : (
      <ScaleSitesSection
        asCard={!isDialog}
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
        onRemoveScaleSite={onRemoveScaleSite}
        addDisabled={isSubmitting || !scaleSiteInput.trim()}
        pickDisabled={isSubmitting}
        labelText={requiredLabel('Site #', REQUIRED)}
        invalid={showError('scaleSites') || Boolean(scaleSitesError)}
        invalidText={fieldErrors.scaleSites ?? scaleSitesError ?? ''}
        sectionError={scaleSitesError}
      />
    );

  const conditionsSection = showConditions ? (
    <AuthorizationConditionsSection
      asCard={!isDialog}
      conditionClassCode="SCA"
      templateFilterField="SCA"
      conditions={conditions}
      setConditions={setConditions}
      disabled={isSubmitting}
      conditionLinkPath="/maintenance/conditions"
      searchConditions={API.scalerAuthorizations.searchActiveScaleAuthConditions}
      getTemplateConditions={API.scalerAuthorizations.getScaleAuthTemplateConditions}
    />
  ) : null;

  const wrap = (body: ReactNode, paneClass?: string) => (
    <Form onSubmit={(e) => e.preventDefault()} className="scaler-authorization-create-form scs__form">
      <fieldset disabled={isSubmitting} className="scaler-authorization-create__fieldset">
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
        {showConditions ? (
          <>
            <section className="scs-dialog__section" aria-label="Job Functions and Special Forest Products">
              <h3 className="scs-dialog__subtitle">Job Functions and Special Forest Products</h3>
              <div className="scs-dialog__fields">{productFields}</div>
            </section>
            {scaleSitesSection ? (
              <section className="scs-dialog__section authorization-create-dialog__embedded">
                {scaleSitesSection}
              </section>
            ) : null}
            <section className="scs-dialog__section authorization-create-dialog__embedded">
              {conditionsSection}
            </section>
          </>
        ) : null}
      </>,
    );
  }

  return wrap(
    <>
      {notice}
      <RecordCard title="Scaler Authorization" icon={Certificate} testId="scaler-authorization-form">
        <div className="criteria-grid">
          {basicFields}
          {showConditions ? productFields : null}
        </div>
      </RecordCard>
      {showConditions ? (
        <>
          {scaleSitesSection}
          {conditionsSection}
        </>
      ) : null}
    </>,
    'record-page__pane',
  );
};

export default ScalerAuthorizationCreateForm;
