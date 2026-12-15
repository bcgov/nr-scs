import type { SpeciesSummaryRow, SpeciesSummaryTotals } from '@/components/core/SpeciesProductGradeSummary';
import type { CheckScaleApiModel } from '@/services/checkScales.service';
import type { StaticLov } from '@/services/lov.service';
import { validateNetValue } from '@/utils/netValue';
import { formatNetVolume } from '@/utils/netVolume';
import { selectFieldError, type SelectOption } from '@/utils/selectOptions';

import type { CheckScaleFormErrors, CheckScaleFormValues } from './index';

/** The CHECK_SCALE_TYPE_CODE rows (codes in effect) as the Check Scale Type select's options. */
export const toCheckScaleTypeOptions = (lov: readonly StaticLov[]): SelectOption[] =>
  lov
    .filter((o) => o.code)
    .map((o) => ({ value: String(o.code), text: String(o.description ?? o.code) }));

/**
 * Save-time check of a check scale's type, shared by the detail and summary forms: blank fails
 * "Check Scale Type is required."; a type no longer in effect fails "… is no longer available". An
 * empty list (still loading, or failed) skips the currency check; the server checks it too.
 */
export const checkScaleTypeError = (value: string, lov: readonly StaticLov[]): string | null =>
  selectFieldError(value, lov.length > 0 ? toCheckScaleTypeOptions(lov) : undefined, {
    label: 'Check Scale Type',
  });

export const asString = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value);

export const ynToDisplay = (value?: string | null): 'Yes' | 'No' | '' => {
  if (value === 'Y') {
    return 'Yes';
  }
  if (value === 'N') {
    return 'No';
  }
  return '';
};

export const toNumberOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : null;
};

export const formatDecimal = (value: number | null | undefined, places: number): string =>
  value === null || value === undefined ? '' : value.toFixed(places);

/**
 * Maps a loaded check scale into the shared {@link CheckScaleFormValues}. Net value is displayed at
 * {@code netValueDecimals} places — 0 on the read-only view (legacy format="0"), 2 on the editable
 * form so the stored NUMBER(8,2) precision survives a save. Tops/butts default to 0 and length to
 * 0.0 (legacy format="0"/"0.0"); net volume stays blank when absent and otherwise keeps its stored
 * precision — see {@link formatNetVolume}.
 */
export const buildFormValues = (
  apiModel: CheckScaleApiModel,
  netValueDecimals: number,
): CheckScaleFormValues => {
  const isSample = Boolean(apiModel.chkSampleLogTallyDocNo);
  return {
    returnType: isSample ? 'Sample Log Tally' : 'Log Tally',
    checkDdn: asString(isSample ? apiModel.chkSampleLogTallyDocNo : apiModel.chkLogTallyDocNo),
    checkDdv: asString(isSample ? apiModel.chkSampleLogTallyVer : apiModel.chkLogTallyVer),
    originalDdn: asString(isSample ? apiModel.orgSampleLogTallyDocNo : apiModel.orgLogTallyDocNo),
    originalDdv: asString(isSample ? apiModel.orgSampleLogTallyVer : apiModel.orgLogTallyVer),

    checkScaleType: asString(apiModel.checkScaleTypeCode),
    followedGoodPractices: ynToDisplay(apiModel.followedGoodPracticeInd),
    originalWithinStandard: ynToDisplay(apiModel.originalWithinStandardInd),
    comment: asString(apiModel.chkScalerCommentTxt),
    originalNetValue: formatDecimal(toNumberOrNull(apiModel.originalScaleNetValue), netValueDecimals),
    checkNetValue: formatDecimal(toNumberOrNull(apiModel.checkScaleNetValue), netValueDecimals),

    checkScalerLicence: asString(apiModel.checkScalerLicenceNo),
    originalScalerLicence: asString(apiModel.originalScalerLicenceNo),
    secondScalerLicence: asString(apiModel.secondScalerLicenceNo),
    loadArrival: asString(apiModel.loadArrivalNumber),
    weighSlip: asString(apiModel.weighSlipNumber),
    timberMark: asString(apiModel.timberMark),
    scaleSite: asString(apiModel.scaleSiteIdNmbr),
    checkReplacesOriginal: ynToDisplay(apiModel.checkReplacesOriginalInd),
    population: asString(apiModel.population),
    stratum: asString(apiModel.stratum),
    year: asString(apiModel.samplingYear),

    originalScaleDate: asString(apiModel.originalScaleDate),
    checkScaleDate: asString(apiModel.chkScaleDate),
    originalScaleReturn: asString(apiModel.originalScaleReturnNo),
    checkScaleReturn: asString(apiModel.chkScaleReturnNo),
    originalTops: asString(apiModel.originalScaleTotalTops ?? 0),
    checkTops: asString(apiModel.chkScaleTotalTops ?? 0),
    originalButts: asString(apiModel.originalScaleTotalButts ?? 0),
    checkButts: asString(apiModel.chkScaleTotalButts ?? 0),
    originalLength: formatDecimal(toNumberOrNull(apiModel.originalScaleTotalLength) ?? 0, 1),
    checkLength: formatDecimal(toNumberOrNull(apiModel.chkScaleTotalLength) ?? 0, 1),
    originalNetVolume: formatNetVolume(toNumberOrNull(apiModel.originalScaleTotalVolume)),
    checkNetVolume: formatNetVolume(toNumberOrNull(apiModel.chkScaleTotalVolume)),
  };
};

/**
 * Maps the species summary into rows for {@link SpeciesProductGradeSummary}, resolving codes to
 * descriptions and formatting net volumes at their stored precision ({@link formatNetVolume}).
 */
export const buildSpeciesRows = (
  speciesSummary: CheckScaleApiModel['speciesSummary'],
  speciesLov: StaticLov[],
  gradeLov: StaticLov[],
  productLov: StaticLov[],
): SpeciesSummaryRow[] => {
  const describeCode = (lov: StaticLov[], code: string | null | undefined): string | null => {
    if (!code) {
      return null;
    }
    return lov.find((o) => o.code === code)?.description ?? code;
  };
  return (speciesSummary ?? []).map((row, index) => ({
    id: `${row.speciesCode ?? 'UNK'}-${row.speciesGrade ?? 'UNK'}-${row.productCode ?? 'UNK'}-${index}`,
    species: describeCode(speciesLov, row.speciesCode),
    speciesGrade: describeCode(gradeLov, row.speciesGrade),
    productCode: describeCode(productLov, row.productCode),
    orgPieces: row.orgPieces ?? null,
    orgNetVolume: row.orgNetVolume == null ? null : formatNetVolume(row.orgNetVolume),
    orgNetValue: row.orgNetValue == null ? null : Number(row.orgNetValue).toFixed(2),
    chkPieces: row.chkPieces ?? null,
    chkNetVolume: row.chkNetVolume == null ? null : formatNetVolume(row.chkNetVolume),
    chkNetValue: row.chkNetValue == null ? null : Number(row.chkNetValue).toFixed(2),
  }));
};

/**
 * Sums the SPG rows into the formatted totals row shown on the summary check scale (legacy
 * updateSummaryCheckScale.jsp). Pieces are integer sums; volumes keep their stored precision and
 * values show 2 decimals, matching {@link buildSpeciesRows}.
 */
export const buildSpeciesTotals = (
  speciesSummary: CheckScaleApiModel['speciesSummary'],
): SpeciesSummaryTotals => {
  const rows = speciesSummary ?? [];
  const sum = (pick: (row: (typeof rows)[number]) => number | null | undefined): number =>
    rows.reduce((total, row) => total + (Number(pick(row)) || 0), 0);

  return {
    orgPieces: sum((row) => row.orgPieces),
    orgNetVolume: formatNetVolume(sum((row) => row.orgNetVolume)),
    orgNetValue: sum((row) => row.orgNetValue).toFixed(2),
    chkPieces: sum((row) => row.chkPieces),
    chkNetVolume: formatNetVolume(sum((row) => row.chkNetVolume)),
    chkNetValue: sum((row) => row.chkNetValue).toFixed(2),
  };
};

/**
 * The outcome fields' rules (legacy P076): the create's step 2, and the check scale's edit.
 */
export const validateCheckScaleOutcome = (values: CheckScaleFormValues, checkScaleTypeOptions: StaticLov[]): CheckScaleFormErrors => {
  const next: CheckScaleFormErrors = {};
  const typeError = checkScaleTypeError(values.checkScaleType, checkScaleTypeOptions);
  if (typeError) {
    next.checkScaleType = typeError;
  }
  if (values.followedGoodPractices !== 'Yes' && values.followedGoodPractices !== 'No') {
    next.followedGoodPractices = 'Followed Good Practices is required.';
  }
  if (values.originalWithinStandard !== 'Yes' && values.originalWithinStandard !== 'No') {
    next.originalWithinStandard = 'Original within Standard is required.';
  }
  const originalNetValueError = validateNetValue('Original Scale Net Value', values.originalNetValue);
  if (originalNetValueError) {
    next.originalNetValue = originalNetValueError;
  }
  const checkNetValueError = validateNetValue('Check Scale Net Value', values.checkNetValue);
  if (checkNetValueError) {
    next.checkNetValue = checkNetValueError;
  }
  return next;
};
