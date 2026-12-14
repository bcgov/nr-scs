import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type {
  CheckScaleFormEditableField,
  CheckScaleFormErrors,
  CheckScaleFormValues,
} from '@/components/Form/CheckScaleForm';
import { checkScaleTypeError } from '@/components/Form/CheckScaleForm/checkScaleViewModel';
import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import type {
  CheckScaleApiModel,
  CheckScaleCreateRequest,
  CheckScaleValidationRequest,
  CheckScaleValidationResponse,
  FieldError,
  FieldErrorField,
} from '@/services/checkScales.service';
import type { StaticLov } from '@/services/lov.service';
import { detached } from '@/utils/detached';
import { extractApiError, extractFieldErrors } from '@/utils/extractApiError';
import { validateNetValue } from '@/utils/netValue';
import { formatNetVolume } from '@/utils/netVolume';
import { scrollToError } from '@/utils/scrollToError';

// The API payload is read defensively: besides the documented CheckScaleApiModel fields, several legacy
// alias keys are checked as fallbacks, so unknown extra keys are allowed.
type CheckScaleApiSource = Partial<CheckScaleApiModel> & Record<string, unknown>;
type CheckScaleApiResponse = CheckScaleValidationResponse & {
  data?: CheckScaleApiModel & { ckscNumber?: string | number | null };
  ckscNumber?: string | number | null;
};

const firstDefined = <T>(...vals: Array<T | null | undefined>) => vals.find((v) => v !== undefined && v !== null);
const asString = (value: unknown, fallback = ''): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return fallback;
};
const formatDecimal = (value: unknown, places: number, fallback = ''): string => {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const num = Number(value);
  return Number.isNaN(num) ? fallback : num.toFixed(places);
};
const toYesNo = (
  value: unknown,
  fallback: CheckScaleFormValues['followedGoodPractices'],
): CheckScaleFormValues['followedGoodPractices'] => {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (value === 'Y') {
    return 'Yes';
  }
  if (value === 'N') {
    return 'No';
  }
  if (value === 'Yes' || value === 'No' || value === '') {
    return value;
  }
  return fallback;
};

const initialValues: CheckScaleFormValues = {
  returnType: 'Log Tally',
  checkDdn: '',
  checkDdv: '',
  originalDdn: '',
  originalDdv: '',

  checkScaleType: '',
  followedGoodPractices: '',
  originalWithinStandard: '',
  comment: '',
  originalNetValue: '',
  checkNetValue: '',

  checkScalerLicence: '',
  originalScalerLicence: '',
  secondScalerLicence: '',
  loadArrival: '',
  weighSlip: '',
  timberMark: '',
  scaleSite: '',
  checkReplacesOriginal: '',
  population: '',
  stratum: '',
  year: '',

  originalScaleDate: '',
  checkScaleDate: '',
  originalScaleReturn: '',
  checkScaleReturn: '',
  originalTops: '',
  checkTops: '',
  originalButts: '',
  checkButts: '',
  originalLength: '',
  checkLength: '',
  originalNetVolume: '',
  checkNetVolume: '',
};

const describeCode = (lov: StaticLov[], code: string | null | undefined): string | null => {
  if (!code) {
    return null;
  }
  const match = lov.find((o) => o.code === code);
  return match?.description ?? code;
};

const mergeApiValues = (prev: CheckScaleFormValues, src: CheckScaleApiSource): CheckScaleFormValues => {
  const next = { ...prev };

  next.checkDdn = asString(firstDefined(src.chkLogTallyDocNo, src.chkSampleLogTallyDocNo), prev.checkDdn);
  next.checkDdv = asString(firstDefined(src.chkLogTallyVer, src.chkSampleLogTallyVer), prev.checkDdv);
  next.originalDdn = asString(firstDefined(src.orgLogTallyDocNo, src.orgSampleLogTallyDocNo), prev.originalDdn);
  next.originalDdv = asString(firstDefined(src.orgLogTallyVer, src.orgSampleLogTallyVer), prev.originalDdv);

  next.checkScalerLicence = asString(
    firstDefined(src.checkScalerLicenceNo, src.chkScalerLicence, src.checkScalerLicence),
    prev.checkScalerLicence,
  );
  next.originalScalerLicence = asString(
    firstDefined(src.originalScalerLicenceNo, src.orgScalerLicence, src.originalScalerLicence),
    prev.originalScalerLicence,
  );
  next.secondScalerLicence = asString(
    firstDefined(src.secondScalerLicenceNo, src.secondScalerLicence),
    prev.secondScalerLicence,
  );
  next.loadArrival = asString(
    firstDefined(src.loadArrivalNumber, src.loadArrivalNo, src.loadArrival),
    prev.loadArrival,
  );
  next.weighSlip = asString(firstDefined(src.weighSlipNumber, src.weighSlipNo, src.weighSlip), prev.weighSlip);
  next.timberMark = asString(src.timberMark, prev.timberMark);
  next.scaleSite = asString(firstDefined(src.scaleSiteIdNmbr, src.scaleSiteNo, src.scaleSite), prev.scaleSite);

  next.followedGoodPractices = toYesNo(
    firstDefined(src.followedGoodPracticeInd, src.followedGoodPractices, src.followed),
    prev.followedGoodPractices,
  );
  next.originalWithinStandard = toYesNo(
    firstDefined(src.originalWithinStandardInd, src.originalWithinStandard, src.originalWithinStd),
    prev.originalWithinStandard,
  );
  next.checkReplacesOriginal = toYesNo(
    firstDefined(src.checkReplacesOriginalInd, src.checkReplacesOriginal, src.replacesOriginal),
    // A plain string on the form (it is read-only); toYesNo hands it back unchanged when it can't map it.
    prev.checkReplacesOriginal as CheckScaleFormValues['followedGoodPractices'],
  );

  next.population = asString(src.population, prev.population);
  next.stratum = asString(src.stratum, prev.stratum);
  next.year = asString(src.year, prev.year);
  next.comment = asString(firstDefined(src.chkScalerCommentTxt, src.checkScalerComment, src.comment), prev.comment);

  next.originalScaleDate = asString(
    firstDefined(src.originalScaleDate, src.originalDateOfScale, src.dateOfScaleOriginal),
    prev.originalScaleDate,
  );
  next.checkScaleDate = asString(
    firstDefined(src.chkScaleDate, src.checkDateOfScale, src.dateOfScaleCheck),
    prev.checkScaleDate,
  );
  next.originalScaleReturn = asString(
    firstDefined(src.originalScaleReturnNo, src.originalScaleReturn, src.scaleReturnOriginal),
    prev.originalScaleReturn,
  );
  next.checkScaleReturn = asString(
    firstDefined(src.chkScaleReturnNo, src.checkScaleReturn, src.scaleReturnCheck),
    prev.checkScaleReturn,
  );
  next.originalTops = asString(firstDefined(src.originalScaleTotalTops, src.originalTops), prev.originalTops);
  next.checkTops = asString(firstDefined(src.chkScaleTotalTops, src.checkTops), prev.checkTops);
  next.originalButts = asString(firstDefined(src.originalScaleTotalButts, src.originalButts), prev.originalButts);
  next.checkButts = asString(firstDefined(src.chkScaleTotalButts, src.checkButts), prev.checkButts);
  next.originalLength = formatDecimal(
    firstDefined(src.originalScaleTotalLength, src.originalLength),
    1,
    prev.originalLength,
  );
  next.checkLength = formatDecimal(firstDefined(src.chkScaleTotalLength, src.checkLength), 1, prev.checkLength);
  next.originalNetValue = asString(src.originalNetValue, prev.originalNetValue);
  next.checkNetValue = asString(src.checkNetValue, prev.checkNetValue);

  next.checkScaleType = asString(firstDefined(src.checkScaleTypeCode, src.checkScaleType), prev.checkScaleType);
  return next;
};

/** A HBS validation error's input, or null when it names none (it then shows in the banner). */
const mapBackendField = (field: FieldErrorField): string | null => {
  switch (field) {
    case 'returnType':
      return 'returnType';
    case 'checkScaleDdn':
      return 'checkScaleDdn';
    case 'checkScaleDdv':
      return 'checkScaleDdv';
    case 'originalScaleDdn':
      return 'originalScaleDdn';
    case 'originalScaleDdv':
      return 'originalScaleDdv';
    default:
      return null;
  }
};

/** Step 1's inputs, each under the error key its messages (and HBS's) are filed under. */
export type CheckScaleReturnField = 'checkDdn' | 'checkDdv' | 'originalDdn' | 'originalDdv';
export const RETURN_FIELD_ERROR_KEY: Record<CheckScaleReturnField | 'returnType', string> = {
  returnType: 'returnType',
  checkDdn: 'checkScaleDdn',
  checkDdv: 'checkScaleDdv',
  originalDdn: 'originalScaleDdn',
  originalDdv: 'originalScaleDdv',
};

/** Step 1's rules (legacy P075): the Return Type and the check / original DDN / DDV pairs. */
const validateStep1 = (values: CheckScaleFormValues): Record<string, string> => {
  const nextErrors: Record<string, string> = {};
  const required = (key: string, ok: boolean, message: string) => {
    if (!ok) {
      nextErrors[key] = message;
    }
  };
  // DDV is a whole-number version (legacy validates it with OAValidator.isInteger); a non-numeric
  // entry gets the legacy "must be a number" message rather than passing through to the backend.
  const requireInteger = (key: string, value: string, label: string) => {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      nextErrors[key] = 'Required.';
    } else if (!/^\d+$/.test(trimmed)) {
      nextErrors[key] = `${label} must be a number.`;
    }
  };

  required(
    'returnType',
    values.returnType === 'Log Tally' || values.returnType === 'Sample Log Tally',
    'Return Type is required.',
  );
  required('checkScaleDdn', values.checkDdn.trim().length > 0, 'Required.');
  requireInteger('checkScaleDdv', values.checkDdv, 'Check Scale DDV');
  required('originalScaleDdn', values.originalDdn.trim().length > 0, 'Required.');
  requireInteger('originalScaleDdv', values.originalDdv, 'Original Scale DDV');
  return nextErrors;
};

/** Step 2's rules (legacy P076): the outcome fields. */
const validateStep2 = (values: CheckScaleFormValues, checkScaleTypeOptions: StaticLov[]): CheckScaleFormErrors => {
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

export interface UseCheckScaleCreateOptions {
  /** Called with the new check scale's id once the create succeeds (the caller navigates to it). */
  onCreated: (checkScaleId: string) => void;
}

/**
 * The detail check scale create flow — its state, both steps' validation and the two calls — shared by
 * the Create page (`/check-scales/create`, the Create menu) and the "Add Check Scale" dialog on the
 * Scaler, Scale Site and Check Scale record pages, which only lay it out differently.
 *
 * <p>Step 1 (legacy P075) takes the Return Type and the check/original DDN/DDV pairs; "Next" POSTs
 * /check-scales/validate to resolve them against HBS. Step 2 (P076) shows the HBS-derived values and
 * takes the outcome fields; the create POSTs /check-scales/create.
 */
export const useCheckScaleCreate = ({ onCreated }: UseCheckScaleCreateOptions) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();
  const [checkScaleTypeOptions, setCheckScaleTypeOptions] = useState<StaticLov[]>([]);
  const [speciesLov, setSpeciesLov] = useState<StaticLov[]>([]);
  const [productLov, setProductLov] = useState<StaticLov[]>([]);
  const [gradeLov, setGradeLov] = useState<StaticLov[]>([]);
  const [values, setValues] = useState<CheckScaleFormValues>(initialValues);

  useEffect(() => {
    let cancelled = false;
    const loadLovs = async () => {
      try {
        const token = await userToken();
        const [typeLov, species, product, grade] = await Promise.all([
          API.lov.getStaticLov({ tableKey: 'CHECK_SCALE_TYPE_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_SPECIES_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_PRODUCT_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_GRADE_CODE' }, token),
        ]);
        if (!cancelled) {
          setCheckScaleTypeOptions(typeLov ?? []);
          setSpeciesLov(species ?? []);
          setProductLov(product ?? []);
          setGradeLov(grade ?? []);
        }
      } catch {
        if (!cancelled) {
          setCheckScaleTypeOptions([]);
          setSpeciesLov([]);
          setProductLov([]);
          setGradeLov([]);
        }
      }
    };
    detached(loadLovs());
    return () => {
      cancelled = true;
    };
  }, [userToken]);

  const [serverError, setServerError] = useState('');
  const [apiResponse, setApiResponse] = useState<CheckScaleApiResponse | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Each step's own rules, applied to the values as they are now, and shown as nr-cbr shows them
  // (useFieldErrors): once a field is left, or every one on the step's Next / Save. What HBS or the
  // server refused shows beside its field until that field is changed.
  const [step1ServerErrors, setStep1ServerErrors] = useState<Record<string, string>>({});
  const [step2ServerErrors, setStep2ServerErrors] = useState<CheckScaleFormErrors>({});
  const step1Errors = useMemo(() => validateStep1(values), [values]);
  const step2Errors = useMemo(() => validateStep2(values, checkScaleTypeOptions), [values, checkScaleTypeOptions]);
  const step1 = useFieldErrors<string>(step1Errors, step1ServerErrors);
  const step2 = useFieldErrors<CheckScaleFormEditableField>(step2Errors, step2ServerErrors);
  const { change: changeStep1 } = step1;
  const { change: changeStep2 } = step2;

  const setValue = useCallback(
    <K extends keyof CheckScaleFormValues>(key: K, value: CheckScaleFormValues[K]) => {
      setValues((prev) => ({ ...prev, [key]: value }));
      if (key in RETURN_FIELD_ERROR_KEY) {
        changeStep1(RETURN_FIELD_ERROR_KEY[key as keyof typeof RETURN_FIELD_ERROR_KEY]);
      } else {
        changeStep2(key as CheckScaleFormEditableField);
      }
    },
    [changeStep1, changeStep2],
  );

  const applyFieldErrors = (errors: FieldError[]) => {
    const mapped: Record<string, string> = {};
    const unplaced: string[] = [];
    for (const err of errors) {
      const key = mapBackendField(err.field);
      if (key) {
        mapped[key] = mapped[key] ? `${mapped[key]} ${err.message}` : err.message;
      } else if (err.message) {
        unplaced.push(err.message);
      }
    }
    setStep1ServerErrors(mapped);
    // Placed errors show under their fields; only what names no field goes to the banner.
    setServerError(unplaced.join(' '));
    if (Object.keys(mapped).length > 0) {
      scrollToError();
    }
  };

  /** Step 1's "Next": validate the DDN/DDV pairs here, then against HBS. */
  const onNext = async () => {
    if (!step1.submit()) {
      scrollToError();
      return;
    }

    setServerError('');
    const payload: CheckScaleValidationRequest =
      values.returnType === 'Log Tally'
        ? {
            chkLogTallyDocNo: values.checkDdn || undefined,
            chkLogTallyVer: values.checkDdv ? Number.parseInt(values.checkDdv, 10) : undefined,
            orgLogTallyDocNo: values.originalDdn || undefined,
            orgLogTallyVer: values.originalDdv ? Number.parseInt(values.originalDdv, 10) : undefined,
          }
        : {
            chkSampleLogTallyDocNo: values.checkDdn || undefined,
            chkSampleLogTallyVer: values.checkDdv ? Number.parseInt(values.checkDdv, 10) : undefined,
            orgSampleLogTallyDocNo: values.originalDdn || undefined,
            orgSampleLogTallyVer: values.originalDdv ? Number.parseInt(values.originalDdv, 10) : undefined,
          };

    setStep1ServerErrors({});
    setIsValidating(true);
    try {
      const token = await userToken();
      const res = await API.checkScale.validateCheckScale(payload, token);

      if (res?.ok) {
        setApiResponse(res);
        setServerError('');
        setStep1ServerErrors({});
        // Step 2 opens fresh: nothing left yet, nothing saved yet.
        setStep2ServerErrors({});
        step2.reset();
      } else {
        applyFieldErrors(res?.errors ?? []);
        setApiResponse(null);
      }
    } catch (err) {
      setServerError(extractApiError(err, 'Validation failed'));
      setApiResponse(null);
    } finally {
      setIsValidating(false);
    }
  };

  /** The dialog's step-2 "Back": return to step 1 with its entries kept. */
  const onBack = () => {
    setApiResponse(null);
    setServerError('');
  };

  /** Step 2's create: validate the outcome fields, then POST the check scale. */
  const onCreate = async () => {
    if (!step2.submit()) {
      scrollToError();
      return;
    }
    setServerError('');

    const isSample = values.returnType === 'Sample Log Tally';
    const ddn = values.checkDdn || undefined;
    const ddv = values.checkDdv ? Number.parseInt(values.checkDdv, 10) : undefined;
    const orgDdn = values.originalDdn || undefined;
    const orgDdv = values.originalDdv ? Number.parseInt(values.originalDdv, 10) : undefined;

    const payload: CheckScaleCreateRequest = {
      checkScaleTypeCode: values.checkScaleType,
      followedGoodPracticeInd: values.followedGoodPractices === 'Yes' ? 'Y' : 'N',
      originalWithinStandardInd: values.originalWithinStandard === 'Yes' ? 'Y' : 'N',
      chkScalerCommentTxt: values.comment || undefined,
      originalScaleNetValue: Number.parseFloat(values.originalNetValue),
      checkScaleNetValue: Number.parseFloat(values.checkNetValue),
      ...(isSample
        ? {
            chkSampleLogTallyDocNo: ddn,
            chkSampleLogTallyVer: ddv,
            orgSampleLogTallyDocNo: orgDdn,
            orgSampleLogTallyVer: orgDdv,
          }
        : {
            chkLogTallyDocNo: ddn,
            chkLogTallyVer: ddv,
            orgLogTallyDocNo: orgDdn,
            orgLogTallyVer: orgDdv,
          }),
    };

    setStep2ServerErrors({});
    setIsSaving(true);
    try {
      const token = await userToken();
      const res = await API.checkScale.createCheckScale(payload, token);

      // Drop the cached tab lists so the scaler + scale site Check Scales tabs show the new row on return.
      queryClient.removeQueries({ queryKey: ['scaler-check-scales'] });
      queryClient.removeQueries({ queryKey: ['scale-site-check-scales'] });

      onCreated(String(res.checkScaleId));
    } catch (err) {
      const typeFieldError = extractFieldErrors(err).find((fe) => fe.field === 'checkScaleTypeCode');
      if (typeFieldError) {
        // Under Check Scale Type, not in the banner.
        setStep2ServerErrors({ checkScaleType: typeFieldError.message });
        setServerError('');
        scrollToError();
      } else {
        setServerError(extractApiError(err, 'Save failed'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!apiResponse) {
      return;
    }
    const src = (apiResponse.checkScale || apiResponse.data || apiResponse || {}) as CheckScaleApiSource;
    setValues((prev) => mergeApiValues(prev, src));
  }, [apiResponse]);

  const speciesRows = useMemo(() => {
    if (!apiResponse) {
      return [];
    }
    const src = (apiResponse.checkScale || apiResponse.data || apiResponse || {}) as CheckScaleApiSource;
    const arr = src.speciesSummary ?? [];
    return (arr || []).map((row, index: number) => ({
      id: `${row.speciesCode ?? 'UNK'}-${row.speciesGrade ?? 'UNK'}-${row.productCode ?? 'UNK'}-${index}`,
      species: describeCode(speciesLov, row.speciesCode),
      speciesGrade: describeCode(gradeLov, row.speciesGrade),
      productCode: describeCode(productLov, row.productCode),
      orgPieces: row.orgPieces ?? null,
      orgNetVolume: formatNetVolume(row.orgNetVolume) || null,
      chkPieces: row.chkPieces ?? null,
      chkNetVolume: formatNetVolume(row.chkNetVolume) || null,
    }));
  }, [apiResponse, speciesLov, productLov, gradeLov]);

  const handleFormChange = (field: CheckScaleFormEditableField, value: string) => {
    setValue(field, value as CheckScaleFormValues[typeof field]);
  };

  return {
    values,
    setValue,
    checkScaleTypeOptions,
    /** Step 1's errors to show, keyed by RETURN_FIELD_ERROR_KEY. */
    fieldErrors: step1.shown as Record<string, string>,
    /** For a step 1 field's onBlur, by its error key. */
    leaveReturnField: step1.leave,
    /** Step 2's errors to show. */
    formErrors: step2.shown as CheckScaleFormErrors,
    /** For a step 2 field's onBlur. */
    leaveFormField: step2.leave,
    serverError,
    /** Step 2 once validation resolved the pairs. */
    onStepTwo: apiResponse !== null,
    checkScaleNumber: apiResponse?.ckscNumber ?? apiResponse?.data?.ckscNumber ?? '',
    speciesRows,
    isValidating,
    isSaving,
    onNext,
    onBack,
    onCreate,
    handleFormChange,
  };
};

export type CheckScaleCreateFlow = ReturnType<typeof useCheckScaleCreate>;
