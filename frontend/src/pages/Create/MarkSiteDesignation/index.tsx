import { Add, Edit, RuleCancelled, Save, Tag, Tree } from '@carbon/icons-react';
import { Column, Form, FormLabel, Grid, InlineNotification, TextArea, TextInput } from '@carbon/react';
import {
  type ChangeEvent,
  type Dispatch,
  type FC,
  type FocusEvent,
  type SetStateAction,
  useEffect,
  useMemo,
  useState,
} from 'react';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import RecordCard from '@/components/core/RecordCard';
import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import FormSelect from '@/components/core/FormSelect';
import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import ScaleSitesSection, { type SelectedScaleSite } from '@/components/Form/ScaleSitesSection';
import TableRemoveButton from '@/components/Form/TableRemoveButton';
import TableResource from '@/components/Form/TableResource';
import { type TableHeaderType } from '@/components/Form/TableResource/types';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import {
  DISTRICT_WIDE_OPTIONS,
  MARK_SITE_DESIGNATION_SERVER_FIELDS,
  regDistFieldError,
  resolveServerFieldErrors,
} from '@/pages/authorizations/authorizationValidation';
import { useCreatePageExit } from '@/pages/authorizations/useCreatePageExit';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';
import type { ScaleSiteSearchResult } from '@/services/scaleSites.service';
import { detached } from '@/utils/detached';
import { extractApiError } from '@/utils/extractApiError';
import {
  type MarkSiteDesignationTextValues,
  validateMarkSiteDesignationTextLengths,
} from '@/utils/markSiteDesignationLengths';
import { requiredLabel } from '@/utils/requiredLabel';
import type { SelectOption } from '@/utils/selectOptions';
import { scrollToError } from '@/utils/scrollToError';

import './index.scss';

type SpeciesContentRow = {
  id: string;
  speciesCode: string;
  contentPercent: string;
};

type SpeciesContentDraft = {
  speciesCode: string;
  contentPercent: string;
};

type MarkSiteBasicValues = {
  timberMark: string;
  effectiveDate: string;
  expiryDate: string;
  regDist: string;
  districtWideInd: DistrictWideIndicator;
};

type DistrictWideIndicator = '' | 'Y' | 'N';

type MarkSiteSaveValues = MarkSiteBasicValues & {
  geographicLocation: string;
  population: string;
  estimatedVolume: string;
  estimatedTruckLoads: string;
  timberDescription: string;
  transportationDateDesc: string;
  otherRequirements: string;
};

type MarkSiteFieldSetter = Dispatch<SetStateAction<Record<string, string>>>;

/**
 * A blur handler for a cell holding more than one control (an input and its button): reports the
 * field left only when focus moves out of the cell, not from the input to its button.
 */
const onLeavingCell = (leave: () => void) => (event: FocusEvent<HTMLDivElement>) => {
  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
    leave();
  }
};

type TimberMarkLookupDeps = {
  timberMark: string;
  userToken: () => Promise<string | undefined>;
  setMarkHolderClient: Dispatch<SetStateAction<string>>;
  setMarkHolderLoc: Dispatch<SetStateAction<string>>;
  setMarkHolderName: Dispatch<SetStateAction<string>>;
  setMarkStatus: Dispatch<SetStateAction<string>>;
  setFormError: Dispatch<SetStateAction<string | null>>;
  setLookingUp: Dispatch<SetStateAction<boolean>>;
  setFieldErrors: MarkSiteFieldSetter;
};

type PageLookupDeps = {
  userToken: () => Promise<string | undefined>;
  setSpeciesOptions: Dispatch<SetStateAction<StaticLov[]>>;
  setExemptionOptions: Dispatch<SetStateAction<StaticLov[]>>;
};

type ScaleSiteAddDeps = {
  scaleSiteInput: string;
  /** Current list, needed to reject a site that is already on it (the updater cannot raise the error). */
  scaleSites: SelectedScaleSite[];
  userToken: () => Promise<string | undefined>;
  setScaleSites: Dispatch<SetStateAction<SelectedScaleSite[]>>;
  setScaleSiteInput: Dispatch<SetStateAction<string>>;
  setFieldErrors: MarkSiteFieldSetter;
  clearFieldError: (key: string) => void;
  setAdding: Dispatch<SetStateAction<boolean>>;
};

type SaveMarkSiteDeps = {
  values: MarkSiteSaveValues;
  scaleSites: SelectedScaleSite[];
  speciesRows: SpeciesContentRow[];
  conditions: ScaleAuthCondition[];
  exceptions: StaticLov[];
  userToken: () => Promise<string | undefined>;
  navigate: (path: string) => void;
  setSubmitting: Dispatch<SetStateAction<boolean>>;
  setFormError: Dispatch<SetStateAction<string | null>>;
  setFieldErrors: MarkSiteFieldSetter;
};

const validateMarkSiteBasics = (
  { timberMark, effectiveDate, expiryDate, regDist, districtWideInd }: MarkSiteBasicValues,
  /** The current districts once loaded; undefined skips the currency check (the server still runs it). */
  currentDistricts?: readonly SelectOption[],
) => {
  const nextErrors: Record<string, string> = {};
  const required = (key: string, ok: boolean, message: string) => {
    if (!ok) {
      nextErrors[key] = message;
    }
  };

  required('timberMark', timberMark.trim().length > 0, 'Timber Mark is required.');
  required('effectiveDate', effectiveDate.trim().length > 0, 'Effective Date is required.');
  required('expiryDate', expiryDate.trim().length > 0, 'Expiry Date is required.');
  const regDistError = regDistFieldError(regDist, currentDistricts);
  if (regDistError) {
    nextErrors.regDist = regDistError;
  }
  required('districtWideInd', districtWideInd === 'Y' || districtWideInd === 'N', 'District Wide is required.');

  if (effectiveDate && expiryDate && effectiveDate > expiryDate) {
    nextErrors.expiryDate = 'Expiry Date must be on or after Effective Date.';
  }

  return { ok: Object.keys(nextErrors).length === 0, nextErrors, formError: null as string | null };
};

const WHOLE_NUMBER_RE = /^-?\d+$/;
const NON_NEGATIVE_WHOLE_NUMBER_RE = /^\d+$/;

/** Format rules for the optional fields of the MSD Authorization section, checked on Save. */
const validateMarkSiteOptionalFields = (
  estimatedVolume: string,
  estimatedTruckLoads: string,
  textValues: MarkSiteDesignationTextValues,
): Record<string, string> => {
  const errors: Record<string, string> = validateMarkSiteDesignationTextLengths(textValues);

  if (estimatedVolume.trim() && !WHOLE_NUMBER_RE.test(estimatedVolume.trim())) {
    errors.estimatedVolume = 'Est. Volume must be an integer.';
  }
  if (estimatedTruckLoads.trim() && !WHOLE_NUMBER_RE.test(estimatedTruckLoads.trim())) {
    errors.estimatedTruckLoads = 'Est. Truck Loads must be an integer.';
  }

  return errors;
};

const validateMarkSiteSave = (
  values: MarkSiteBasicValues,
  scaleSiteCount: number,
  estimatedVolume: string,
  estimatedTruckLoads: string,
  textValues: MarkSiteDesignationTextValues,
  currentDistricts?: readonly SelectOption[],
) => {
  const result = validateMarkSiteBasics(values, currentDistricts);
  const nextErrors = {
    ...result.nextErrors,
    ...validateMarkSiteOptionalFields(estimatedVolume, estimatedTruckLoads, textValues),
  };

  if (values.districtWideInd === 'N' && scaleSiteCount === 0) {
    nextErrors.scaleSites = 'At least one Scale Site is required when District Wide is No.';
  }

  return { ok: Object.keys(nextErrors).length === 0, nextErrors, formError: null as string | null };
};

/** The Species Content and Exemptions choices, loaded with the page. */
const loadMarkSiteLookups = async ({
  userToken,
  setSpeciesOptions,
  setExemptionOptions,
}: PageLookupDeps) => {
  try {
    const token = await userToken();
    const [speciesLov, exemptionsLov] = await Promise.all([
      API.lov.getStaticLov({ tableKey: 'SCALE_SPECIES_CODE' }, token),
      API.lov.getStaticLov({ tableKey: 'EXEMPT_MARK_METHOD_CODE' }, token),
    ]);
    setSpeciesOptions(speciesLov ?? []);
    setExemptionOptions(exemptionsLov ?? []);
  } catch {
    setSpeciesOptions([]);
    setExemptionOptions([]);
  }
};

const lookupTimberMarkHolder = async ({
  timberMark,
  userToken,
  setMarkHolderClient,
  setMarkHolderLoc,
  setMarkHolderName,
  setMarkStatus,
  setFormError,
  setLookingUp,
  setFieldErrors,
}: TimberMarkLookupDeps) => {
  if (timberMark.trim().length === 0) {
    setFormError(null);
    setFieldErrors((prev) => ({ ...prev, timberMark: 'Timber Mark is required.' }));
    return;
  }

  try {
    setLookingUp(true);
    const token = await userToken();
    const lookup = await API.markSiteDesignation.getMarkSiteDesignationTimberMarkLookup(timberMark.trim(), token);
    setMarkHolderClient(lookup.markHolderClient ?? '');
    setMarkHolderLoc(lookup.markHolderLoc ?? '');
    setMarkHolderName(lookup.markHolderName ?? '');
    setMarkStatus(lookup.markStatus ?? '');
    setFormError(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.timberMark;
      return next;
    });
  } catch (error) {
    setMarkHolderClient('');
    setMarkHolderLoc('');
    setMarkHolderName('');
    setMarkStatus('');
    setFormError(extractApiError(error, 'Could not resolve timber mark.'));
  } finally {
    setLookingUp(false);
  }
};

const addScaleSiteById = async ({
  scaleSiteInput,
  scaleSites,
  userToken,
  setScaleSites,
  setScaleSiteInput,
  setFieldErrors,
  clearFieldError,
  setAdding,
}: ScaleSiteAddDeps) => {
  const trimmed = scaleSiteInput.trim();
  if (!trimmed) {
    setFieldErrors((prev) => ({ ...prev, scaleSites: 'Site # is required.' }));
    return;
  }

  try {
    setAdding(true);
    const token = await userToken();
    const matches = await API.scaleSites.searchScaleSites({ scaleSiteIdNmbr: trimmed }, token);
    const found = matches?.[0];

    if (!found?.scaleSiteIdNmbr || String(found.scaleSiteIdNmbr).toUpperCase() !== trimmed.toUpperCase()) {
      setFieldErrors((prev) => ({ ...prev, scaleSites: `Site ${trimmed} was not found.` }));
      return;
    }

    // Rejected, not silently de-duplicated — same defect and same legacy message as the edit screen.
    // QA reported this against edit only, but create carried the identical silent no-op.
    if (scaleSites.some((site) => site.scaleSiteIdNmbr === String(found.scaleSiteIdNmbr))) {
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
  } catch (error) {
    setFieldErrors((prev) => ({ ...prev, scaleSites: extractApiError(error, 'Could not add scale site.') }));
  } finally {
    setAdding(false);
  }
};

const saveMarkSiteDesignation = async ({
  values,
  scaleSites,
  speciesRows,
  conditions,
  exceptions,
  userToken,
  navigate,
  setSubmitting,
  setFormError,
  setFieldErrors,
}: SaveMarkSiteDeps) => {
  try {
    setSubmitting(true);
    const token = await userToken();
    const created = await API.markSiteDesignation.createMarkSiteDesignation(
      {
        timberMark: values.timberMark.trim(),
        geographicLocation: values.geographicLocation.trim() || null,
        population: values.population.trim() || null,
        effectiveDate: values.effectiveDate,
        expiryDate: values.expiryDate,
        orgUnitNo: Number(values.regDist),
        districtWideInd: values.districtWideInd === 'Y' ? 'Y' : 'N',
        estimatedVolume: values.estimatedVolume.trim() ? Number(values.estimatedVolume) : null,
        estimatedTruckLoads: values.estimatedTruckLoads.trim() ? Number(values.estimatedTruckLoads) : null,
        timberDescription: values.timberDescription.trim() || null,
        transportationDateDesc: values.transportationDateDesc.trim() || null,
        otherRequirements: values.otherRequirements.trim() || null,
        scaleSites: scaleSites.map((site) => String(site.scaleSiteIdNmbr ?? '').trim()).filter(Boolean),
        speciesContent: speciesRows
          .map((row) => ({
            scaleSpeciesCode: row.speciesCode.trim() || null,
            contentPercent: row.contentPercent.trim() ? Number(row.contentPercent.trim()) : null,
          }))
          .filter((row) => row.scaleSpeciesCode),
        conditions: conditions
          .map((condition) => ({
            scaleConditionClassCode: String(condition.scaleConditionClassCode ?? '').trim() || null,
            scaleAuthConditionId: condition.scaleAuthConditionId ?? null,
          }))
          .filter((condition) => condition.scaleConditionClassCode && condition.scaleAuthConditionId),
        exceptions: exceptions.map((e) => String(e.code ?? '').trim()).filter(Boolean),
      },
      token,
    );

    if (created.haulingMarkAuthorizationId) {
      navigate(`/mark-site-designations/view?haulingMarkAuthorizationId=${encodeURIComponent(String(created.haulingMarkAuthorizationId))}`);
      return;
    }

    setFormError('Mark Site Designation was created, but no identifier was returned.');
  } catch (error) {
    const resolved = resolveServerFieldErrors(
      error,
      'Could not create mark site designation.',
      MARK_SITE_DESIGNATION_SERVER_FIELDS,
    );
    setFieldErrors(resolved.fieldErrors);
    setFormError(resolved.formError);
  } finally {
    setSubmitting(false);
  }
};

const formatSpeciesLabel = (option: StaticLov): string => option.description ?? option.code ?? '';

const MarkSiteBasicsSection: FC<{
  timberMark: string;
  setTimberMark: (value: string) => void;
  markHolderClient: string;
  markHolderLoc: string;
  markHolderName: string;
  markStatus: string;
  geographicLocation: string;
  setGeographicLocation: (value: string) => void;
  population: string;
  setPopulation: (value: string) => void;
  effectiveDate: string;
  setEffectiveDate: (value: string) => void;
  expiryDate: string;
  setExpiryDate: (value: string) => void;
  regDist: string;
  setRegDist: (value: string) => void;
  districtWideInd: DistrictWideIndicator;
  setDistrictWideInd: (value: DistrictWideIndicator) => void;
  estimatedVolume: string;
  setEstimatedVolume: (value: string) => void;
  estimatedTruckLoads: string;
  setEstimatedTruckLoads: (value: string) => void;
  timberDescription: string;
  setTimberDescription: (value: string) => void;
  transportationDateDesc: string;
  setTransportationDateDesc: (value: string) => void;
  otherRequirements: string;
  setOtherRequirements: (value: string) => void;
  isLookingUp: boolean;
  onUpdateTimberMark: () => void;
  showError: (key: string) => boolean;
  fieldErrors: Record<string, string>;
  /** A field's blur: its error shows from then on (useFieldErrors' `leave`). */
  onFieldBlur: (field: string) => void;
}> = ({
  timberMark,
  setTimberMark,
  markHolderClient,
  markHolderLoc,
  markHolderName,
  markStatus,
  geographicLocation,
  setGeographicLocation,
  population,
  setPopulation,
  effectiveDate,
  setEffectiveDate,
  expiryDate,
  setExpiryDate,
  regDist,
  setRegDist,
  districtWideInd,
  setDistrictWideInd,
  estimatedVolume,
  setEstimatedVolume,
  estimatedTruckLoads,
  setEstimatedTruckLoads,
  timberDescription,
  setTimberDescription,
  transportationDateDesc,
  setTransportationDateDesc,
  otherRequirements,
  setOtherRequirements,
  isLookingUp,
  onUpdateTimberMark,
  showError,
  fieldErrors,
  onFieldBlur,
}) => (
  <RecordCard title="MSD Authorization" icon={Tag} testId="msd-authorization">
    <div className="criteria-grid">
      <div>
      </div>
      <div className="criteria-grid__wide" onBlur={onLeavingCell(() => onFieldBlur('timberMark'))}>
        <FormLabel style={{ marginBottom: '8px' }}>
          {requiredLabel('Timber Mark', 'scs__required')}
        </FormLabel>
        <div className="scs__input-search-row">
          <TextInput
            id="timber-mark"
            value={timberMark}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setTimberMark(e.target.value)}
            labelText=""
            hideLabel
            invalid={showError('timberMark')}
            invalidText={fieldErrors.timberMark}
          />
          <Button
            type="button"
            kind="secondary"
            className="scs__input-search-button cds--btn--field"
            onClick={onUpdateTimberMark}
            disabled={isLookingUp}
            aria-label="Update Timber Mark"
            title="Update Timber Mark"
            renderIcon={Edit}
          >
            Update
          </Button>
        </div>
      </div>
      <div>
        <FormLabel style={{ marginBottom: '8px', marginTop: '4px' }}>Mark Holder (Client / Loc)</FormLabel>
        <div className="client-loc-row mark-site-designation-create__mark-holder-row" aria-label="Mark Holder (Client / Loc)">
          <TextInput id="mark-holder-client" value={markHolderClient} onChange={() => undefined} placeholder="Client" labelText="" disabled />
          <span className="slash">/</span>
          <TextInput id="mark-holder-loc" value={markHolderLoc} onChange={() => undefined} placeholder="Loc" labelText="" disabled />
        </div>
      </div>
      <div>
        <TextInput id="mark-holder-name" value={markHolderName} onChange={() => undefined} labelText="Mark Holder Name" disabled />
      </div>
      <div>
        <TextInput id="mark-status" value={markStatus} onChange={() => undefined} labelText="Mark Status" disabled />
      </div>
      <div onBlur={() => onFieldBlur('effectiveDate')}>
        <DateInput
          id="effective-date"
          value={effectiveDate}
          onChange={setEffectiveDate}
          placeholder="YYYY-MM-DD"
          ariaLabel="Effective Date"
          labelText={requiredLabel('Effective Date', 'scs__required')}
          hideLabel={false}
          invalid={showError('effectiveDate')}
          invalidText={fieldErrors.effectiveDate}
        />
      </div>
      <div onBlur={() => onFieldBlur('expiryDate')}>
        <DateInput
          id="expiry-date"
          value={expiryDate}
          onChange={setExpiryDate}
          placeholder="YYYY-MM-DD"
          ariaLabel="Expiry Date"
          labelText={requiredLabel('Expiry Date', 'scs__required')}
          hideLabel={false}
          invalid={showError('expiryDate')}
          invalidText={fieldErrors.expiryDate}
        />
      </div>
      <div onBlur={() => onFieldBlur('regDist')}>
        <DistrictSelect
          value={regDist}
          onChange={setRegDist}
          hideLabel={false}
          labelText={requiredLabel('Reg / Dist', 'scs__required')}
          invalid={showError('regDist')}
          invalidText={fieldErrors.regDist}
        />
      </div>
      <div onBlur={() => onFieldBlur('districtWideInd')}>
        <FormSelect
          id="district-wide"
          value={districtWideInd}
          options={DISTRICT_WIDE_OPTIONS}
          onChange={(value) => setDistrictWideInd(value as '' | 'Y' | 'N')}
          labelText={requiredLabel('District Wide?', 'scs__required')}
          invalid={showError('districtWideInd')}
          invalidText={fieldErrors.districtWideInd}
        />
      </div>
      <div>
        <TextInput id="population" value={population} onChange={(e: ChangeEvent<HTMLInputElement>) => setPopulation(e.target.value)} labelText="Population" maxLength={4} />
      </div>
      <div onBlur={() => onFieldBlur('estimatedVolume')}>
        <TextInput id="estimated-volume" value={estimatedVolume} onChange={(e: ChangeEvent<HTMLInputElement>) => setEstimatedVolume(e.target.value)} labelText="Est. Volume" maxLength={6} invalid={showError('estimatedVolume')} invalidText={fieldErrors.estimatedVolume} />
      </div>
      <div onBlur={() => onFieldBlur('estimatedTruckLoads')}>
        <TextInput id="estimated-truck-loads" value={estimatedTruckLoads} onChange={(e: ChangeEvent<HTMLInputElement>) => setEstimatedTruckLoads(e.target.value)} labelText="Est. Truck Loads" maxLength={6} invalid={showError('estimatedTruckLoads')} invalidText={fieldErrors.estimatedTruckLoads} />
      </div>
      <div className="criteria-grid__wide" onBlur={() => onFieldBlur('geographicLocation')}>
        <TextArea
          id="geographic-location"
          value={geographicLocation}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setGeographicLocation(e.target.value)}
          rows={4}
          labelText="Geographic Location"
          invalid={showError('geographicLocation')}
          invalidText={fieldErrors.geographicLocation}
        />
      </div>
      <div className="criteria-grid__wide" onBlur={() => onFieldBlur('timberDescription')}>
        <TextArea
          id="timber-description"
          value={timberDescription}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setTimberDescription(e.target.value)}
          rows={4}
          labelText="Timber Description"
          invalid={showError('timberDescription')}
          invalidText={fieldErrors.timberDescription}
        />
      </div>
      <div className="criteria-grid__wide" onBlur={() => onFieldBlur('transportationDateDesc')}>
        <TextArea
          id="transportation-date-desc"
          value={transportationDateDesc}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setTransportationDateDesc(e.target.value)}
          rows={4}
          labelText="Transportation Date Desc"
          invalid={showError('transportationDateDesc')}
          invalidText={fieldErrors.transportationDateDesc}
        />
      </div>
      <div className="criteria-grid__wide" onBlur={() => onFieldBlur('otherRequirements')}>
        <TextArea
          id="other-requirements"
          value={otherRequirements}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setOtherRequirements(e.target.value)}
          rows={4}
          labelText="Other Requirements"
          invalid={showError('otherRequirements')}
          invalidText={fieldErrors.otherRequirements}
        />
      </div>
    </div>
  </RecordCard>
);

const SpeciesContentSection: FC<{
  speciesRows: SpeciesContentRow[];
  setSpeciesRows: Dispatch<SetStateAction<SpeciesContentRow[]>>;
  speciesOptions: StaticLov[];
  speciesDraft: SpeciesContentDraft;
  setSpeciesDraft: Dispatch<SetStateAction<SpeciesContentDraft>>;
  fieldErrors: Record<string, string>;
  setFieldErrors: MarkSiteFieldSetter;
  clearFieldError: (key: string) => void;
}> = ({ speciesRows, setSpeciesRows, speciesOptions, speciesDraft, setSpeciesDraft, fieldErrors, setFieldErrors, clearFieldError }) => {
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

    if (speciesCode && !speciesOptions.some((option) => String(option.code ?? '') === speciesCode)) {
      nextErrors.speciesCode = 'Select a valid species.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
      return;
    }

    setSpeciesRows((prev) => [
      ...prev,
      {
        id: `species-${Date.now()}-${prev.length}`,
        speciesCode,
        contentPercent,
      },
    ]);
    setSpeciesDraft({ speciesCode: '', contentPercent: '' });
    clearFieldError('speciesCode');
    clearFieldError('contentPercent');
  };

  const removeSpeciesRow = (rowId: string) => {
    setSpeciesRows((prev) => prev.filter((row) => row.id !== rowId));
  };

  return (
    <RecordCard title="Species Content" icon={Tree} testId="msd-species-content">
      <div className="criteria-grid">
        <div className="criteria-grid__wide">
          <div className="mark-site-designation-create__species-input-row">
            <div className="mark-site-designation-create__species-input-field mark-site-designation-create__species-input-field--species">
              {/* The add row's draft: it only ever holds a listed species, so no retired handling. */}
              <FormSelect
                id="species-input"
                value={speciesDraft.speciesCode}
                options={speciesOptions
                  .filter((option) => !selectedCodes.has(String(option.code ?? '')))
                  .map((option) => ({ value: String(option.code ?? ''), text: formatSpeciesLabel(option) }))}
                onChange={(value) => {
                  setSpeciesDraft((prev) => ({ ...prev, speciesCode: value }));
                  clearFieldError('speciesCode');
                }}
                labelText="Species"
                invalid={Boolean(fieldErrors.speciesCode)}
                invalidText={fieldErrors.speciesCode}
              />
            </div>
            <div className="mark-site-designation-create__species-input-field mark-site-designation-create__species-input-field--content">
              <TextInput
                id="species-content-input"
                value={speciesDraft.contentPercent}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  setSpeciesDraft((prev) => ({ ...prev, contentPercent: e.target.value }));
                  clearFieldError('contentPercent');
                }}
                labelText="Content"
                maxLength={3}
                invalid={Boolean(fieldErrors.contentPercent)}
                invalidText={fieldErrors.contentPercent}
              />
            </div>
            <span style={{ alignSelf: 'flex-end', paddingBottom: '0.65rem', paddingLeft: '0.25rem', paddingRight: '0.25rem' }}>%</span>
            <div className="mark-site-designation-create__species-input-field mark-site-designation-create__species-input-field--add">
              <Button kind="secondary" className="scs__input-search-button" onClick={addSpeciesRow} renderIcon={Add}>
                Add
              </Button>
            </div>
          </div>
        </div>
      </div>
      {speciesRows.length > 0 ? (
        <div className="record-card__table-scroll mark-site-designation-create__table">
          <TableResource
            headers={[
              {
                key: 'speciesCode',
                header: 'Species',
                selected: true,
                renderAs: (_value: unknown, row: SpeciesContentRow) => speciesLabelByCode.get(row.speciesCode) ?? row.speciesCode,
              },
              { key: 'contentPercent', header: 'Content', selected: true, renderAs: (value: unknown) => `${value}%` },
              {
                key: 'remove',
                header: '\u00A0',
                selected: true,
                renderAs: (_value: unknown, row: SpeciesContentRow) => (
                  <div style={{ textAlign: 'right' }}>
                    <TableRemoveButton onClick={() => removeSpeciesRow(row.id)} />
                  </div>
                ),
              },
            ] as TableHeaderType<SpeciesContentRow>[]}
            content={{
              content: speciesRows.map((row) => ({ ...row, id: row.id })),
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
      ) : null}
    </RecordCard>
  );
};

const ExceptionsSection: FC<{
  exemptionOptions: StaticLov[];
  selectedExceptions: StaticLov[];
  setSelectedExceptions: Dispatch<SetStateAction<StaticLov[]>>;
}> = ({ exemptionOptions, selectedExceptions, setSelectedExceptions }) => (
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
          disabled={false}
        />
      </div>
    </div>
  </RecordCard>
);

const ConditionsSection: FC<{
  conditions: ScaleAuthCondition[];
  setConditions: Dispatch<SetStateAction<ScaleAuthCondition[]>>;
  isSubmitting: boolean;
}> = ({ conditions, setConditions, isSubmitting }) => (
  <AuthorizationConditionsSection
    asCard
    conditionClassCode="MSD"
    templateFilterField="MSD"
    conditions={conditions}
    setConditions={setConditions}
    // MSD's own legacy wording (`errors.dup_condition`) — see the edit screen.
    duplicateConditionMessage={() => 'Condition already exists for Mark Site Designation.'}
    disabled={isSubmitting}
    conditionLinkPath="/maintenance/conditions"
    searchConditions={API.scalerAuthorizations.searchActiveScaleAuthConditions}
    getTemplateConditions={API.scalerAuthorizations.getScaleAuthTemplateConditions}
  />
);

/**
 * Add Mark Site Designation: one step. The MSD Authorization, Scale Sites (only while District Wide is
 * No), Species Content, Exemptions and Conditions sections are all on the page, their lists load with
 * it, and Save validates the whole form in one pass (legacy's "Add Conditions" step is gone).
 */
const MarkSiteDesignationCreateForm: FC = () => {
  const { onCancel, goToCreated } = useCreatePageExit();
  const { userToken } = useAuth();
  const districts = useCurrentDistricts();
  const currentDistricts = districts.ready ? districts.options : undefined;

  const [timberMark, setTimberMark] = useState('');
  const [markHolderClient, setMarkHolderClient] = useState('');
  const [markHolderLoc, setMarkHolderLoc] = useState('');
  const [markHolderName, setMarkHolderName] = useState('');
  const [markStatus, setMarkStatus] = useState('');
  const [geographicLocation, setGeographicLocation] = useState('');
  const [population, setPopulation] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [regDist, setRegDist] = useState('');
  const [districtWideInd, setDistrictWideInd] = useState<'' | 'Y' | 'N'>('');
  const [estimatedVolume, setEstimatedVolume] = useState('');
  const [estimatedTruckLoads, setEstimatedTruckLoads] = useState('');
  const [timberDescription, setTimberDescription] = useState('');
  const [transportationDateDesc, setTransportationDateDesc] = useState('');
  const [otherRequirements, setOtherRequirements] = useState('');

  const [conditions, setConditions] = useState<ScaleAuthCondition[]>([]);
  const [scaleSites, setScaleSites] = useState<SelectedScaleSite[]>([]);
  const [scaleSiteInput, setScaleSiteInput] = useState('');
  const [isAddingScaleSite, setIsAddingScaleSite] = useState(false);
  const [speciesOptions, setSpeciesOptions] = useState<StaticLov[]>([]);
  const [exemptionOptions, setExemptionOptions] = useState<StaticLov[]>([]);
  const [speciesRows, setSpeciesRows] = useState<SpeciesContentRow[]>([]);
  const [speciesDraft, setSpeciesDraft] = useState<SpeciesContentDraft>({ speciesCode: '', contentPercent: '' });
  const [selectedExceptions, setSelectedExceptions] = useState<StaticLov[]>([]);

  const [formError, setFormError] = useState<string | null>(null);
  // What an action reported against a field: the server's refusal of a save, a Timber Mark lookup
  // with nothing typed, a Site # or species that could not be added. Shown at once, until the field
  // changes. The form's own rules are worked out from the values on every render instead, and shown
  // as nr-cbr shows them (useFieldErrors).
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);

  // The form's own rules, applied to the values as they are now.
  const validation = useMemo(
    () =>
      validateMarkSiteSave(
        { timberMark, effectiveDate, expiryDate, regDist, districtWideInd },
        scaleSites.length,
        estimatedVolume,
        estimatedTruckLoads,
        // The free-text fields, grouped for the shared column-length rule.
        { geographicLocation, timberDescription, transportationDateDesc, otherRequirements },
        currentDistricts,
      ),
    [
      timberMark,
      effectiveDate,
      expiryDate,
      regDist,
      districtWideInd,
      scaleSites.length,
      estimatedVolume,
      estimatedTruckLoads,
      geographicLocation,
      timberDescription,
      transportationDateDesc,
      otherRequirements,
      currentDistricts,
    ],
  );
  const { shown, leave, submit } = useFieldErrors<string>(validation.nextErrors, actionErrors);
  const fieldErrors = shown as Record<string, string>;

  /**
   * For a field's change: what an action said about its old value no longer applies. Dropped from the
   * state rather than through useFieldErrors' `change`, which would also hide what the next action
   * (another Add) reports against the same field.
   */
  const clearFieldError = (key: string) => {
    setActionErrors((prev) => {
      if (!prev || !Object.hasOwn(prev, key)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const showError = (key: string) => Boolean(fieldErrors[key]);

  /** A setter that also drops the action's message about the field's old value. */
  const changing =
    <T,>(key: string, set: (value: T) => void) =>
    (value: T) => {
      set(value);
      clearFieldError(key);
    };

  const onUpdateTimberMark = () => {
    detached(lookupTimberMarkHolder({
      timberMark,
      userToken,
      setMarkHolderClient,
      setMarkHolderLoc,
      setMarkHolderName,
      setMarkStatus,
      setFormError,
      setLookingUp: setIsLookingUp,
      setFieldErrors: setActionErrors,
    }));
  };

  useEffect(() => {
    detached(loadMarkSiteLookups({ userToken, setSpeciesOptions, setExemptionOptions }));
  }, [userToken]);

  // Add takes the site # typed in full; a pick from the Site # type-ahead goes through the same
  // lookup and duplicate check, as the search dialog's pick followed by Add did.
  const onAddScaleSite = (siteNumber: string = scaleSiteInput) => {
    detached(addScaleSiteById({
      scaleSiteInput: siteNumber,
      scaleSites,
      userToken,
      setScaleSites,
      setScaleSiteInput,
      setFieldErrors: setActionErrors,
      clearFieldError,
      setAdding: setIsAddingScaleSite,
    }));
  };

  const onRemoveScaleSite = (scaleSiteIdNmbr: string) => {
    setScaleSites((prev) => prev.filter((site) => site.scaleSiteIdNmbr !== scaleSiteIdNmbr));
    clearFieldError('scaleSites');
  };

  const onSaveRecord = () => {
    // Save starts afresh: what earlier actions reported is dropped, and every rule's error shows.
    setActionErrors({});
    setFormError(validation.formError);
    const fieldsOk = submit();
    if (!fieldsOk || validation.formError) {
      scrollToError();
      return;
    }

    detached(saveMarkSiteDesignation({
      values: {
        timberMark,
        effectiveDate,
        expiryDate,
        regDist,
        districtWideInd,
        geographicLocation,
        population,
        estimatedVolume,
        estimatedTruckLoads,
        timberDescription,
        transportationDateDesc,
        otherRequirements,
      },
      scaleSites,
      speciesRows,
      conditions,
      exceptions: selectedExceptions,
      userToken,
      navigate: goToCreated,
      setSubmitting: setIsSubmitting,
      setFormError,
      setFieldErrors: setActionErrors,
    }));
  };

  return (
    // Laid out as nr-cbr's Add Site: the title with Cancel and Save beside it, then the form's sections
    // as cards on a grey pane.
    <Grid fullWidth className="default-grid create-mark-site-designation">
      <PageTitle title="Add Mark Site Designation">
        <div className="page-title-actions">
          <Button kind="secondary" onMouseDown={holdFocus} onClick={onCancel} disabled={isSubmitting} noIcon>
            Cancel
          </Button>
          <Button
            kind="primary"
            onMouseDown={holdFocus}
            onClick={onSaveRecord}
            renderIcon={Save}
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </PageTitle>

      <Column sm={4} md={8} lg={16}>
        <Form onSubmit={(e) => e.preventDefault()} className="mark-site-designation-create-form record-page__pane">
          {/* API failures only (the save, or the timber mark lookup): client-side validation shows under the fields. */}
          {formError ? (
            <InlineNotification kind="error" lowContrast title="Request failed" subtitle={formError} />
          ) : null}

          <MarkSiteBasicsSection
            timberMark={timberMark}
            setTimberMark={changing('timberMark', setTimberMark)}
            markHolderClient={markHolderClient}
            markHolderLoc={markHolderLoc}
            markHolderName={markHolderName}
            markStatus={markStatus}
            geographicLocation={geographicLocation}
            setGeographicLocation={setGeographicLocation}
            population={population}
            setPopulation={setPopulation}
            effectiveDate={effectiveDate}
            setEffectiveDate={changing('effectiveDate', setEffectiveDate)}
            expiryDate={expiryDate}
            setExpiryDate={changing('expiryDate', setExpiryDate)}
            regDist={regDist}
            setRegDist={changing('regDist', setRegDist)}
            districtWideInd={districtWideInd}
            setDistrictWideInd={(value) => {
              setDistrictWideInd(value);
              clearFieldError('districtWideInd');
              // Scale Sites shows only while District Wide is No; any other choice drops its list.
              if (value !== 'N') {
                setScaleSites([]);
                clearFieldError('scaleSites');
              }
            }}
            estimatedVolume={estimatedVolume}
            setEstimatedVolume={setEstimatedVolume}
            estimatedTruckLoads={estimatedTruckLoads}
            setEstimatedTruckLoads={setEstimatedTruckLoads}
            timberDescription={timberDescription}
            setTimberDescription={setTimberDescription}
            transportationDateDesc={transportationDateDesc}
            setTransportationDateDesc={setTransportationDateDesc}
            otherRequirements={otherRequirements}
            setOtherRequirements={setOtherRequirements}
            isLookingUp={isLookingUp}
            onUpdateTimberMark={onUpdateTimberMark}
            showError={showError}
            fieldErrors={fieldErrors}
            onFieldBlur={leave}
          />

          <ScaleSitesSection
            asCard
            districtWideInd={districtWideInd}
            scaleSiteInput={scaleSiteInput}
            scaleSites={scaleSites}
            onScaleSiteInputChange={setScaleSiteInput}
            onAddScaleSite={() => onAddScaleSite()}
            onPickScaleSite={(site: ScaleSiteSearchResult) => {
              if (site?.scaleSiteIdNmbr) {
                clearFieldError('scaleSites');
                onAddScaleSite(String(site.scaleSiteIdNmbr));
              }
            }}
            onRemoveScaleSite={onRemoveScaleSite}
            isAddingScaleSite={isAddingScaleSite}
            addDisabled={isAddingScaleSite}
            labelText={requiredLabel('Site #', 'scs__required')}
            // Add-time errors are not submit-gated — see the same note on the edit screen.
            invalid={Boolean(fieldErrors.scaleSites)}
            invalidText={fieldErrors.scaleSites}
            onFieldBlur={() => leave('scaleSites')}
          />
          <SpeciesContentSection
            speciesRows={speciesRows}
            setSpeciesRows={setSpeciesRows}
            speciesOptions={speciesOptions}
            speciesDraft={speciesDraft}
            setSpeciesDraft={setSpeciesDraft}
            fieldErrors={fieldErrors}
            setFieldErrors={setActionErrors}
            clearFieldError={clearFieldError}
          />
          <ExceptionsSection
            exemptionOptions={exemptionOptions}
            selectedExceptions={selectedExceptions}
            setSelectedExceptions={setSelectedExceptions}
          />
          <ConditionsSection conditions={conditions} setConditions={setConditions} isSubmitting={isSubmitting} />
        </Form>
      </Column>

    </Grid>
  );
};

export default MarkSiteDesignationCreateForm;
