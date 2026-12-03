import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import {
  validateScalerAuthorization,
  validateScalerAuthorizationBasics,
} from '@/pages/authorizations/authorizationValidation';
import { useSelectedScaleSites } from '@/pages/authorizations/useSelectedScaleSites';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type {
  ScaleAuthCondition,
  ScalerAuthorizationCreateRequest,
} from '@/services/scalerAuthorizations.service';
import { extractApiError } from '@/utils/extractApiError';
import { filterScalerAuthorizationJobFunctions } from '@/utils/scalerAuthorizationJobFunctions';
import { scrollToError } from '@/utils/scrollToError';

type Options = {
  /** The licence the form opens with: the page's `?scalerLicenceNo=`, or the scaler record the dialog is on. */
  initialScalerLicenceNo?: string;
  /** Called with the new authorization's id once it is saved; the caller decides where to go. */
  onCreated: (scalerAuthorizationId: number) => void;
};

/**
 * The Scaler Authorization create form's state, validation and save — shared by the create page
 * (`/scaler-authorizations/create`) and the Add Scaler Authorization dialog on the record tabs, so
 * both send the same payload through the same rules.
 *
 * Two stages, as the page always had: the basics, validated by "Add Conditions" before the job
 * functions, special forest products, scale sites and conditions are shown (and their LOVs loaded);
 * then the save, which validates the whole form.
 */
export const useScalerAuthorizationCreate = ({ initialScalerLicenceNo = '', onCreated }: Options) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [authorizationNumber] = useState('');
  const [scalerLicenceNo, setScalerLicenceNo] = useState(() => initialScalerLicenceNo.trim());
  const [effectiveDate, setEffectiveDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [regDist, setRegDist] = useState('');
  const [districtWideInd, setDistrictWideInd] = useState<'' | 'Y' | 'N'>('');

  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConditions, setShowConditions] = useState(false);

  const [conditions, setConditions] = useState<ScaleAuthCondition[]>([]);

  const scaleSitesState = useSelectedScaleSites(userToken);
  const { scaleSites } = scaleSitesState;

  const [jobFunctionOptions, setJobFunctionOptions] = useState<StaticLov[]>([]);
  const [selectedJobFunctions, setSelectedJobFunctions] = useState<StaticLov[]>([]);
  const [authForestProducts, setAuthForestProducts] = useState<StaticLov[]>([]);
  const [selectedForestProducts, setSelectedForestProducts] = useState<StaticLov[]>([]);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev || !Object.hasOwn(prev, key)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const validate = () =>
    validateScalerAuthorization({
      scalerLicenceNo,
      effectiveDate,
      expiryDate,
      regDist,
      districtWideInd,
      selectedJobFunctions,
      scaleSites,
      selectedForestProducts,
    });

  // Lightweight validation used before opening the Conditions section
  const validateBasics = () =>
    validateScalerAuthorizationBasics({
      scalerLicenceNo,
      effectiveDate,
      expiryDate,
      regDist,
      districtWideInd,
    });

  const onAddConditions = async () => {
    setSubmitAttempted(true);
    const result = validateBasics();
    setFieldErrors(result.nextErrors);
    setFormError(result.formError);
    if (!result.ok) {
      scrollToError();
      return;
    }
    setShowConditions(true);
  };

  useEffect(() => {
    if (!showConditions) {
      return;
    }

    let isMounted = true;

    const loadLovs = async () => {
      const token = await userToken();
      const [forestProductsResult, jobFuncsResult] = await Promise.allSettled([
        API.lov.getStaticLov({ tableKey: 'SCALE_PRODUCT_CODE' }, token),
        API.lov.getStaticLov({ tableKey: 'SCALE_METHOD_TYPE_CODE' }, token),
      ]);

      if (!isMounted) {
        return;
      }
      setAuthForestProducts(
        forestProductsResult.status === 'fulfilled' ? (forestProductsResult.value ?? []) : [],
      );
      setJobFunctionOptions(
        filterScalerAuthorizationJobFunctions(
          jobFuncsResult.status === 'fulfilled' ? (jobFuncsResult.value ?? []) : [],
        ),
      );
    };

    loadLovs();

    return () => {
      isMounted = false;
    };
  }, [showConditions, userToken]);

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
      .filter(Boolean);

    if (selectedJobFunctionCodes.length === 0) {
      setFormError('At least one Job Function is required.');
      return;
    }

    if (districtWideInd === 'N' && scaleSites.length === 0) {
      setFormError('At least one Scale Site is required when District Wide is No.');
      return;
    }

    try {
      setIsSubmitting(true);
      const token = await userToken();
      // No per-input preload: controls will be disabled via `isSubmitting`.
      const basePayload = {
        scalerLicenceNo: scalerLicenceNo.trim(),
        orgUnitNo,
        districtWideInd: districtWideInd as 'Y' | 'N',
        authorizationEffectiveDate: effectiveDate,
        authorizationExpiryDate: expiryDate,
        jobFunctions: selectedJobFunctionCodes,
        authForestProducts: selectedForestProducts.map((item) => String(item.code ?? '')).filter(Boolean),
        conditions: conditions
          .filter((item) => item.scaleAuthConditionId != null)
          .map((item) => ({
            scaleAuthConditionId: item.scaleAuthConditionId ?? null,
            scaleConditionClassCode: item.scaleConditionClassCode ?? 'SCA',
          })),
      } as ScalerAuthorizationCreateRequest;

      const payload: ScalerAuthorizationCreateRequest = {
        ...basePayload,
        ...(districtWideInd === 'N' ? { scaleSites: scaleSites.map((item) => item.scaleSiteIdNmbr) } : {}),
      };

      const created = await API.scalerAuthorizations.createScalerAuthorization(payload, token);
      if (created?.scalerAuthorizationId) {
        setFormError(null);
        // The global query config sets refetchOnMount:false + a 3h staleTime, so a plain
        // invalidate won't refetch the (now-inactive) list on the way back. Drop the cached
        // authorization lists so the scaler's Authorizations tab and the Work Bench refetch
        // and show the new record when the user returns.
        queryClient.removeQueries({ queryKey: ['scaler-authorizations', scalerLicenceNo.trim()] });
        queryClient.removeQueries({ queryKey: ['workbench', 'scaler-authorizations'] });
        onCreated(created.scalerAuthorizationId);
        return;
      }
    } catch (error) {
      setFormError(extractApiError(error, 'Could not create scaler authorization.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const showError = (key: string) => submitAttempted && Boolean(fieldErrors[key]);

  return {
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
    onAddConditions,
    onSaveRecord,
  };
};

export type ScalerAuthorizationCreateState = ReturnType<typeof useScalerAuthorizationCreate>;
