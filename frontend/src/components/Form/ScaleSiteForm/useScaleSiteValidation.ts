import { useCallback, useMemo } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { useLovOptions } from '@/hooks/useLovOptions';
import API from '@/services/APIs';
import type { ScaleMethodTypeLov } from '@/services/lov.service';

import type { ScaleSiteFormValues, ScaleSiteSiteTypeOption } from './index';
import { toSiteTypeSelectOptions, validateScaleSiteForm } from './logic';

/**
 * What the Scale Site form needs from outside its values, for create and edit alike: the site type
 * list, and the form's own rules applied to the values as they are now. Save refuses a Reg / Dist or
 * site type no longer offered; each check waits for its list to load.
 */
export const useScaleSiteValidation = (values: ScaleSiteFormValues) => {
  const { userToken } = useAuth();

  const loadScaleMethodTypes = useCallback(async () => {
    const token = await userToken();
    return API.lov.getScaleMethodTypeLov(undefined, token);
  }, [userToken]);

  const {
    data: scaleMethodTypes,
    isLoading: isLoadingSiteTypes,
    error: siteTypesError,
  } = useLovOptions<ScaleMethodTypeLov>(loadScaleMethodTypes, {
    cacheKey: 'scale-method-type-lov',
    errorMessage: 'Could not load site type options.',
  });

  const siteTypeOptions: ScaleSiteSiteTypeOption[] = useMemo(
    () =>
      (scaleMethodTypes ?? [])
        .filter((m): m is { code: string; description: string } => Boolean(m.code && m.description))
        .map((m) => ({ code: m.code, description: m.description })),
    [scaleMethodTypes],
  );

  const districts = useCurrentDistricts();
  const siteTypesReady = !isLoadingSiteTypes && !siteTypesError;
  const validationOptions = useMemo(
    () => ({
      currentDistricts: districts.ready ? districts.options : undefined,
      currentSiteTypes: siteTypesReady ? toSiteTypeSelectOptions(siteTypeOptions) : undefined,
    }),
    [districts.ready, districts.options, siteTypesReady, siteTypeOptions],
  );

  const validation = useMemo(() => validateScaleSiteForm(values, validationOptions), [values, validationOptions]);

  return { siteTypeOptions, isLoadingSiteTypes, siteTypesError, validation };
};
