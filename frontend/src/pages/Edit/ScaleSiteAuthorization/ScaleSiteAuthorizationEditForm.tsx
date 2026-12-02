import { Certificate, Location } from '@carbon/icons-react';
import { Form, FormLabel, InlineNotification, TextArea, TextInput } from '@carbon/react';
import { useQueryClient } from '@tanstack/react-query';
import { type FC, useState } from 'react';

import Button from '@/components/core/Button';
import DateInput from '@/components/core/DateInput';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import StatusTag from '@/components/core/StatusTag';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import ScaleSiteSearchModal from '@/components/Modal/ScaleSiteSearchModal';
import { useAuth } from '@/context/auth/useAuth';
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
import { requiredLabel } from '@/utils/requiredLabel';
import { scrollToError } from '@/utils/scrollToError';

import './index.scss';

type Props = {
  /** The id the update is PUT to (the route's). */
  scaleSiteAuthorizationId: number;
  /** The record as the view loaded it; the form is seeded from it each time it opens. */
  record: ScaleSiteAuthorizationDetail;
  /** The Scale Site card's read-only values: the site the record names, as the view resolved it. */
  scaleSite: ScaleSiteSearchResult | null;
  /** Back to the values, dropping what was typed. */
  onCancel: () => void;
  /** After a successful save: back to the values, fresh. */
  onSaved: (updated: ScaleSiteAuthorizationDetail) => void | Promise<void>;
};

const text = (value?: string | number | null) => (value === null || value === undefined ? '' : String(value));

/**
 * The Scale Site Authorization's edit in place (nr-cbr's pattern), formerly the separate edit page. One
 * PUT saves the whole record, so "Edit Scale Site Authorization" turns every card into its inputs
 * together — the site # where it stood in Scale Site, the authorization's fields and the conditions —
 * with one Cancel / Save changes under the last card. The state, validation and payload are the edit
 * page's, unchanged.
 */
const ScaleSiteAuthorizationEditForm: FC<Props> = ({
  scaleSiteAuthorizationId,
  record,
  scaleSite,
  onCancel,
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

  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scaleSiteModalOpen, setScaleSiteModalOpen] = useState(false);

  const letterExists = Boolean(record.letterExists);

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

  const validateBasics = () => {
    // Once a letter exists the authorization is locked, so there is nothing left to validate.
    if (letterExists) {
      return toOutcome({});
    }

    return validateScaleSiteAuthorizationBasics({
      scaleSiteNumber,
      effectiveDate,
      expiryDate,
      expectedAnnualScaleVolume,
    });
  };

  const onSearchScaleSite = () => {
    setScaleSiteModalOpen(true);
  };

  const handleScaleSiteSelect = (site: { scaleSiteIdNmbr?: string | null }) => {
    if (!site?.scaleSiteIdNmbr) {
      return;
    }
    setScaleSiteNumber(site.scaleSiteIdNmbr ?? '');
    setScaleSiteModalOpen(false);
    clearFieldError('scaleSiteNumber');
  };

  const onSaveRecord = async () => {
    setSubmitAttempted(true);
    const result = validateBasics();
    setFieldErrors(result.nextErrors);
    setFormError(result.formError);
    if (!result.ok) {
      scrollToError();
      return;
    }

    const expectedVolume =
      expectedAnnualScaleVolume.trim().length > 0 ? Number(expectedAnnualScaleVolume) : null;

    if (!letterExists && expectedVolume != null && !Number.isFinite(expectedVolume)) {
      setFieldErrors((prev) => ({
        ...prev,
        expectedAnnualScaleVolume: 'Expected Annual Scale Volume must be a number.',
      }));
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

  const showError = (key: string) => submitAttempted && Boolean(fieldErrors[key]);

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
              <div>
                <FormLabel style={{ marginBottom: '8px' }}>
                  {requiredLabel('Scale Site #', 'scale-site-authorization-create__required')}
                </FormLabel>
                <div className="scale-site-authorization-create__scale-site-row">
                  <TextInput
                    id="scale-site-number"
                    value={scaleSiteNumber}
                    onChange={(e) => {
                      setScaleSiteNumber(e.target.value);
                      clearFieldError('scaleSiteNumber');
                    }}
                    labelText=""
                    hideLabel
                    maxLength={4}
                    invalid={Boolean(fieldErrors.scaleSiteNumber)}
                    invalidText={fieldErrors.scaleSiteNumber}
                    disabled={letterExists}
                  />
                  <Button
                    kind="secondary"
                    className="scs__input-search-button"
                    onClick={onSearchScaleSite}
                    disabled={letterExists}
                  >
                    Search
                  </Button>
                </div>
              </div>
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

              <div>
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
                  labelText={requiredLabel('Effective Date', 'scale-site-authorization-create__required')}
                  hideLabel={false}
                  invalid={Boolean(fieldErrors.effectiveDate)}
                  invalidText={fieldErrors.effectiveDate}
                  disabled={letterExists}
                />
              </div>

              <div>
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
                  labelText={requiredLabel('Expiry Date', 'scale-site-authorization-create__required')}
                  hideLabel={false}
                  invalid={Boolean(fieldErrors.expiryDate)}
                  invalidText={fieldErrors.expiryDate}
                  disabled={letterExists}
                />
              </div>

              <div>
                <TextInput
                  id="expected-annual-scale-volume"
                  value={expectedAnnualScaleVolume}
                  onChange={(e) => {
                    setExpectedAnnualScaleVolume(e.target.value);
                    clearFieldError('expectedAnnualScaleVolume');
                  }}
                  labelText={requiredLabel(
                    'Expected Annual Scale Volume',
                    'scale-site-authorization-create__required',
                  )}
                  maxLength={10}
                  invalid={showError('expectedAnnualScaleVolume')}
                  invalidText={fieldErrors.expectedAnnualScaleVolume}
                  disabled={letterExists}
                />
              </div>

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
            conditionLinkPath="/maintenance/conditions"
            searchConditions={API.scaleSiteAuthorizations.searchActiveScaleSiteAuthConditions}
            getTemplateConditions={API.scaleSiteAuthorizations.getScaleSiteAuthTemplateConditions}
          />

          {/* One Cancel / Save changes for the whole record, under its last card. */}
          <div className="record-edit__actions">
            <Button kind="tertiary" size="sm" noIcon onClick={onCancel} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button kind="primary" size="sm" noIcon onClick={onSaveRecord} disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
      </fieldset>

      <ScaleSiteSearchModal
        open={scaleSiteModalOpen}
        onRequestClose={() => setScaleSiteModalOpen(false)}
        onScaleSiteSelect={handleScaleSiteSelect}
      />
    </Form>
  );
};

export default ScaleSiteAuthorizationEditForm;
