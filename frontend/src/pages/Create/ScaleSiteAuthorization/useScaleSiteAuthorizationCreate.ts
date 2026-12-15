import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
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

  // A failed save (the banner) is kept apart from the form's own rules, which are worked out from the
  // values on every render and shown as nr-cbr shows them (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [conditions, setConditions] = useState<ScaleAuthCondition[]>([]);

  // The form's own rules, applied to the values as they are now.
  const validation = useMemo(
    () =>
      validateScaleSiteAuthorizationBasics({
        scaleSiteNumber,
        effectiveDate,
        expiryDate,
        expectedAnnualScaleVolume,
      }),
    [scaleSiteNumber, effectiveDate, expiryDate, expectedAnnualScaleVolume],
  );
  const { shown, leave, change, submit } = useFieldErrors<string>(validation.nextErrors, serverErrors);
  const fieldErrors = shown as Record<string, string>;

  const onSaveRecord = async () => {
    setFormError(null);
    setServerErrors({});
    const fieldsOk = submit();
    if (!fieldsOk || validation.formError) {
      scrollToError();
      return;
    }

    const expectedVolume = Number(expectedAnnualScaleVolume);
    if (!Number.isFinite(expectedVolume)) {
      setServerErrors({ expectedAnnualScaleVolume: 'Expected Annual Scale Volume must be a number.' });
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

  const showError = (key: string) => Boolean(fieldErrors[key]);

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
    /** For a field's change: drops the server's message about its old value. */
    clearFieldError: change,
    /** For a field's blur: its error shows from now on. */
    leaveField: leave,
    showError,
    isSubmitting,
    conditions,
    setConditions,
    onSaveRecord,
  };
};

export type ScaleSiteAuthorizationCreateState = ReturnType<typeof useScaleSiteAuthorizationCreate>;
