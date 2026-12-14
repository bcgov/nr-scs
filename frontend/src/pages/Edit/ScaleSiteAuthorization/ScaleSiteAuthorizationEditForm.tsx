import { Certificate, Location } from '@carbon/icons-react';
import { Form, InlineNotification, TextArea, TextInput } from '@carbon/react';
import { useQueryClient } from '@tanstack/react-query';
import { type FC, useMemo, useState } from 'react';

import DateInput from '@/components/core/DateInput';
import { type PageEditBinding, usePageEditForm } from '@/components/core/PageEditActions/usePageEdit';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import ScaleSiteCombo from '@/components/core/ScaleSiteCombo';
import StatusTag from '@/components/core/StatusTag';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import {
  toOutcome,
  validateScaleSiteAuthorizationBasics,
} from '@/pages/authorizations/authorizationValidation';
import API from '@/services/APIs';
import type { ScaleAuthCondition } from '@/services/scalerAuthorizations.service';
import type {
  ScaleSiteAuthorizationDetail,
  ScaleSiteAuthorizationUpdateRequest,
} from '@/services/scaleSiteAuthorizations.service';
import type { ScaleSiteSearchResult } from '@/services/scaleSites.service';
import { extractApiError } from '@/utils/extractApiError';
import { requiredLabelIf } from '@/utils/requiredLabel';
import { scrollToError } from '@/utils/scrollToError';

import './index.scss';

type Props = {
  /** The id the update is PUT to (the route's). */
  scaleSiteAuthorizationId: number;
  /** The record as the view loaded it; the form is seeded from it each time it opens. */
  record: ScaleSiteAuthorizationDetail;
  /** The Scale Site card's read-only values: the site the record names, as the view resolved it. */
  scaleSite: ScaleSiteSearchResult | null;
  /** The page's title-bar Cancel / Save changes: Save changes runs this form's save. */
  pageEdit: PageEditBinding;
  /** After a successful save: back to the values, fresh. */
  onSaved: (updated: ScaleSiteAuthorizationDetail) => void | Promise<void>;
};

const text = (value?: string | number | null) => (value === null || value === undefined ? '' : String(value));

/**
 * The Scale Site Authorization's edit in place (nr-cbr's pattern), formerly the separate edit page. One
 * PUT saves the whole record, so "Edit Scale Site Authorization" turns every card into its inputs
 * together — the site # where it stood in Scale Site, the authorization's fields and the conditions —
 * its Cancel / Save changes being the page's, in the title bar (`pageEdit`). The state, validation and
 * payload are the edit page's, unchanged.
 */
const ScaleSiteAuthorizationEditForm: FC<Props> = ({
  scaleSiteAuthorizationId,
  record,
  scaleSite,
  pageEdit,
  onSaved,
}) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [scaleSiteNumber, setScaleSiteNumber] = useState(() => text(record.scaleSiteIdNmbr));
  const [effectiveDate, setEffectiveDate] = useState(() => text(record.authorizationEffectiveDate));
  const [expiryDate, setExpiryDate] = useState(() => text(record.authorizationExpiryDate));
  const [expectedAnnualScaleVolume, setExpectedAnnualScaleVolume] = useState(() =>
    record.expectedScaleVolume == null ? '' : String(record.expectedScaleVolume),
  );
  const [cancellationDate, setCancellationDate] = useState(() => text(record.cancellationDate));
  const [cancellationReasonTxt, setCancellationReasonTxt] = useState(() =>
    text(record.cancellationReasonTxt),
  );
  const [conditions, setConditions] = useState<ScaleAuthCondition[]>(() => record.conditions ?? []);

  // A failed save (the banner) is kept apart from the form's own rules, which are worked out from the
  // values on every render and shown as nr-cbr shows them (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const letterExists = Boolean(record.letterExists);
  // A letter locks the authorization and nothing is validated then, so no asterisks.
  const label = (text: string) =>
    requiredLabelIf(!letterExists, text, 'scale-site-authorization-create__required');

  // The form's own rules, applied to the values as they are now. Once a letter exists the
  // authorization is locked, so there is nothing left to validate.
  const validation = useMemo(
    () =>
      letterExists
        ? toOutcome({})
        : validateScaleSiteAuthorizationBasics({
            scaleSiteNumber,
            effectiveDate,
            expiryDate,
            expectedAnnualScaleVolume,
          }),
    [letterExists, scaleSiteNumber, effectiveDate, expiryDate, expectedAnnualScaleVolume],
  );
  const { shown, leave, change, submit } = useFieldErrors<string>(validation.nextErrors, serverErrors);
  const fieldErrors = shown as Record<string, string>;
  /** For a field's change: drops the server's message about its old value. */
  const clearFieldError = change;

  const onSaveRecord = async () => {
    setFormError(null);
    setServerErrors({});
    const fieldsOk = submit();
    if (!fieldsOk || validation.formError) {
      scrollToError();
      return;
    }

    const expectedVolume =
      expectedAnnualScaleVolume.trim().length > 0 ? Number(expectedAnnualScaleVolume) : null;

    if (!letterExists && expectedVolume != null && !Number.isFinite(expectedVolume)) {
      setServerErrors({ expectedAnnualScaleVolume: 'Expected Annual Scale Volume must be a number.' });
      return;
    }

    try {
      setIsSubmitting(true);
      const token = await userToken();
      const payload: ScaleSiteAuthorizationUpdateRequest = {
        scaleSiteIdNmbr: scaleSiteNumber.trim().toUpperCase(),
        authorizationEffectiveDate: effectiveDate,
        authorizationExpiryDate: expiryDate,
        expectedScaleVolume: expectedVolume ?? 0,
        conditions: conditions
          .filter((item) => item.scaleAuthConditionId)
          .map((item) => ({
            scaleAuthConditionId: item.scaleAuthConditionId ?? null,
            scaleConditionClassCode: item.scaleConditionClassCode ?? 'SIA',
          })),
        cancellationDate: cancellationDate || undefined,
        cancellationReasonTxt: cancellationReasonTxt || undefined,
      };

      const updated = await API.scaleSiteAuthorizations.updateScaleSiteAuthorization(
        scaleSiteAuthorizationId,
        payload,
        token,
      );
      if (updated?.scaleSiteAuthorizationId) {
        setFormError(null);
        // refetchOnMount:false + a 3h staleTime means the inactive list won't refetch on the way
        // back, so drop the cached authorization lists to surface the edited record (e.g. a newly
        // added Cancellation Date) on return. Prefix removal — see the Create page for why.
        queryClient.removeQueries({ queryKey: ['scale-site-authorizations'] });
        queryClient.removeQueries({ queryKey: ['workbench', 'scale-site-authorizations'] });
        await onSaved(updated);
        return;
      }
    } catch (error) {
      setFormError(extractApiError(error, 'Could not update scale site authorization.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  usePageEditForm(pageEdit, () => void onSaveRecord(), isSubmitting);

  const showError = (key: string) => Boolean(fieldErrors[key]);

  return (
    <Form
      onSubmit={(e) => e.preventDefault()}
      className="record-edit scale-site-authorization-edit"
      data-testid="scale-site-authorization-edit-form"
    >
      <fieldset disabled={isSubmitting} className="scale-site-authorization-edit__fieldset">
        <div className="record-page__pane">
          {formError ? (
            <InlineNotification
              kind="error"
              lowContrast
              hideCloseButton
              title="Unable to save scale site authorization"
              subtitle={formError}
            />
          ) : null}

          <RecordCard title="Scale Site" icon={Location} testId="scale-site-authorization-site">
            <div className="criteria-grid">
              {/* Once a letter exists only the cancellation fields can change: every other value reads as a
                  ReadOnlyField, its id kept for the E2E suite. */}
              {letterExists ? (
                <ReadOnlyField label="Scale Site #" valueId="scale-site-number" value={scaleSiteNumber} />
              ) : (
                <div onBlur={() => leave('scaleSiteNumber')}>
                  <ScaleSiteCombo
                    id="scale-site-number"
                    titleText={label('Scale Site #')}
                    value={scaleSiteNumber}
                    onChange={(value) => {
                      setScaleSiteNumber(value);
                      clearFieldError('scaleSiteNumber');
                    }}
                    invalid={Boolean(fieldErrors.scaleSiteNumber)}
                    invalidText={fieldErrors.scaleSiteNumber}
                  />
                </div>
              )}
              <ReadOnlyField
                label="Scale Site Name"
                valueId="scale-site-name"
                value={text(scaleSite?.siteName)}
              />
              <ReadOnlyField label="Region" valueId="scale-site-region" value={text(scaleSite?.region)} />
              <ReadOnlyField
                label="District"
                valueId="scale-site-district"
                value={text(scaleSite?.district)}
              />
              <ReadOnlyField
                label="Site Type"
                valueId="scale-site-type"
                value={text(scaleSite?.methodTypeCodeName)}
              />
            </div>
          </RecordCard>

          <RecordCard
            title="Scale Site Authorization"
            icon={Certificate}
            testId="scale-site-authorization-details"
          >
            <div className="criteria-grid">
              <ReadOnlyField
                label="Authorization #"
                valueId="authorization-number"
                value={text(record.scaleSiteAuthorizationId)}
              />
              <ReadOnlyField
                label="Status"
                valueId="status"
                value={record.status ? <StatusTag status={record.status} /> : null}
              />

              {letterExists ? (
                <>
                  <ReadOnlyField label="Effective Date" valueId="effective-date" value={effectiveDate} />
                  <ReadOnlyField label="Expiry Date" valueId="expiry-date" value={expiryDate} />
                  <ReadOnlyField
                    label="Expected Annual Scale Volume"
                    valueId="expected-annual-scale-volume"
                    value={expectedAnnualScaleVolume}
                  />
                </>
              ) : (
                <>
                  <div onBlur={() => leave('effectiveDate')}>
                    <DateInput
                      id="effective-date"
                      value={effectiveDate}
                      onChange={(v: string) => {
                        setEffectiveDate(v);
                        clearFieldError('effectiveDate');
                        clearFieldError('expiryDate');
                      }}
                      placeholder="YYYY-MM-DD"
                      ariaLabel="Effective Date"
                      labelText={label('Effective Date')}
                      hideLabel={false}
                      invalid={Boolean(fieldErrors.effectiveDate)}
                      invalidText={fieldErrors.effectiveDate}
                    />
                  </div>

                  <div onBlur={() => leave('expiryDate')}>
                    <DateInput
                      id="expiry-date"
                      value={expiryDate}
                      onChange={(v: string) => {
                        setExpiryDate(v);
                        clearFieldError('expiryDate');
                        clearFieldError('effectiveDate');
                      }}
                      placeholder="YYYY-MM-DD"
                      ariaLabel="Expiry Date"
                      labelText={label('Expiry Date')}
                      hideLabel={false}
                      invalid={Boolean(fieldErrors.expiryDate)}
                      invalidText={fieldErrors.expiryDate}
                    />
                  </div>

                  <div onBlur={() => leave('expectedAnnualScaleVolume')}>
                    <TextInput
                      id="expected-annual-scale-volume"
                      value={expectedAnnualScaleVolume}
                      onChange={(e) => {
                        setExpectedAnnualScaleVolume(e.target.value);
                        clearFieldError('expectedAnnualScaleVolume');
                      }}
                      labelText={label('Expected Annual Scale Volume')}
                      maxLength={10}
                      invalid={showError('expectedAnnualScaleVolume')}
                      invalidText={fieldErrors.expectedAnnualScaleVolume}
                    />
                  </div>
                </>
              )}

              <div>
                <DateInput
                  id="cancellation-date"
                  value={cancellationDate}
                  onChange={(v: string) => {
                    setCancellationDate(v);
                    clearFieldError('cancellationDate');
                  }}
                  placeholder="YYYY-MM-DD"
                  ariaLabel="Cancellation Date"
                  labelText="Cancellation Date"
                  hideLabel={false}
                  invalid={Boolean(fieldErrors.cancellationDate)}
                  invalidText={fieldErrors.cancellationDate}
                />
              </div>

              <div className="criteria-grid__wide">
                <TextArea
                  id="cancellation-reason"
                  labelText="Cancellation Reason"
                  value={cancellationReasonTxt}
                  onChange={(e) => {
                    setCancellationReasonTxt(e.target.value);
                    clearFieldError('cancellationReasonTxt');
                  }}
                  rows={3}
                />
              </div>
            </div>
          </RecordCard>

          <AuthorizationConditionsSection
            asCard
            conditionClassCode="SIA"
            templateFilterField="SIA"
            conditions={conditions}
            setConditions={setConditions}
            disabled={letterExists}
            readOnly={letterExists}
            showControls={!letterExists}
            conditionLinkPath="/maintenance/conditions"
            searchConditions={API.scaleSiteAuthorizations.searchActiveScaleSiteAuthConditions}
            getTemplateConditions={API.scaleSiteAuthorizations.getScaleSiteAuthTemplateConditions}
          />
        </div>
      </fieldset>
    </Form>
  );
};

export default ScaleSiteAuthorizationEditForm;
