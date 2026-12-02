import { Certificate, Location, Product, Tools, UserProfile } from '@carbon/icons-react';
import { Form, FormLabel, InlineNotification, Select, SelectItem, TextArea, TextInput } from '@carbon/react';
import { useQueryClient } from '@tanstack/react-query';
import { type FC, useEffect, useMemo, useState } from 'react';

import Button from '@/components/core/Button';
import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import ScaleSiteLink from '@/components/core/ScaleSiteLink';
import StatusTag from '@/components/core/StatusTag';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import TableRemoveButton from '@/components/Form/TableRemoveButton';
import TableResource from '@/components/Form/TableResource';
import { type PageableResponse, type TableHeaderType } from '@/components/Form/TableResource/types';
import ScaleSiteSearchModal from '@/components/Modal/ScaleSiteSearchModal';
import { useAuth } from '@/context/auth/useAuth';
import {
  toOutcome,
  validateCancellationPair,
  validateScalerAuthorization,
} from '@/pages/authorizations/authorizationValidation';
import { type SelectedScaleSite, useSelectedScaleSites } from '@/pages/authorizations/useSelectedScaleSites';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type {
  ScaleAuthCondition,
  ScalerAuthorizationDetail,
  ScalerAuthorizationUpdateRequest,
} from '@/services/scalerAuthorizations.service';
import { extractApiError } from '@/utils/extractApiError';
import { requiredLabel } from '@/utils/requiredLabel';
import { filterScalerAuthorizationJobFunctions } from '@/utils/scalerAuthorizationJobFunctions';
import { scrollToError } from '@/utils/scrollToError';

import './index.scss';

type DistrictWide = '' | 'Y' | 'N';

type Props = {
  /** The id the update is PUT to (the route's). */
  scalerAuthorizationId: number;
  /** The record as the view loaded it; the form is seeded from it each time it opens. */
  record: ScalerAuthorizationDetail;
  /** SCALE_METHOD_TYPE_CODE, unfiltered (the view's labels); the selector offers the job functions only. */
  jobFunctionLovs: StaticLov[];
  /** SCALE_PRODUCT_CODE. */
  sfpLovs: StaticLov[];
  /** The Authorized Scaler card's read-only values, resolved by the view. */
  scaler: { name: string; region: string; district: string };
  /** Back to the values, dropping what was typed. */
  onCancel: () => void;
  /** After a successful save: back to the values, fresh. */
  onSaved: (updated: ScalerAuthorizationDetail) => void | Promise<void>;
};

const text = (value?: string | number | null) => (value === null || value === undefined ? '' : String(value));

const mapSelectedOptions = (codes: Array<string | null | undefined>, options: StaticLov[]) =>
  codes
    .map((code) => String(code ?? '').trim())
    .filter((code) => code.length > 0)
    .map((code) => {
      const match = options.find((opt) => String(opt.code ?? '') === code);
      if (match) {
        return match;
      }
      return { code, description: code } as StaticLov;
    });

/**
 * The Scaler Authorization's edit in place (nr-cbr's pattern), formerly the separate edit page. One PUT
 * saves the whole record, so "Edit Scaler Authorization" turns every card into its inputs together —
 * the licence where it stood in Authorized Scaler, the authorization's fields, the job functions, the
 * special forest products, the scale sites and the conditions — with one Cancel / Save changes under
 * the last card. The state, validation and payload are the edit page's, unchanged.
 */
const ScalerAuthorizationEditForm: FC<Props> = ({
  scalerAuthorizationId,
  record,
  jobFunctionLovs,
  sfpLovs,
  scaler,
  onCancel,
  onSaved,
}) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const jobFunctionOptions = useMemo(
    () => filterScalerAuthorizationJobFunctions(jobFunctionLovs ?? []),
    [jobFunctionLovs],
  );

  const [scalerLicenceNo, setScalerLicenceNo] = useState(() => text(record.scalerLicenceNo));
  const [effectiveDate, setEffectiveDate] = useState(() => text(record.authorizationEffectiveDate));
  const [expiryDate, setExpiryDate] = useState(() => text(record.authorizationExpiryDate));
  const [regDist, setRegDist] = useState(() => (record.orgUnitNo != null ? String(record.orgUnitNo) : ''));
  const [districtWideInd, setDistrictWideInd] = useState<DistrictWide>(
    () => (record.districtWideInd as DistrictWide) ?? '',
  );
  const [cancellationDate, setCancellationDate] = useState(() => text(record.cancellationDate));
  const [cancellationReasonTxt, setCancellationReasonTxt] = useState(() =>
    text(record.cancellationReasonTxt),
  );
  const [conditions, setConditions] = useState<ScaleAuthCondition[]>(() => record.conditions ?? []);
  const [selectedJobFunctions, setSelectedJobFunctions] = useState<StaticLov[]>(() =>
    mapSelectedOptions(record.jobFunctions ?? [], jobFunctionOptions),
  );
  const [selectedForestProducts, setSelectedForestProducts] = useState<StaticLov[]>(() =>
    mapSelectedOptions(record.authForestProducts ?? [], sfpLovs ?? []),
  );

  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    scaleSites,
    setScaleSites,
    scaleSiteInput,
    setScaleSiteInput,
    scaleSitesError,
    setScaleSitesError,
    scaleSiteModalOpen,
    setScaleSiteModalOpen,
    onAddScaleSite,
    handleScaleSiteSelect,
    onRemoveScaleSite,
  } = useSelectedScaleSites(userToken);

  // The hook owns the list; seed it from the record once, as the edit page did after its load.
  useEffect(() => {
    setScaleSites(
      (record.scaleSites ?? []).map((site) => ({
        scaleSiteIdNmbr: String(site.scaleSiteIdNmbr ?? ''),
        siteName: site.siteName ?? null,
      })),
    );
    // Seeded on open only: reopening Edit remounts the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const letterExists = Boolean(record.letterExists);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev || !Object.prototype.hasOwnProperty.call(prev, key)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validate = () => {
    // The cancellation pairing applies on both paths: those two fields stay editable even once a
    // letter exists, at which point they are the only rule left to enforce.
    const nextErrors = validateCancellationPair(cancellationDate, cancellationReasonTxt);
    if (letterExists) {
      return toOutcome(nextErrors);
    }

    Object.assign(
      nextErrors,
      validateScalerAuthorization({
        scalerLicenceNo,
        effectiveDate,
        expiryDate,
        regDist,
        districtWideInd,
        selectedJobFunctions,
        scaleSites,
        selectedForestProducts,
      }).nextErrors,
    );

    return toOutcome(nextErrors);
  };

  const onSaveRecord = async () => {
    setSubmitAttempted(true);
    const result = validate();
    setFieldErrors(result.nextErrors);
    setFormError(result.formError);
    if (!result.ok) {
      scrollToError();
      return;
    }

    const orgUnitNo = Number(regDist);
    if (!Number.isFinite(orgUnitNo)) {
      setFormError('Reg / Dist must be a valid number.');
      return;
    }

    const selectedJobFunctionCodes = (selectedJobFunctions ?? [])
      .map((item) => String(item.code ?? ''))
      .filter((c) => c);

    if (!letterExists && selectedJobFunctionCodes.length === 0) {
      setFormError('At least one Job Function is required.');
      return;
    }

    if (!letterExists && districtWideInd === 'N' && scaleSites.length === 0) {
      setFormError('At least one Scale Site is required when District Wide is No.');
      return;
    }

    try {
      setIsSubmitting(true);
      const token = await userToken();
      const payload: ScalerAuthorizationUpdateRequest = {
        scalerLicenceNo: scalerLicenceNo.trim(),
        orgUnitNo,
        districtWideInd: districtWideInd as 'Y' | 'N',
        authorizationEffectiveDate: effectiveDate,
        authorizationExpiryDate: expiryDate,
        jobFunctions: selectedJobFunctionCodes,
        authForestProducts: selectedForestProducts
          .map((item) => String(item.code ?? ''))
          .filter((code) => code),
        conditions: conditions
          .filter((item) => item.scaleAuthConditionId)
          .map((item) => ({
            scaleAuthConditionId: item.scaleAuthConditionId ?? null,
            scaleConditionClassCode: item.scaleConditionClassCode ?? 'SCA',
          })),
        cancellationDate: cancellationDate || undefined,
        cancellationReasonTxt: cancellationReasonTxt || undefined,
        ...(districtWideInd === 'N' ? { scaleSites: scaleSites.map((item) => item.scaleSiteIdNmbr) } : {}),
      };

      const updated = await API.scalerAuthorizations.updateScalerAuthorization(
        scalerAuthorizationId,
        payload,
        token,
      );
      if (updated?.scalerAuthorizationId) {
        setFormError(null);
        // refetchOnMount:false + a 3h staleTime means the inactive list won't refetch on the way
        // back, so drop the cached authorization lists to surface the edited record on return.
        queryClient.removeQueries({ queryKey: ['scaler-authorizations', scalerLicenceNo.trim()] });
        queryClient.removeQueries({ queryKey: ['workbench', 'scaler-authorizations'] });
        await onSaved(updated);
        return;
      }
    } catch (error) {
      setFormError(extractApiError(error, 'Could not update scaler authorization.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const showError = (key: string) => submitAttempted && Boolean(fieldErrors[key]);

  return (
    <Form
      onSubmit={(e) => e.preventDefault()}
      className="record-edit scaler-authorization-edit"
      data-testid="scaler-authorization-edit-form"
    >
      <fieldset disabled={isSubmitting} className="scaler-authorization-edit__fieldset">
        <div className="record-page__pane">
          {formError ? (
            <InlineNotification
              kind="error"
              lowContrast
              title="Please fix the errors below."
              subtitle={formError}
            />
          ) : null}

          <RecordCard title="Authorized Scaler" icon={UserProfile} testId="scaler-authorization-scaler">
            <div className="criteria-grid">
              <div>
                <FormLabel style={{ marginBottom: '8px' }}>
                  {requiredLabel('Authorized Scaler Licence #', 'scaler-authorization-create__required')}
                </FormLabel>
                <TextInput
                  id="authorized-scaler-licence"
                  value={scalerLicenceNo}
                  onChange={(e) => {
                    setScalerLicenceNo(e.target.value);
                    clearFieldError('scalerLicenceNo');
                  }}
                  labelText=""
                  hideLabel
                  maxLength={8}
                  invalid={showError('scalerLicenceNo')}
                  invalidText={fieldErrors.scalerLicenceNo}
                  disabled={letterExists}
                />
              </div>
              <ReadOnlyField label="Name" valueId="authorized-scaler-name" value={scaler.name} />
              <ReadOnlyField label="Region" valueId="authorized-scaler-region" value={scaler.region} />
              <ReadOnlyField label="District" valueId="authorized-scaler-district" value={scaler.district} />
            </div>
          </RecordCard>

          <RecordCard title="Scaler Authorization" icon={Certificate} testId="scaler-authorization-details">
            <div className="criteria-grid">
              <ReadOnlyField
                label="Authorization #"
                valueId="authorization-number"
                value={text(record.scalerAuthorizationId)}
              />
              <ReadOnlyField
                label="Status"
                valueId="status"
                value={record.status ? <StatusTag status={record.status} /> : null}
              />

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
                  labelText={requiredLabel('Effective Date', 'scaler-authorization-create__required')}
                  hideLabel={false}
                  invalid={Boolean(fieldErrors.effectiveDate)}
                  invalidText={fieldErrors.effectiveDate}
                  disabled={letterExists}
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
                  labelText={requiredLabel('Expiry Date', 'scaler-authorization-create__required')}
                  hideLabel={false}
                  invalid={Boolean(fieldErrors.expiryDate)}
                  invalidText={fieldErrors.expiryDate}
                  disabled={letterExists}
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
                  labelText={requiredLabel('Reg / Dist', 'scaler-authorization-create__required')}
                  invalid={showError('regDist')}
                  invalidText={fieldErrors.regDist}
                  disabled={letterExists}
                />
              </div>

              <div>
                <Select
                  id="district-wide"
                  value={districtWideInd}
                  onChange={(e) => {
                    setDistrictWideInd(e.target.value as DistrictWide);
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
                  labelText={requiredLabel('District Wide?', 'scaler-authorization-create__required')}
                  invalid={showError('districtWideInd')}
                  invalidText={fieldErrors.districtWideInd}
                  disabled={letterExists}
                >
                  <SelectItem value="" text="" />
                  <SelectItem value="Y" text="Yes" />
                  <SelectItem value="N" text="No" />
                </Select>
              </div>

              <div>
                <DateInput
                  id="cancellation-date"
                  value={cancellationDate}
                  onChange={(v: string) => {
                    setCancellationDate(v);
                    clearFieldError('cancellationDate');
                    clearFieldError('cancellationReasonTxt');
                  }}
                  placeholder="YYYY-MM-DD"
                  ariaLabel="Cancellation Date"
                  labelText="Cancellation Date"
                  hideLabel={false}
                  invalid={Boolean(fieldErrors.cancellationDate)}
                  invalidText={fieldErrors.cancellationDate}
                />
              </div>

              <div className="criteria-grid__wide">
                <TextArea
                  id="cancellation-reason"
                  labelText="Cancellation Reason"
                  value={cancellationReasonTxt}
                  onChange={(e) => {
                    setCancellationReasonTxt(e.target.value);
                    clearFieldError('cancellationReasonTxt');
                    clearFieldError('cancellationDate');
                  }}
                  rows={3}
                  invalid={Boolean(fieldErrors.cancellationReasonTxt)}
                  invalidText={fieldErrors.cancellationReasonTxt}
                />
              </div>
            </div>
          </RecordCard>

          <RecordCard title="Job Functions" icon={Tools} testId="scaler-authorization-job-functions">
            <div className="criteria-grid">
              <div className="criteria-grid__wide">
                <ActiveMultiSelect<StaticLov>
                  id="job-functions"
                  items={jobFunctionOptions}
                  itemToString={(item) => (item?.description ? String(item.description) : '')}
                  titleText={requiredLabel('Job Functions', 'scaler-authorization-create__required')}
                  selectedItems={selectedJobFunctions}
                  onChange={(event) => {
                    setSelectedJobFunctions(event.selectedItems ?? []);
                    clearFieldError('jobFunctions');
                  }}
                  invalid={Boolean(fieldErrors.jobFunctions)}
                  invalidText={fieldErrors.jobFunctions}
                  disabled={letterExists}
                />
              </div>
            </div>
          </RecordCard>

          <RecordCard title="Special Forest Products" icon={Product} testId="scaler-authorization-sfp">
            <div className="criteria-grid">
              <div className="criteria-grid__wide">
                <ActiveMultiSelect<StaticLov>
                  id="sfp-products"
                  items={sfpLovs}
                  itemToString={(item) => (item?.description ? String(item.description) : '')}
                  titleText={
                    (selectedJobFunctions ?? []).some((j) => String(j?.code ?? '') === 'S')
                      ? requiredLabel('Special Forest Products', 'scaler-authorization-create__required')
                      : 'Special Forest Products'
                  }
                  selectedItems={selectedForestProducts}
                  onChange={(event) => {
                    setSelectedForestProducts(event.selectedItems ?? []);
                    clearFieldError('sfpProducts');
                  }}
                  invalid={Boolean(fieldErrors.sfpProducts)}
                  invalidText={fieldErrors.sfpProducts}
                  disabled={letterExists}
                />
              </div>
            </div>
          </RecordCard>

          {districtWideInd !== 'Y' ? (
            <RecordCard title="Scale Sites" icon={Location} testId="scaler-authorization-scale-sites">
              {scaleSitesError ? (
                <InlineNotification
                  kind="error"
                  lowContrast
                  title="Scale Sites"
                  subtitle={scaleSitesError}
                  style={{ marginBottom: '16px' }}
                />
              ) : null}
              <div className="criteria-grid scaler-authorization-edit__scale-site-controls">
                <div className="criteria-grid__wide">
                  <div className="scaler-authorization-create__input-row">
                    <TextInput
                      id="scale-site-number"
                      value={scaleSiteInput}
                      onChange={(e) => {
                        setScaleSiteInput(e.target.value);
                        setScaleSitesError(null);
                        clearFieldError('scaleSites');
                      }}
                      labelText={requiredLabel('Site #', 'scaler-authorization-create__required')}
                      maxLength={10}
                      invalid={showError('scaleSites') || Boolean(scaleSitesError)}
                      invalidText={fieldErrors.scaleSites ?? scaleSitesError ?? ''}
                      disabled={letterExists}
                    />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <Button
                        kind="secondary"
                        className="scs__input-search-button"
                        onClick={onAddScaleSite}
                        disabled={letterExists || !scaleSiteInput.trim()}
                      >
                        Add
                      </Button>
                      <Button
                        kind="secondary"
                        className="scs__input-search-button"
                        onClick={() => setScaleSiteModalOpen(true)}
                        disabled={letterExists}
                      >
                        Search
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
              {scaleSites.length > 0 ? (
                <div className="record-card__table-scroll">
                  <TableResource
                    headers={
                      [
                        {
                          key: 'scaleSiteIdNmbr',
                          header: 'Site #',
                          selected: true,
                          renderAs: (value: string) => <ScaleSiteLink scaleSiteIdNmbr={value} />,
                        },
                        { key: 'siteName', header: 'Site Name', selected: true },
                        {
                          key: 'remove',
                          header: ' ',
                          selected: true,
                          renderAs: (_v: unknown, r: SelectedScaleSite) => (
                            <div style={{ textAlign: 'right' }}>
                              <TableRemoveButton
                                onClick={() => onRemoveScaleSite(r.scaleSiteIdNmbr)}
                                disabled={letterExists}
                                ariaLabel={`Remove scale site ${r?.scaleSiteIdNmbr ?? ''}`}
                              />
                            </div>
                          ),
                        },
                      ] as TableHeaderType<SelectedScaleSite>[]
                    }
                    content={
                      {
                        content: (scaleSites || []).map((s) => ({ ...s, id: String(s.scaleSiteIdNmbr) })),
                        page: {
                          size: Math.max(1, (scaleSites || []).length),
                          number: 0,
                          totalElements: (scaleSites || []).length,
                          totalPages: 1,
                        },
                      } as PageableResponse<SelectedScaleSite>
                    }
                    loading={false}
                    error={false}
                    size="md"
                  />
                </div>
              ) : null}
            </RecordCard>
          ) : null}

          <ScaleSiteSearchModal
            open={scaleSiteModalOpen}
            onRequestClose={() => setScaleSiteModalOpen(false)}
            onScaleSiteSelect={handleScaleSiteSelect}
          />

          <AuthorizationConditionsSection
            asCard
            conditionClassCode="SCA"
            templateFilterField="SCA"
            conditions={conditions}
            setConditions={setConditions}
            disabled={letterExists}
            conditionLinkPath="/maintenance/conditions"
            searchConditions={API.scalerAuthorizations.searchActiveScaleAuthConditions}
            getTemplateConditions={API.scalerAuthorizations.getScaleAuthTemplateConditions}
          />

          {/* One Cancel / Save changes for the whole record, under its last card. */}
          <div className="record-edit__actions">
            <Button kind="tertiary" size="sm" noIcon onClick={onCancel} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button kind="primary" size="sm" noIcon onClick={onSaveRecord} disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
      </fieldset>
    </Form>
  );
};

export default ScalerAuthorizationEditForm;
