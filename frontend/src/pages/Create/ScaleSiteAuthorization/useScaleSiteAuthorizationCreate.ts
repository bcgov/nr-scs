import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import { validateScaleSiteAuthorizationBasics } from '@/pages/authorizations/authorizationValidation';
import API from '@/services/APIs';
import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';
import { extractApiError } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';

type Options = {
  /** The site the form opens with: the page's `?scaleSiteIdNmbr=`, set by the Scale Site record's Add Authorization. */
  initialScaleSiteIdNmbr?: string;
  /** Called with the new authorization's id once it is saved; the caller decides where to go. */
  onCreated: (scaleSiteAuthorizationId: number) => void;
};

/**
 * The Add Scale Site Authorization page's state, validation and save (`/scale-site-authorizations/create`,
 * reached from the Create menu and from the Scale Site record's "Add Authorization").
 *
 * One step: the authorization and its conditions are on the page together, and Save validates the form
 * in one pass (legacy's "Add Conditions" step is gone).
 */
export const useScaleSiteAuthorizationCreate = ({ initialScaleSiteIdNmbr = '', onCreated }: Options) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [scaleSiteNumber, setScaleSiteNumber] = useState(() => initialScaleSiteIdNmbr.trim().toUpperCase());
  const [effectiveDate, setEffectiveDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [expectedAnnualScaleVolume, setExpectedAnnualScaleVolume] = useState('');

  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [conditions, setConditions] = useState<ScaleAuthCondition[]>([]);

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

  const validateBasics = () =>
    validateScaleSiteAuthorizationBasics({
      scaleSiteNumber,
      effectiveDate,
      expiryDate,
      expectedAnnualScaleVolume,
    });

  const onSaveRecord = async () => {
    setSubmitAttempted(true);
    const result = validateBasics();
    setFieldErrors(result.nextErrors);
    setFormError(result.formError);
    if (!result.ok) {
      scrollToError();
      return;
    }

    const expectedVolume = Number(expectedAnnualScaleVolume);
    if (!Number.isFinite(expectedVolume)) {
      setFieldErrors((prev) => ({
        ...prev,
        expectedAnnualScaleVolume: 'Expected Annual Scale Volume must be a number.',
      }));
      return;
    }

    try {
      setIsSubmitting(true);
      const token = await userToken();
      const payload = {
        scaleSiteIdNmbr: scaleSiteNumber.trim().toUpperCase(),
        authorizationEffectiveDate: effectiveDate,
        authorizationExpiryDate: expiryDate,
        expectedScaleVolume: expectedVolume,
        conditions: conditions
          .filter((item) => item.scaleAuthConditionId)
          .map((item) => ({
            scaleAuthConditionId: item.scaleAuthConditionId ?? null,
            scaleConditionClassCode: item.scaleConditionClassCode ?? 'SIA',
          })),
      };

      const created = await API.scaleSiteAuthorizations.createScaleSiteAuthorization(payload, token);
      if (created?.scaleSiteAuthorizationId) {
        setFormError(null);
        // The global query config sets refetchOnMount:false + a 3h staleTime, so a plain
        // invalidate won't refetch the (now-inactive) list on the way back. Drop the cached
        // authorization lists so the scale site's Authorizations tab and the Work Bench refetch
        // and show the new record when the user returns.
        //
        // Removed by prefix rather than by site number: the tab keys its list off the
        // `/scale-sites/view/{id}` URL param while this form keys off the uppercased payload, so
        // an exact key can miss on case. Extra sites dropped from cache just refetch once.
        queryClient.removeQueries({ queryKey: ['scale-site-authorizations'] });
        queryClient.removeQueries({ queryKey: ['workbench', 'scale-site-authorizations'] });
        onCreated(created.scaleSiteAuthorizationId);
        return;
      }
    } catch (error) {
      setFormError(extractApiError(error, 'Could not create scale site authorization.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const showError = (key: string) => submitAttempted && Boolean(fieldErrors[key]);

  return {
    scaleSiteNumber,
    setScaleSiteNumber,
    effectiveDate,
    setEffectiveDate,
    expiryDate,
    setExpiryDate,
    expectedAnnualScaleVolume,
    setExpectedAnnualScaleVolume,
    formError,
    fieldErrors,
    clearFieldError,
    showError,
    isSubmitting,
    conditions,
    setConditions,
    onSaveRecord,
  };
};

export type ScaleSiteAuthorizationCreateState = ReturnType<typeof useScaleSiteAuthorizationCreate>;
