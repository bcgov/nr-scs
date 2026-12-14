import { Certificate, Location, Tools, UserProfile } from '@carbon/icons-react';
import { Form, FormLabel, InlineNotification, TextArea, TextInput } from '@carbon/react';
import { useQueryClient } from '@tanstack/react-query';
import { type FC, useEffect, useMemo, useState } from 'react';

import Button from '@/components/core/Button';
import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import FormSelect from '@/components/core/FormSelect';
import { type PageEditBinding, usePageEditForm } from '@/components/core/PageEditActions/usePageEdit';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import ScaleSiteCombo from '@/components/core/ScaleSiteCombo';
import ScaleSiteLink from '@/components/core/ScaleSiteLink';
import StatusTag from '@/components/core/StatusTag';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import TableRemoveButton from '@/components/Form/TableRemoveButton';
import TableResource from '@/components/Form/TableResource';
import { type PageableResponse, type TableHeaderType } from '@/components/Form/TableResource/types';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import {
  DISTRICT_WIDE_OPTIONS,
  resolveServerFieldErrors,
  SCALER_AUTHORIZATION_SERVER_FIELDS,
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
import { detached } from '@/utils/detached';
import { requiredLabelIf } from '@/utils/requiredLabel';
import { filterScalerAuthorizationJobFunctions } from '@/utils/scalerAuthorizationJobFunctions';
import { scrollToError } from '@/utils/scrollToError';
import type { SelectOption } from '@/utils/selectOptions';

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
  /** The page's title-bar Cancel / Save changes: Save changes runs this form's save. */
  pageEdit: PageEditBinding;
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

const districtWideText = (value: DistrictWide) => {
  if (value === 'Y') {
    return 'Yes';
  }
  if (value === 'N') {
    return 'No';
  }
  return '';
};

const lovText = (items: StaticLov[]) =>
  items.map((item) => String(item.description ?? item.code ?? '')).join(', ');

const lovCodes = (items: StaticLov[] | null | undefined) =>
  (items ?? []).map((item) => String(item.code ?? '')).filter(Boolean);

type EditValues = {
  scalerLicenceNo: string;
  effectiveDate: string;
  expiryDate: string;
  regDist: string;
  districtWideInd: DistrictWide;
  cancellationDate: string;
  cancellationReasonTxt: string;
  conditions: ScaleAuthCondition[];
  selectedJobFunctions: StaticLov[];
  selectedForestProducts: StaticLov[];
  scaleSites: SelectedScaleSite[];
};

const validateEdit = (
  values: EditValues,
  letterExists: boolean,
  currentDistricts: readonly SelectOption[] | undefined,
) => {
  // The cancellation pairing applies on both paths: those two fields stay editable even once a
  // letter exists, at which point they are the only rule left to enforce.
  const nextErrors = validateCancellationPair(values.cancellationDate, values.cancellationReasonTxt);
  if (letterExists) {
    return toOutcome(nextErrors);
  }

  Object.assign(nextErrors, validateScalerAuthorization(values, { currentDistricts }).nextErrors);

  return toOutcome(nextErrors);
};

/** Backstops for the rules `validateEdit` already applies: each shows under its own field, not as a banner. */
const saveBackstop = (values: EditValues, letterExists: boolean) => {
  const backstop: Record<string, string> = {};
  if (!Number.isFinite(Number(values.regDist))) {
    backstop.regDist = 'Reg / Dist must be a valid number.';
  }
  if (!letterExists && lovCodes(values.selectedJobFunctions).length === 0) {
    backstop.jobFunctions = 'At least one Job Function is required.';
  }
  if (!letterExists && values.districtWideInd === 'N' && values.scaleSites.length === 0) {
    backstop.scaleSites = 'At least one Scale Site is required when District Wide is No.';
  }
  return backstop;
};

const buildUpdatePayload = (values: EditValues): ScalerAuthorizationUpdateRequest => ({
  scalerLicenceNo: values.scalerLicenceNo.trim(),
  orgUnitNo: Number(values.regDist),
  districtWideInd: values.districtWideInd as 'Y' | 'N',
  authorizationEffectiveDate: values.effectiveDate,
  authorizationExpiryDate: values.expiryDate,
  jobFunctions: lovCodes(values.selectedJobFunctions),
  authForestProducts: lovCodes(values.selectedForestProducts),
  conditions: values.conditions
    .filter((item) => item.scaleAuthConditionId)
    .map((item) => ({
      scaleAuthConditionId: item.scaleAuthConditionId ?? null,
      scaleConditionClassCode: item.scaleConditionClassCode ?? 'SCA',
    })),
  cancellationDate: values.cancellationDate || undefined,
  cancellationReasonTxt: values.cancellationReasonTxt || undefined,
  ...(values.districtWideInd === 'N'
    ? { scaleSites: values.scaleSites.map((item) => item.scaleSiteIdNmbr) }
    : {}),
});

const sfpLabelRequired = (selectedJobFunctions: StaticLov[] | null | undefined) =>
  (selectedJobFunctions ?? []).some((j) => String(j?.code ?? '') === 'S');

type ScaleSitesListProps = {
  scaleSites: SelectedScaleSite[];
  letterExists: boolean;
  onRemoveScaleSite: (scaleSiteIdNmbr: string) => void;
};

/** The Scale Sites card's list: the table, or (letter locked) a sentence when there are none. */
const ScaleSitesList: FC<ScaleSitesListProps> = ({ scaleSites, letterExists, onRemoveScaleSite }) => {
  if (scaleSites.length === 0) {
    return letterExists ? <p className="record-card__empty">No scale sites recorded.</p> : null;
  }
  const headers = [
    {
      key: 'scaleSiteIdNmbr',
      header: 'Site #',
      selected: true,
      renderAs: (value: string) => <ScaleSiteLink scaleSiteIdNmbr={value} />,
    },
    { key: 'siteName', header: 'Site Name', selected: true },
    ...(letterExists
      ? []
      : [
          {
            key: 'remove',
            header: ' ',
            selected: true,
            renderAs: (_v: unknown, r: SelectedScaleSite) => (
              <div style={{ textAlign: 'right' }}>
                <TableRemoveButton
                  onClick={() => onRemoveScaleSite(r.scaleSiteIdNmbr)}
                  ariaLabel={`Remove scale site ${r?.scaleSiteIdNmbr ?? ''}`}
                />
              </div>
            ),
          },
        ]),
  ] as TableHeaderType<SelectedScaleSite>[];
  const content = {
    content: scaleSites.map((s) => ({ ...s, id: String(s.scaleSiteIdNmbr) })),
    page: {
      size: Math.max(1, scaleSites.length),
      number: 0,
      totalElements: scaleSites.length,
      totalPages: 1,
    },
  } as PageableResponse<SelectedScaleSite>;
  return (
    <div className="record-card__table-scroll">
      <TableResource headers={headers} content={content} loading={false} error={false} size="md" />
    </div>
  );
};

/**
 * The Scaler Authorization's edit in place (nr-cbr's pattern), formerly the separate edit page. One PUT
 * saves the whole record, so "Edit Scaler Authorization" turns every card into its inputs together —
 * the licence where it stood in Authorized Scaler, the authorization's fields, the job functions, the
 * special forest products, the scale sites and the conditions. Its Cancel / Save changes are the page's,
 * in the title bar (`pageEdit`). The state, validation and payload are the edit page's, unchanged.
 */
const ScalerAuthorizationEditForm: FC<Props> = ({
  scalerAuthorizationId,
  record,
  jobFunctionLovs,
  sfpLovs,
  scaler,
  pageEdit,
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

  // A failed save (the banner, and the server's per-field refusals) is kept apart from the form's own
  // rules, which are worked out from the values on every render and shown as nr-cbr shows them
  // (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    scaleSites,
    setScaleSites,
    scaleSiteInput,
    setScaleSiteInput,
    scaleSitesError,
    setScaleSitesError,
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
  // Once a letter exists only the cancellation fields stay editable and nothing else is validated,
  // so the other fields carry no asterisk then.
  const required = !letterExists;
  const label = (text: string) => requiredLabelIf(required, text, 'scaler-authorization-create__required');
  // Loaded even when a letter locks Reg / Dist, whose value then shows as the district's name; validate
  // still skips the list once a letter exists.
  const districts = useCurrentDistricts();
  const regDistText =
    districts.options.find((option) => option.value === regDist.trim().toUpperCase())?.text ?? regDist;

  // Built from the state pieces, so it (and the validation below) changes only when a value does.
  const values = useMemo<EditValues>(
    () => ({
      scalerLicenceNo,
      effectiveDate,
      expiryDate,
      regDist,
      districtWideInd,
      cancellationDate,
      cancellationReasonTxt,
      conditions,
      selectedJobFunctions,
      selectedForestProducts,
      scaleSites,
    }),
    [
      scalerLicenceNo,
      effectiveDate,
      expiryDate,
      regDist,
      districtWideInd,
      cancellationDate,
      cancellationReasonTxt,
      conditions,
      selectedJobFunctions,
      selectedForestProducts,
      scaleSites,
    ],
  );

  // The form's own rules, applied to the values as they are now.
  const currentDistricts = districts.ready ? districts.options : undefined;
  const validation = useMemo(
    () => validateEdit(values, letterExists, currentDistricts),
    [values, letterExists, currentDistricts],
  );
  const { shown, leave, change, submit } = useFieldErrors<string>(validation.nextErrors, serverErrors);
  const fieldErrors = shown as Record<string, string>;
  /** For a field's change: drops the server's message about its old value. */
  const clearFieldError = change;

  const onSaveRecord = async () => {
    setFormError(null);
    setServerErrors({});
    const fieldsOk = submit();
    if (!fieldsOk || validation.formError) {
      scrollToError();
      return;
    }

    const backstop = saveBackstop(values, letterExists);
    if (Object.keys(backstop).length > 0) {
      setServerErrors(backstop);
      scrollToError();
      return;
    }

    try {
      setIsSubmitting(true);
      const token = await userToken();
      const payload = buildUpdatePayload(values);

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
      const resolved = resolveServerFieldErrors(
        error,
        'Could not update scaler authorization.',
        SCALER_AUTHORIZATION_SERVER_FIELDS,
      );
      setServerErrors(resolved.fieldErrors);
      setFormError(resolved.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  usePageEditForm(pageEdit, () => detached(onSaveRecord()), isSubmitting);

  const showError = (key: string) => Boolean(fieldErrors[key]);

  return (
    <Form
      onSubmit={(e) => e.preventDefault()}
      className="record-edit scaler-authorization-edit"
      data-testid="scaler-authorization-edit-form"
    >
      <fieldset disabled={isSubmitting} className="scaler-authorization-edit__fieldset">
        <div className="record-page__pane">
          {formError ? (
            // A failed save only: client-side validation shows under the fields.
            <InlineNotification
              kind="error"
              lowContrast
              title="Could not save scaler authorization."
              subtitle={formError}
            />
          ) : null}

          <RecordCard title="Authorized Scaler" icon={UserProfile} testId="scaler-authorization-scaler">
            <div className="criteria-grid">
              {/* Once a letter exists only the cancellation fields can change: every other value reads as a
                  ReadOnlyField, its id kept for the E2E suite. */}
              {letterExists ? (
                <ReadOnlyField
                  label="Authorized Scaler Licence #"
                  valueId="authorized-scaler-licence"
                  value={scalerLicenceNo}
                />
              ) : (
                <div onBlur={() => leave('scalerLicenceNo')}>
                  <FormLabel style={{ marginBottom: '8px' }}>
                    {label('Authorized Scaler Licence #')}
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
                  />
                </div>
              )}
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

              {letterExists ? (
                <>
                  <ReadOnlyField label="Effective Date" valueId="effective-date" value={effectiveDate} />
                  <ReadOnlyField label="Expiry Date" valueId="expiry-date" value={expiryDate} />
                  <ReadOnlyField label="Reg / Dist" valueId="district" value={regDistText} />
                  <ReadOnlyField
                    label="District Wide?"
                    valueId="district-wide"
                    value={districtWideText(districtWideInd)}
                  />
                </>
              ) : (
                <>
                  <div onBlur={() => leave('effectiveDate')}>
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
                      labelText={label('Effective Date')}
                      hideLabel={false}
                      invalid={Boolean(fieldErrors.effectiveDate)}
                      invalidText={fieldErrors.effectiveDate}
                    />
                  </div>

                  <div onBlur={() => leave('expiryDate')}>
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
                      labelText={label('Expiry Date')}
                      hideLabel={false}
                      invalid={Boolean(fieldErrors.expiryDate)}
                      invalidText={fieldErrors.expiryDate}
                    />
                  </div>

                  <div onBlur={() => leave('regDist')}>
                    <DistrictSelect
                      value={regDist}
                      onChange={(v) => {
                        setRegDist(v);
                        clearFieldError('regDist');
                      }}
                      hideLabel={false}
                      labelText={label('Reg / Dist')}
                      invalid={showError('regDist')}
                      invalidText={fieldErrors.regDist}
                    />
                  </div>

                  <div onBlur={() => leave('districtWideInd')}>
                    <FormSelect
                      id="district-wide"
                      value={districtWideInd}
                      options={DISTRICT_WIDE_OPTIONS}
                      onChange={(value) => {
                        setDistrictWideInd(value as DistrictWide);
                        clearFieldError('districtWideInd');
                        if (value === 'Y') {
                          setScaleSitesError(null);
                          clearFieldError('scaleSites');
                        }
                      }}
                      labelText={label('District Wide?')}
                      invalid={showError('districtWideInd')}
                      invalidText={fieldErrors.districtWideInd}
                    />
                  </div>
                </>
              )}

              <div onBlur={() => leave('cancellationDate')}>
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

              <div className="criteria-grid__wide" onBlur={() => leave('cancellationReasonTxt')}>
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

          {/* One card, as the view's: the two multi-selects side by side, each over two grid columns. */}
          <RecordCard
            title="Job Functions and Special Forest Products"
            icon={Tools}
            testId="scaler-authorization-job-functions-sfp"
          >
            {letterExists ? (
              <div className="criteria-grid">
                <div className="criteria-grid__wide">
                  <ReadOnlyField
                    label="Job Functions"
                    valueId="job-functions"
                    value={lovText(selectedJobFunctions)}
                  />
                </div>
                <div className="criteria-grid__wide">
                  <ReadOnlyField
                    label="Special Forest Products"
                    valueId="sfp-products"
                    value={lovText(selectedForestProducts)}
                  />
                </div>
              </div>
            ) : (
              <div className="criteria-grid">
                <div className="criteria-grid__wide" onBlur={() => leave('jobFunctions')}>
                  <ActiveMultiSelect<StaticLov>
                    id="job-functions"
                    items={jobFunctionOptions}
                    itemToString={(item) => (item?.description ? String(item.description) : '')}
                    titleText={label('Job Functions')}
                    selectedItems={selectedJobFunctions}
                    onChange={(event) => {
                      setSelectedJobFunctions(event.selectedItems ?? []);
                      clearFieldError('jobFunctions');
                    }}
                    invalid={Boolean(fieldErrors.jobFunctions)}
                    invalidText={fieldErrors.jobFunctions}
                  />
                </div>
                <div className="criteria-grid__wide" onBlur={() => leave('sfpProducts')}>
                  <ActiveMultiSelect<StaticLov>
                    id="sfp-products"
                    items={sfpLovs}
                    itemToString={(item) => (item?.description ? String(item.description) : '')}
                    titleText={
                      sfpLabelRequired(selectedJobFunctions)
                        ? label('Special Forest Products')
                        : 'Special Forest Products'
                    }
                    selectedItems={selectedForestProducts}
                    onChange={(event) => {
                      setSelectedForestProducts(event.selectedItems ?? []);
                      clearFieldError('sfpProducts');
                    }}
                    invalid={Boolean(fieldErrors.sfpProducts)}
                    invalidText={fieldErrors.sfpProducts}
                  />
                </div>
              </div>
            )}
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
              {letterExists ? null : (
                <div className="criteria-grid scaler-authorization-edit__scale-site-controls">
                  <div className="criteria-grid__wide">
                    {/* Leaving the row (not moving from the type-ahead to Add) shows the list's error. */}
                    <div
                      className="scaler-authorization-create__input-row"
                      onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                          leave('scaleSites');
                        }
                      }}
                    >
                      {/* The Site # type-ahead: a pick goes straight into the list (as the search
                        dialog's pick did); a site # typed in full is added with Add. */}
                      <ScaleSiteCombo
                        id="scale-site-number"
                        titleText={label('Site #')}
                        value={scaleSiteInput}
                        onChange={(value) => {
                          setScaleSiteInput(value);
                          setScaleSitesError(null);
                          clearFieldError('scaleSites');
                        }}
                        onPick={handleScaleSiteSelect}
                        clearOnSelect
                        invalid={showError('scaleSites') || Boolean(scaleSitesError)}
                        invalidText={fieldErrors.scaleSites ?? scaleSitesError ?? ''}
                      />
                      <div className="scaler-authorization-edit__scale-site-buttons">
                        <Button
                          kind="secondary"
                          className="scs__input-search-button"
                          onClick={onAddScaleSite}
                          disabled={!scaleSiteInput.trim()}
                        >
                          Add
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <ScaleSitesList
                scaleSites={scaleSites}
                letterExists={letterExists}
                onRemoveScaleSite={(scaleSiteIdNmbr) => {
                  onRemoveScaleSite(scaleSiteIdNmbr);
                  clearFieldError('scaleSites');
                }}
              />
            </RecordCard>
          ) : null}

          <AuthorizationConditionsSection
            asCard
            conditionClassCode="SCA"
            templateFilterField="SCA"
            conditions={conditions}
            setConditions={setConditions}
            disabled={letterExists}
            readOnly={letterExists}
            showControls={!letterExists}
            conditionLinkPath="/maintenance/conditions"
            searchConditions={API.scalerAuthorizations.searchActiveScaleAuthConditions}
            getTemplateConditions={API.scalerAuthorizations.getScaleAuthTemplateConditions}
          />
        </div>
      </fieldset>
    </Form>
  );
};

export default ScalerAuthorizationEditForm;
