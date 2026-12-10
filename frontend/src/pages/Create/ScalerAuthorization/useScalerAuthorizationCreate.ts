import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import {
  resolveServerFieldErrors,
  SCALER_AUTHORIZATION_SERVER_FIELDS,
  validateScalerAuthorization,
} from '@/pages/authorizations/authorizationValidation';
import { useSelectedScaleSites } from '@/pages/authorizations/useSelectedScaleSites';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type {
  ScaleAuthCondition,
  ScalerAuthorizationCreateRequest,
} from '@/services/scalerAuthorizations.service';
import { detached } from '@/utils/detached';
import { filterScalerAuthorizationJobFunctions } from '@/utils/scalerAuthorizationJobFunctions';
import { scrollToError } from '@/utils/scrollToError';

type Options = {
  /** The licence the form opens with: the page's `?scalerLicenceNo=`, set by the Scaler record's Add Authorization. */
  initialScalerLicenceNo?: string;
  /** Called with the new authorization's id once it is saved; the caller decides where to go. */
  onCreated: (scalerAuthorizationId: number) => void;
};

/**
 * The Add Scaler Authorization page's state, validation and save (`/scaler-authorizations/create`,
 * reached from the Create menu and from the record tabs' "Add Authorization").
 *
 * One step: every section is on the page from the start, and its LOVs load with it. Legacy split the
 * form at "Add Conditions" only because Struts round-tripped each list add; here Save validates the
 * whole form in one pass.
 */
export const useScalerAuthorizationCreate = ({ initialScalerLicenceNo = '', onCreated }: Options) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [scalerLicenceNo, setScalerLicenceNo] = useState(() => initialScalerLicenceNo.trim());
  const [effectiveDate, setEffectiveDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [regDist, setRegDist] = useState('');
  const [districtWideInd, setDistrictWideInd] = useState<'' | 'Y' | 'N'>('');

  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [conditions, setConditions] = useState<ScaleAuthCondition[]>([]);

  const scaleSitesState = useSelectedScaleSites(userToken);
  const { scaleSites } = scaleSitesState;

  const [jobFunctionOptions, setJobFunctionOptions] = useState<StaticLov[]>([]);
  const [selectedJobFunctions, setSelectedJobFunctions] = useState<StaticLov[]>([]);
  const [authForestProducts, setAuthForestProducts] = useState<StaticLov[]>([]);
  const [selectedForestProducts, setSelectedForestProducts] = useState<StaticLov[]>([]);

  // Reg / Dist must be a current district; skipped while the list loads (the server still checks).
  const districts = useCurrentDistricts();
  const referenceData = { currentDistricts: districts.ready ? districts.options : undefined };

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
    }, referenceData);

  // The job function and special forest product choices load with the page.
  useEffect(() => {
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

    detached(loadLovs());

    return () => {
      isMounted = false;
    };
  }, [userToken]);

  const onSaveRecord = async () => {
    setSubmitAttempted(true);
    const result = validate();
    setFieldErrors(result.nextErrors);
    setFormError(result.formError);
    if (!result.ok) {
      scrollToError();
      return;
    }

    // Backstops for the rules `validate` already applies: each shows under its own field, not as a banner.
    const orgUnitNo = Number(regDist);
    const selectedJobFunctionCodes = (selectedJobFunctions ?? [])
      .map((item) => String(item.code ?? ''))
      .filter(Boolean);
    const backstop: Record<string, string> = {};
    if (!Number.isFinite(orgUnitNo)) {
      backstop.regDist = 'Reg / Dist must be a valid number.';
    }
    if (selectedJobFunctionCodes.length === 0) {
      backstop.jobFunctions = 'At least one Job Function is required.';
    }
    if (districtWideInd === 'N' && scaleSites.length === 0) {
      backstop.scaleSites = 'At least one Scale Site is required when District Wide is No.';
    }
    if (Object.keys(backstop).length > 0) {
      setFieldErrors(backstop);
      scrollToError();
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
        // The Scale Site record's Authorized Scalers tab lists them too (keyed by site, so by prefix).
        queryClient.removeQueries({ queryKey: ['scale-site-authorized-scalers'] });
        onCreated(created.scalerAuthorizationId);
        return;
      }
    } catch (error) {
      const resolved = resolveServerFieldErrors(
        error,
        'Could not create scaler authorization.',
        SCALER_AUTHORIZATION_SERVER_FIELDS,
      );
      setFieldErrors(resolved.fieldErrors);
      setFormError(resolved.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const showError = (key: string) => submitAttempted && Boolean(fieldErrors[key]);

  return {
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
    conditions,
    setConditions,
    scaleSitesState,
    jobFunctionOptions,
    selectedJobFunctions,
    setSelectedJobFunctions,
    authForestProducts,
    selectedForestProducts,
    setSelectedForestProducts,
    onSaveRecord,
  };
};

export type ScalerAuthorizationCreateState = ReturnType<typeof useScalerAuthorizationCreate>;
