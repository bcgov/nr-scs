import { useCallback, useMemo } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import { useLovOptions } from '@/hooks/useLovOptions';
import API from '@/services/APIs';
import type { RegionDistrictLov } from '@/services/lov.service';
import type { SelectOption } from '@/utils/selectOptions';

/** The cache key DistrictSelect and form validation share (one request, one list). */
export const REGION_DISTRICT_LOV = 'region-district-lov:no-rollup';

export interface CurrentDistricts {
  /** The current districts (`/region-district-lov`, scs_reg_dist_lov_vw) as select options. */
  options: SelectOption[];
  isLoading: boolean;
  error: string | null;
  /**
   * The list is loaded and usable. Pass `ready ? options : undefined` to `selectFieldError`, so a
   * slow or failed load skips the currency check instead of refusing every district.
   */
  ready: boolean;
}

/**
 * The current districts — the options DistrictSelect lists — from the same cached LOV, for a form to
 * validate its Reg / Dist with (`selectFieldError(values.regDist, ready ? options : undefined, …)`).
 */
/** A parsed JSON scalar as text: a string as is, a number or boolean printed, anything else blank. */
const scalarText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
};

export const useCurrentDistricts = ({ enabled = true }: { enabled?: boolean } = {}): CurrentDistricts => {
  const { userToken } = useAuth();

  const loadDistricts = useCallback(async () => {
    const token = await userToken();
    return API.lov.getRegionDistrictLov(undefined, token);
  }, [userToken]);

  const { data, isLoading, error } = useLovOptions<RegionDistrictLov>(loadDistricts, {
    enabled,
    errorMessage: 'Could not load districts.',
    cacheKey: REGION_DISTRICT_LOV,
  });

  // Keyed on the list's content, not its identity, so `options` stays referentially stable across
  // renders: forms put it in effect dependencies (re-validating on change), and a new array each
  // render would re-run them forever.
  const signature = JSON.stringify(data.map((opt) => [opt.code, opt.description]));
  const options = useMemo<SelectOption[]>(
    () =>
      (JSON.parse(signature) as [unknown, unknown][])
        .filter(([code]) => code)
        .map(([code, description]) => ({
          value: scalarText(code).trim().toUpperCase(),
          text: scalarText(description).trim(),
        })),
    [signature],
  );

  return { options, isLoading, error, ready: !isLoading && !error && options.length > 0 };
};
