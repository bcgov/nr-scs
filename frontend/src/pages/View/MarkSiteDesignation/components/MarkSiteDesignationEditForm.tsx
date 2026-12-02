import { RuleCancelled, Tag, Tree } from '@carbon/icons-react';
import { Form, InlineNotification, Select, SelectItem, TextArea, TextInput } from '@carbon/react';
import { type Dispatch, type FC, type ReactNode, type SetStateAction, useState } from 'react';

import Button from '@/components/core/Button';
import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import ScaleSitesSection, { type SelectedScaleSite } from '@/components/Form/ScaleSitesSection';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';
import type { MarkSiteDesignationDetail } from '@/services/markSiteDesignation.service';
import RecordCard from '@/components/core/RecordCard';
import { requiredLabel } from '@/utils/requiredLabel';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import TableRemoveButton from '@/components/Form/TableRemoveButton';
import TableResource from '@/components/Form/TableResource';
import { type TableHeaderType } from '@/components/Form/TableResource/types';
import ScaleSiteSearchModal from '@/components/Modal/ScaleSiteSearchModal';
import type { ScaleSiteSearchResult } from '@/services/scaleSites.service';
import { extractApiError } from '@/utils/extractApiError';
import { validateMarkSiteDesignationTextLengths } from '@/utils/markSiteDesignationLengths';
import { scrollToError } from '@/utils/scrollToError';

// The species add row and the species table are styled with the create screen.
import '@/pages/Create/MarkSiteDesignation/index.scss';

type SpeciesContentRow = {
  id: string;
  speciesCode: string;
  contentPercent: string;
};

type SpeciesContentDraft = {
  speciesCode: string;
  contentPercent: string;
};

type FieldSetter = Dispatch<SetStateAction<Record<string, string>>>;

const WHOLE_NUMBER_RE = /^-?\d+$/;
const NON_NEGATIVE_WHOLE_NUMBER_RE = /^\d+$/;

const formatSpeciesLabel = (option: StaticLov): string => option.description ?? option.code ?? '';

const toSpeciesRows = (detail: MarkSiteDesignationDetail): SpeciesContentRow[] =>
  (detail.speciesContent ?? []).map((s, i) => ({
    id: `species-${i}`,
    speciesCode: s.scaleSpeciesCode ?? '',
    contentPercent: s.contentPercent == null ? '' : String(s.contentPercent),
  }));

const toScaleSites = (detail: MarkSiteDesignationDetail): SelectedScaleSite[] =>
  (detail.scaleSites ?? [])
    .filter((s) => s.scaleSiteIdNmbr != null)
    .map((s) => ({
      scaleSiteIdNmbr: s.scaleSiteIdNmbr as string,
      siteName: s.siteName ?? null,
    }));

const toConditions = (detail: MarkSiteDesignationDetail): ScaleAuthCondition[] =>
  (detail.conditions ?? []).map((c) => ({
    scaleConditionClassCode: c.scaleConditionClassCode ?? null,
    scaleAuthConditionId: c.scaleAuthConditionId ?? null,
    scaleAuthConditionTitle: c.scaleAuthConditionTitle ?? null,
    scaleAuthConditionDesc: c.scaleAuthConditionDesc ?? null,
    ministryStandardInd: c.ministryStandardInd ?? null,
    sortOrderNo: c.sortOrderNo ?? null,
    effectiveDate: c.effectiveDate ?? null,
    expiryDate: c.expiryDate ?? null,
  }));

type EditFormState = {
  geographicLocation: string;
  population: string;
  effectiveDate: string;
  expiryDate: string;
  regDist: string;
  districtWideInd: '' | 'Y' | 'N';
  estimatedVolume: string;
  estimatedTruckLoads: string;
  timberDescription: string;
  transportationDateDesc: string;
  otherRequirements: string;
};

const detailToFormState = (detail: MarkSiteDesignationDetail): EditFormState => {
  const dwiRaw = detail.districtWideInd;
  let dwiVal: '' | 'Y' | 'N' = '';
  if (dwiRaw === 'Y') {
    dwiVal = 'Y';
  } else if (dwiRaw === 'N') {
    dwiVal = 'N';
  }
  return {
    geographicLocation: detail.geographicLocation ?? '',
    population: detail.population == null ? '' : String(detail.population),
    effectiveDate: detail.effectiveDate ?? '',
    expiryDate: detail.expiryDate ?? '',
    regDist: detail.orgUnitNo == null ? '' : String(detail.orgUnitNo),
    districtWideInd: dwiVal,
    estimatedVolume: detail.estimatedVolume == null ? '' : String(detail.estimatedVolume),
    estimatedTruckLoads: detail.estimatedTruckLoads == null ? '' : String(detail.estimatedTruckLoads),
    timberDescription: detail.timberDescription ?? '',
    transportationDateDesc: detail.transportationDateDesc ?? '',
    otherRequirements: detail.otherRequirements ?? '',
  };
};

const validateSave = (
  values: EditFormState,
  letterExists: boolean,
  scaleSiteCount: number,
): Record<string, string> => {
  const errors: Record<string, string> = {};

  if (!values.expiryDate.trim()) {
    errors.expiryDate = 'Expiry Date is required.';
  }

  // ERR-007 applies on both paths: once a letter exists the Effective Date is locked, but it still
  // bounds the Expiry Date, which stays editable.
  if (
    !errors.expiryDate &&
    values.effectiveDate &&
    values.expiryDate &&
    values.effectiveDate > values.expiryDate
  ) {
    errors.expiryDate = 'Expiry Date must be on or after Effective Date.';
  }

  if (letterExists) {
    return errors;
  }

  if (!values.effectiveDate.trim()) {
    errors.effectiveDate = 'Effective Date is required.';
  }
  if (!values.regDist.trim()) {
    errors.regDist = 'Reg / Dist is required.';
  }
  if (values.districtWideInd !== 'Y' && values.districtWideInd !== 'N') {
    errors.districtWideInd = 'District Wide is required.';
  }
  if (values.districtWideInd === 'N' && scaleSiteCount === 0) {
    errors.scaleSites = 'At least one Scale Site is required when District Wide is No.';
  }
  if (values.estimatedVolume.trim() && !WHOLE_NUMBER_RE.test(values.estimatedVolume.trim())) {
    errors.estimatedVolume = 'Est. Volume must be an integer.';
  }
  if (values.estimatedTruckLoads.trim() && !WHOLE_NUMBER_RE.test(values.estimatedTruckLoads.trim())) {
    errors.estimatedTruckLoads = 'Est. Truck Loads must be an integer.';
  }

  // Column lengths (ERR-019..ERR-022). Below the `letterExists` return above on purpose: a letter
  // disables every free-text field, so an over-length value cannot be entered on that path.
  Object.assign(errors, validateMarkSiteDesignationTextLengths(values));

  return errors;
};

// ---- Sub-sections --------------------------------------------------------

const SpeciesContentSection: FC<{
  speciesRows: SpeciesContentRow[];
  setSpeciesRows: Dispatch<SetStateAction<SpeciesContentRow[]>>;
  speciesOptions: StaticLov[];
  speciesDraft: SpeciesContentDraft;
  setSpeciesDraft: Dispatch<SetStateAction<SpeciesContentDraft>>;
  fieldErrors: Record<string, string>;
  setFieldErrors: FieldSetter;
  clearFieldError: (key: string) => void;
  disabled: boolean;
}> = ({
  speciesRows,
  setSpeciesRows,
  speciesOptions,
  speciesDraft,
  setSpeciesDraft,
  fieldErrors,
  setFieldErrors,
  clearFieldError,
  disabled,
}) => {
  const selectedCodes = new Set(speciesRows.map((row) => row.speciesCode).filter(Boolean));
  const speciesLabelByCode = new Map(
    speciesOptions.map((option) => [String(option.code ?? ''), formatSpeciesLabel(option)]),
  );

  const addSpeciesRow = () => {
    const nextErrors: Record<string, string> = {};
    const speciesCode = speciesDraft.speciesCode.trim();
    const contentPercent = speciesDraft.contentPercent.trim();

    if (!speciesCode) {
      nextErrors.speciesCode = 'Species is required.';
    }
    if (!contentPercent) {
      nextErrors.contentPercent = 'Content is required.';
    } else if (!NON_NEGATIVE_WHOLE_NUMBER_RE.test(contentPercent)) {
      nextErrors.contentPercent = 'Content must be an integer.';
    }
    if (speciesCode && selectedCodes.has(speciesCode)) {
      nextErrors.speciesCode = 'Species has already been added.';
    }
    if (speciesCode && !speciesOptions.some((o) => String(o.code ?? '') === speciesCode)) {
      nextErrors.speciesCode = 'Select a valid species.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
      return;
    }

    setSpeciesRows((prev) => [
      ...prev,
      { id: `species-${Date.now()}-${prev.length}`, speciesCode, contentPercent },
    ]);
    setSpeciesDraft({ speciesCode: '', contentPercent: '' });
    clearFieldError('speciesCode');
    clearFieldError('contentPercent');
  };

  return (
    <RecordCard title="Species Content" icon={Tree} testId="msd-species-content">
      {disabled ? null : (
        <div className="criteria-grid">
          <div className="criteria-grid__wide">
            <div className="mark-site-designation-create__species-input-row">
              <div className="mark-site-designation-create__species-input-field mark-site-designation-create__species-input-field--species">
                <Select
                  id="species-input"
                  value={speciesDraft.speciesCode}
                  onChange={(e) => {
                    setSpeciesDraft((prev) => ({ ...prev, speciesCode: e.target.value }));
                    clearFieldError('speciesCode');
                  }}
                  labelText="Species"
                  invalid={Boolean(fieldErrors.speciesCode)}
                  invalidText={fieldErrors.speciesCode}
                >
                  <SelectItem value="" text="" />
                  {speciesOptions
                    .filter((o) => !selectedCodes.has(String(o.code ?? '')))
                    .map((o) => (
                      <SelectItem
                        key={String(o.code ?? '')}
                        value={String(o.code ?? '')}
                        text={formatSpeciesLabel(o)}
                      />
                    ))}
                </Select>
              </div>
              <div className="mark-site-designation-create__species-input-field mark-site-designation-create__species-input-field--content">
                <TextInput
                  id="species-content-input"
                  value={speciesDraft.contentPercent}
                  onChange={(e) => {
                    setSpeciesDraft((prev) => ({ ...prev, contentPercent: e.target.value }));
                    clearFieldError('contentPercent');
                  }}
                  labelText="Content"
                  maxLength={3}
                  invalid={Boolean(fieldErrors.contentPercent)}
                  invalidText={fieldErrors.contentPercent}
                />
              </div>
              <span
                style={{
                  alignSelf: 'flex-end',
                  paddingBottom: '0.65rem',
                  paddingLeft: '0.25rem',
                  paddingRight: '0.25rem',
                }}
              >
                %
              </span>
              <div className="mark-site-designation-create__species-input-field mark-site-designation-create__species-input-field--add">
                <Button kind="secondary" className="scs__input-search-button" onClick={addSpeciesRow}>
                  Add
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      {speciesRows.length > 0 ? (
        <div className="record-card__table-scroll mark-site-designation-create__table">
          <TableResource
            headers={
              [
                {
                  key: 'speciesCode',
                  header: 'Species',
                  selected: true,
                  renderAs: (_value: unknown, row: SpeciesContentRow) =>
                    speciesLabelByCode.get(row.speciesCode) ?? row.speciesCode,
                },
                {
                  key: 'contentPercent',
                  header: 'Content',
                  selected: true,
                  renderAs: (value: unknown) => (value != null ? `${value as number}%` : ''),
                },
                ...(!disabled
                  ? [
                      {
                        key: 'remove' as keyof SpeciesContentRow,
                        header: '\u00A0',
                        selected: true,
                        renderAs: (_value: unknown, row: SpeciesContentRow) => (
                          <div style={{ textAlign: 'right' }}>
                            <TableRemoveButton
                              onClick={() => setSpeciesRows((prev) => prev.filter((r) => r.id !== row.id))}
                            />
                          </div>
                        ),
                      } as TableHeaderType<SpeciesContentRow>,
                    ]
                  : []),
              ] as TableHeaderType<SpeciesContentRow>[]
            }
            content={{
              content: speciesRows,
              page: {
                size: Math.max(1, speciesRows.length),
                number: 0,
                totalElements: speciesRows.length,
                totalPages: 1,
              },
            }}
            loading={false}
            error={false}
          />
        </div>
      ) : disabled ? (
        <p className="record-card__empty">No species content recorded.</p>
      ) : null}
    </RecordCard>
  );
};

// ---- Main component -------------------------------------------------------

/**
 * Hydrate the Exceptions multi-select from the saved exempt mark method codes by resolving each code to
 * its LOV item, so the control shows the current selections on open. The LOV is date-filtered
 * server-side, so a saved code whose row has since expired (or an empty/failed LOV response) won't be
 * found — fall back to a synthetic { code, description: code } item for any unresolved code so it stays
 * selected and round-trips through save instead of being silently dropped (which would delete the
 * association on update). The synthetic items are added to the options too, so they render as checked
 * entries in the dropdown alongside the current LOV rows.
 */
const toExceptionSelection = (
  detail: MarkSiteDesignationDetail,
  exemptionsLov: StaticLov[],
): { options: StaticLov[]; selected: StaticLov[] } => {
  const savedExceptionCodes = (detail.exceptions ?? []).map((code) => String(code));
  const exemptionByCode = new Map(exemptionsLov.map((option) => [String(option.code ?? ''), option]));
  const selected = savedExceptionCodes.map(
    (code) => exemptionByCode.get(code) ?? { code, description: code },
  );
  const unresolvedOptions = selected.filter((item) => !exemptionByCode.has(String(item.code ?? '')));
  return { options: [...exemptionsLov, ...unresolvedOptions], selected };
};

type Props = {
  /** The record as loaded by the view page; the form is seeded from it each time it opens. */
  record: MarkSiteDesignationDetail;
  /** The SCALE_SPECIES_CODE LOV the view page loaded. */
  speciesOptions: StaticLov[];
  /** The EXEMPT_MARK_METHOD_CODE LOV the view page loaded. */
  exemptionOptions: StaticLov[];
  /** The first card's header actions (the record's Who Did It), kept while the card is edited. */
  authorizationAction?: ReactNode;
  /** Back to the record's values; what was typed is dropped. */
  onCancel: () => void;
  /** After a successful save: back to the record's values, reloaded. */
  onSaved: () => void;
};

/**
 * The Mark Site Designation's edit in place (UC-MSD-002), as nr-cbr edits a record: "Edit MSD
 * Authorization" turns every card of the record into its inputs together, because the record saves in
 * one PUT, with one Cancel / Save changes under the last card. Cancel drops what was typed; opening the
 * editor again re-seeds it from the record.
 */
const MarkSiteDesignationEditForm: FC<Props> = ({
  record,
  speciesOptions,
  exemptionOptions: exemptionLov,
  authorizationAction,
  onCancel,
  onSaved,
}) => {
  const { userToken } = useAuth();

  const authorizationId = Number(record.haulingMarkAuthorizationId);

  // Read-only display fields from detail
  const msdNumber = String(record.haulingMarkAuthorizationId ?? '');
  const timberMark = record.timberMark ?? '';
  const markHolderClient = record.markHolderClient ?? '';
  const markHolderLoc = record.markHolderLoc ?? '';
  const markHolderName = record.markHolderName ?? '';
  const markStatus = record.markStatus ?? '';

  // Editable form state, seeded from the record each time the editor opens.
  const [values, setValues] = useState<EditFormState>(() => detailToFormState(record));

  // Associations
  const [scaleSites, setScaleSites] = useState<SelectedScaleSite[]>(() => toScaleSites(record));
  const [scaleSiteInput, setScaleSiteInput] = useState('');
  const [scaleSiteModalOpen, setScaleSiteModalOpen] = useState(false);
  const [isAddingScaleSite, setIsAddingScaleSite] = useState(false);

  const [speciesRows, setSpeciesRows] = useState<SpeciesContentRow[]>(() => toSpeciesRows(record));
  const [speciesDraft, setSpeciesDraft] = useState<SpeciesContentDraft>({
    speciesCode: '',
    contentPercent: '',
  });

  const [initialExceptions] = useState(() => toExceptionSelection(record, exemptionLov));
  const exemptionOptions = initialExceptions.options;
  const [selectedExceptions, setSelectedExceptions] = useState<StaticLov[]>(initialExceptions.selected);

  const [conditions, setConditions] = useState<ScaleAuthCondition[]>(() => toConditions(record));

  // Form status
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const letterExists = Boolean(record.letterExists);

  const set = (field: keyof EditFormState) => (value: string) =>
    setValues((prev) => ({ ...prev, [field]: value }));

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!Object.hasOwn(prev, key)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const showError = (key: string) => submitAttempted && Boolean(fieldErrors[key]);

  const onAddScaleSite = () => {
    const trimmed = scaleSiteInput.trim();
    if (!trimmed) {
      setFieldErrors((prev) => ({ ...prev, scaleSites: 'Site # is required.' }));
      return;
    }
    void (async () => {
      try {
        setIsAddingScaleSite(true);
        const token = await userToken();
        const matches = await API.scaleSites.searchScaleSites({ scaleSiteIdNmbr: trimmed }, token);
        const found = matches?.[0];
        if (
          !found?.scaleSiteIdNmbr ||
          String(found.scaleSiteIdNmbr).toUpperCase() !== trimmed.toUpperCase()
        ) {
          setFieldErrors((prev) => ({ ...prev, scaleSites: `Site ${trimmed} was not found.` }));
          return;
        }
        // A site already in the list is REJECTED with the legacy message rather than silently dropped.
        // The old silent de-dup returned `prev` and then fell through to clear the input and the error,
        // so the screen looked exactly like a successful add while nothing had been added.
        if (scaleSites.some((s) => s.scaleSiteIdNmbr === String(found.scaleSiteIdNmbr))) {
          setFieldErrors((prev) => ({
            ...prev,
            scaleSites: `The Scale Site ${found.scaleSiteIdNmbr} has already been added.`,
          }));
          return;
        }
        setScaleSites((prev) => [
          ...prev,
          { scaleSiteIdNmbr: String(found.scaleSiteIdNmbr), siteName: found.siteName ?? null },
        ]);
        setScaleSiteInput('');
        clearFieldError('scaleSites');
      } catch (e) {
        setFieldErrors((prev) => ({ ...prev, scaleSites: extractApiError(e, 'Could not add scale site.') }));
      } finally {
        setIsAddingScaleSite(false);
      }
    })();
  };

  const onSaveRecord = () => {
    setSubmitAttempted(true);
    const errors = validateSave(values, letterExists, scaleSites.length);
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) {
      scrollToError();
      return;
    }

    void (async () => {
      try {
        setIsSubmitting(true);
        const token = await userToken();
        await API.markSiteDesignation.updateMarkSiteDesignation(
          authorizationId,
          {
            geographicLocation: values.geographicLocation.trim() || null,
            population: values.population.trim() || null,
            effectiveDate: values.effectiveDate || null,
            expiryDate: values.expiryDate,
            orgUnitNo: values.regDist.trim() ? Number(values.regDist) : null,
            districtWideInd:
              values.districtWideInd === 'Y' || values.districtWideInd === 'N'
                ? values.districtWideInd
                : null,
            estimatedVolume: values.estimatedVolume.trim() ? Number(values.estimatedVolume) : null,
            estimatedTruckLoads: values.estimatedTruckLoads.trim()
              ? Number(values.estimatedTruckLoads)
              : null,
            timberDescription: values.timberDescription.trim() || null,
            transportationDateDesc: values.transportationDateDesc.trim() || null,
            otherRequirements: values.otherRequirements.trim() || null,
            scaleSites: scaleSites.map((s) => String(s.scaleSiteIdNmbr ?? '').trim()).filter(Boolean),
            speciesContent: speciesRows
              .map((row) => ({
                scaleSpeciesCode: row.speciesCode.trim() || null,
                contentPercent: row.contentPercent.trim() ? Number(row.contentPercent) : null,
              }))
              .filter((row) => row.scaleSpeciesCode),
            conditions: conditions
              .filter((c) => String(c.ministryStandardInd ?? '').toUpperCase() !== 'Y')
              .map((c) => ({
                scaleConditionClassCode: String(c.scaleConditionClassCode ?? '').trim() || null,
                scaleAuthConditionId: c.scaleAuthConditionId ?? null,
              }))
              .filter((c) => c.scaleConditionClassCode && c.scaleAuthConditionId),
            exceptions: selectedExceptions.map((e) => String(e.code ?? '').trim()).filter(Boolean),
          },
          token,
        );
        setIsSubmitting(false);
        onSaved();
      } catch (e: unknown) {
        setFormError(extractApiError(e, 'Could not update mark site designation.'));
        setIsSubmitting(false);
      }
    })();
  };

  const locked = letterExists;
  const markHolderClientLoc = markHolderClient || markHolderLoc ? `${markHolderClient}/${markHolderLoc}` : '';

  return (
    // nr-cbr's edit in place: every card of the record turned into its inputs where the values stood,
    // then the form's actions small at the right under the last card.
    <>
      <Form
        onSubmit={(e) => e.preventDefault()}
        className="record-edit mark-site-designation-edit-form"
        data-testid="msd-edit-form"
      >
        {submitAttempted && (formError || Object.keys(fieldErrors).length > 0) ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Please fix the errors below."
            subtitle={formError ?? 'Some required fields are missing.'}
          />
        ) : null}

        {locked ? (
          <InlineNotification
            kind="info"
            lowContrast
            title="Letter issued"
            subtitle="A letter has been issued for this authorization. Only the Expiry Date may be changed."
          />
        ) : null}

        <RecordCard
          title="MSD Authorization"
          icon={Tag}
          testId="msd-authorization"
          action={authorizationAction}
        >
          <div className="criteria-grid">
            <div>
              <TextInput id="msd-number" labelText="MSD #" value={msdNumber} readOnly />
            </div>
            <div>
              <TextInput id="timber-mark" labelText="Timber Mark" value={timberMark} readOnly />
            </div>
            <div>
              <TextInput
                id="mark-holder-client-loc"
                labelText="Mark Holder (Client / Loc)"
                value={markHolderClientLoc}
                readOnly
              />
            </div>
            <div>
              <TextInput id="mark-holder-name" labelText="Mark Holder Name" value={markHolderName} readOnly />
            </div>
            <div>
              <TextInput id="mark-status" labelText="Mark Status" value={markStatus} readOnly />
            </div>
            <div>
              <DateInput
                id="effective-date"
                value={values.effectiveDate}
                onChange={set('effectiveDate')}
                placeholder="YYYY-MM-DD"
                ariaLabel="Effective Date"
                labelText={requiredLabel('Effective Date', 'scs__required')}
                hideLabel={false}
                disabled={locked}
                invalid={showError('effectiveDate')}
                invalidText={fieldErrors.effectiveDate}
              />
            </div>
            <div>
              <DateInput
                id="expiry-date"
                value={values.expiryDate}
                onChange={set('expiryDate')}
                placeholder="YYYY-MM-DD"
                ariaLabel="Expiry Date"
                labelText={requiredLabel('Expiry Date', 'scs__required')}
                hideLabel={false}
                invalid={showError('expiryDate')}
                invalidText={fieldErrors.expiryDate}
              />
            </div>
            <div>
              <DistrictSelect
                value={values.regDist}
                onChange={set('regDist')}
                hideLabel={false}
                labelText={requiredLabel('Reg / Dist', 'scs__required')}
                disabled={locked}
                invalid={showError('regDist')}
                invalidText={fieldErrors.regDist}
              />
            </div>
            <div>
              <Select
                id="district-wide"
                value={values.districtWideInd}
                onChange={(e) => {
                  set('districtWideInd')(e.target.value);
                  if (e.target.value === 'Y') {
                    setScaleSites([]);
                    clearFieldError('scaleSites');
                  }
                }}
                labelText={requiredLabel('District Wide?', 'scs__required')}
                disabled={locked}
                invalid={showError('districtWideInd')}
                invalidText={fieldErrors.districtWideInd}
              >
                <SelectItem value="" text="" />
                <SelectItem value="Y" text="Yes" />
                <SelectItem value="N" text="No" />
              </Select>
            </div>
            <div>
              <TextInput
                id="population"
                labelText="Population"
                value={values.population}
                onChange={(e) => set('population')(e.target.value)}
                disabled={locked}
                maxLength={4}
              />
            </div>
            <div>
              <TextInput
                id="estimated-volume"
                labelText="Est. Volume"
                value={values.estimatedVolume}
                onChange={(e) => set('estimatedVolume')(e.target.value)}
                disabled={locked}
                maxLength={6}
                invalid={showError('estimatedVolume')}
                invalidText={fieldErrors.estimatedVolume}
              />
            </div>
            <div>
              <TextInput
                id="estimated-truck-loads"
                labelText="Est. Truck Loads"
                value={values.estimatedTruckLoads}
                onChange={(e) => set('estimatedTruckLoads')(e.target.value)}
                disabled={locked}
                maxLength={6}
                invalid={showError('estimatedTruckLoads')}
                invalidText={fieldErrors.estimatedTruckLoads}
              />
            </div>
            <div className="criteria-grid__wide">
              <TextArea
                id="geographic-location"
                labelText="Geographic Location"
                value={values.geographicLocation}
                onChange={(e) => set('geographicLocation')(e.target.value)}
                disabled={locked}
                rows={4}
                invalid={showError('geographicLocation')}
                invalidText={fieldErrors.geographicLocation}
              />
            </div>
            <div className="criteria-grid__wide">
              <TextArea
                id="timber-description"
                labelText="Timber Description"
                value={values.timberDescription}
                onChange={(e) => set('timberDescription')(e.target.value)}
                disabled={locked}
                rows={4}
                invalid={showError('timberDescription')}
                invalidText={fieldErrors.timberDescription}
              />
            </div>
            <div className="criteria-grid__wide">
              <TextArea
                id="transportation-date-desc"
                labelText="Transportation Date Desc"
                value={values.transportationDateDesc}
                onChange={(e) => set('transportationDateDesc')(e.target.value)}
                disabled={locked}
                rows={4}
                invalid={showError('transportationDateDesc')}
                invalidText={fieldErrors.transportationDateDesc}
              />
            </div>
            <div className="criteria-grid__wide">
              <TextArea
                id="other-requirements"
                labelText="Other Requirements"
                value={values.otherRequirements}
                onChange={(e) => set('otherRequirements')(e.target.value)}
                disabled={locked}
                rows={4}
                invalid={showError('otherRequirements')}
                invalidText={fieldErrors.otherRequirements}
              />
            </div>
          </div>
        </RecordCard>

        <ScaleSitesSection
          asCard
          districtWideInd={values.districtWideInd}
          scaleSiteInput={scaleSiteInput}
          scaleSites={scaleSites}
          onScaleSiteInputChange={setScaleSiteInput}
          onAddScaleSite={onAddScaleSite}
          onOpenSearch={() => setScaleSiteModalOpen(true)}
          onRemoveScaleSite={(id) => setScaleSites((prev) => prev.filter((s) => s.scaleSiteIdNmbr !== id))}
          isAddingScaleSite={isAddingScaleSite}
          addDisabled={locked || isAddingScaleSite}
          searchDisabled={locked || isAddingScaleSite}
          labelText="Site #"
          // NOT submit-gated (unlike the record-level fields below/above, which use showError). The
          // Add button raises its errors at add time, so gating them behind submitAttempted hid them
          // until a save — and validateSave then overwrote fieldErrors, clearing them unseen. That was
          // UC-MSD-002 Divergence #2; QA's ticket is the decision to surface them at add time.
          invalid={Boolean(fieldErrors.scaleSites)}
          invalidText={fieldErrors.scaleSites}
        />

        <SpeciesContentSection
          speciesRows={speciesRows}
          setSpeciesRows={setSpeciesRows}
          speciesOptions={speciesOptions}
          speciesDraft={speciesDraft}
          setSpeciesDraft={setSpeciesDraft}
          fieldErrors={fieldErrors}
          setFieldErrors={setFieldErrors}
          clearFieldError={clearFieldError}
          disabled={locked}
        />

        <RecordCard title="Exemptions" icon={RuleCancelled} testId="msd-exemptions">
          <div className="criteria-grid">
            <div className="criteria-grid__wide">
              <ActiveMultiSelect<StaticLov>
                id="exceptions"
                items={exemptionOptions}
                itemToString={(item) => (item?.description ? String(item.description) : '')}
                titleText="Exemptions"
                selectedItems={selectedExceptions}
                onChange={(event) => setSelectedExceptions(event.selectedItems ?? [])}
                disabled={locked}
              />
            </div>
          </div>
        </RecordCard>

        <AuthorizationConditionsSection
          asCard
          conditionClassCode="MSD"
          templateFilterField="MSD"
          conditions={conditions}
          setConditions={setConditions}
          // MSD has its own legacy duplicate wording (`errors.dup_condition`), which names the record
          // type and takes no id — not the `scaleSiteAuthorization.duplicateCondition` default.
          duplicateConditionMessage={() => 'Condition already exists for Mark Site Designation.'}
          disabled={locked || isSubmitting}
          loadDefaults={false}
          conditionLinkPath="/maintenance/conditions"
          searchConditions={API.scalerAuthorizations.searchActiveScaleAuthConditions}
          getTemplateConditions={API.scalerAuthorizations.getScaleAuthTemplateConditions}
        />

        <div className="record-edit__actions">
          <Button kind="tertiary" size="sm" noIcon onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button kind="primary" size="sm" noIcon onClick={onSaveRecord} disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </Form>

      <ScaleSiteSearchModal
        open={scaleSiteModalOpen}
        onRequestClose={() => setScaleSiteModalOpen(false)}
        onScaleSiteSelect={(site: ScaleSiteSearchResult) => {
          if (!site?.scaleSiteIdNmbr) {
            return;
          }
          setScaleSiteInput(String(site.scaleSiteIdNmbr));
          setScaleSiteModalOpen(false);
          clearFieldError('scaleSites');
        }}
      />
    </>
  );
};

export default MarkSiteDesignationEditForm;
