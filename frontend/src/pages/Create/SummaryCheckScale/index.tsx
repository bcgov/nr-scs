import { Column, Form, Grid, InlineNotification } from '@carbon/react';
import { Save as SaveIcon, Scales, Tree } from '@carbon/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type FC, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import RecordCard from '@/components/core/RecordCard';
import SummaryCheckScaleForm, {
  type SummaryCheckScaleHeaderField,
} from '@/components/Form/SummaryCheckScaleForm';
import SpgRowFields from '@/components/Form/SummaryCheckScaleForm/SpgRowFields';
import {
  EMPTY_HEADER_VALUES,
  EMPTY_SPG_ROW,
  RETURN_TYPE_API,
  buildSpgRowRequest,
  buildSpeciesXrefIndex,
  mapServerFieldErrors,
  nextSpgRowAfterChange,
  toYesNoInd,
  validateHeader,
  validateSpgRow,
  type ReturnTypeLabel,
  type SummaryCheckScaleHeaderValues,
  type SummaryCheckScaleSpgRowValues,
} from '@/components/Form/SummaryCheckScaleForm/summaryCheckScaleViewModel';
import { extractApiError } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { SummaryCheckScaleCreateRequest } from '@/services/summaryCheckScales.service';

import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { useSummaryCheckScaleLovs } from '@/hooks/useSummaryCheckScaleLovs';

/** The Load Arrival # / Weigh Slip # pair, whose "exactly one" rule belongs to neither field alone. */
const LOAD_WEIGH_FIELDS = ['loadArrivalNumber', 'weighSlipNumber'] as const;

const SummaryCheckScaleCreatePage: FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const backState = (location.state ?? {}) as {
    backTo?: string;
    scalerName?: string;
    originalScalerLicenceNo?: string;
  };
  // Legacy parity: seed Original Scaler Licence # from the scaler context when present.
  const initialHeader: SummaryCheckScaleHeaderValues = backState.originalScalerLicenceNo
    ? { ...EMPTY_HEADER_VALUES, originalScalerLicence: backState.originalScalerLicenceNo }
    : EMPTY_HEADER_VALUES;

  const [header, setHeader] = useState<SummaryCheckScaleHeaderValues>(initialHeader);
  const [spgRow, setSpgRow] = useState<SummaryCheckScaleSpgRowValues>(EMPTY_SPG_ROW);

  // A failed save (the banner), and the fields the server refused, kept apart from the form's own rules,
  // which are worked out from the values on every render and shown as nr-cbr shows them (useFieldErrors).
  const [formError, setFormError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  // Bumped on each failed save attempt; the effect below scrolls to the first error post-commit
  // (so it works on the async server-error path too, where the invalid class isn't in the DOM yet
  // when the handler runs).
  const [scrollTick, setScrollTick] = useState(0);
  const { checkScaleTypeOptions, speciesLov, productLov, gradeLov, spgXref } =
    useSummaryCheckScaleLovs();

  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  // The form's own rules — the header's and the one SPG row's — applied to the values as they are now.
  const xrefIndex = useMemo(() => buildSpeciesXrefIndex(spgXref), [spgXref]);
  const headerResult = useMemo(
    () => validateHeader(header, { checkScaleTypeOptions }),
    [header, checkScaleTypeOptions],
  );
  const spgResult = useMemo(
    () => validateSpgRow(header.returnType, spgRow, { speciesLov, productLov, gradeLov, xrefIndex }),
    [header.returnType, spgRow, speciesLov, productLov, gradeLov, xrefIndex],
  );
  const ownErrors = useMemo(
    () => ({ ...headerResult.errors, ...spgResult.errors }),
    [headerResult, spgResult],
  );
  const { shown, leave, change, submit, submitted, anyVisited } = useFieldErrors<string>(
    ownErrors,
    serverErrors,
  );
  // Shown after Save, or once the user has left either field of the pair.
  const loadWeighError =
    headerResult.formError && (submitted || anyVisited(LOAD_WEIGH_FIELDS)) ? headerResult.formError : null;

  // Scroll to the first error after the render that applied the invalid state has committed.
  useEffect(() => {
    if (scrollTick > 0) {
      scrollToError();
    }
  }, [scrollTick]);

  const onHeaderChange = (field: SummaryCheckScaleHeaderField, value: string) => {
    setHeader((prev) => ({ ...prev, [field]: value as SummaryCheckScaleHeaderValues[typeof field] }));
    change(field);
  };

  const onSpgChange = (field: keyof SummaryCheckScaleSpgRowValues, value: string) => {
    setSpgRow((prev) => nextSpgRowAfterChange(prev, field, value, header.returnType));
    change(field);
  };

  const onReturnTypeChange = (value: ReturnTypeLabel) => {
    setHeader((prev) => ({ ...prev, returnType: value }));
    change('returnType');
    // Legacy returnTypeChange(): reset the SPG row so Product/Grade re-gate on the new type.
    setSpgRow((prev) => ({ ...prev, speciesCode: '', productCode: '', gradeCode: '' }));
  };

  const onSaveRecord = async () => {
    setFormError(null);
    if (!submit()) {
      setScrollTick((t) => t + 1);
      return;
    }

    const payload: SummaryCheckScaleCreateRequest = {
      returnType: RETURN_TYPE_API[header.returnType],
      checkScaleTypeCode: header.checkScaleType,
      originalScalerLicenceNo: header.originalScalerLicence,
      checkScalerLicenceNo: header.checkScalerLicence,
      loadArrivalNumber: header.loadArrivalNumber.trim() || null,
      weighSlipNumber: header.weighSlipNumber.trim() ? Number(header.weighSlipNumber) : null,
      timberMark: header.timberMark,
      scaleSiteIdNmbr: header.scaleSiteNumber,
      followedGoodPracticeInd: toYesNoInd(header.followedGoodPractices),
      originalWithinStandardInd: toYesNoInd(header.originalWithinStandard),
      checkReplacesOriginalInd: toYesNoInd(header.checkReplacesOriginal),
      partialInd: header.returnType === 'Special Forest Product' ? toYesNoInd(header.partialLoad) : null,
      originalScaleDate: header.originalDateOfScale,
      originalScaleReturnNo: Number(header.originalScaleReturn),
      chkScaleDate: header.checkDateOfScale,
      chkScaleReturnNo: Number(header.checkScaleReturn),
      chkScalerCommentTxt: header.checkScalerComment.trim() || null,
      spgRows: [buildSpgRowRequest(header.returnType, spgRow)],
    };

    setServerErrors({});
    try {
      setIsSaving(true);
      const token = await userToken();
      const res = await API.summaryCheckScale.createSummaryCheckScale(payload, token);
      // Drop the cached tab list so the scaler's Summary Check Scales tab shows the new row on return.
      queryClient.removeQueries({ queryKey: ['scaler-summary-check-scales'] });
      // Navigate to the update screen for the new record (UC-CHK-005-S01).
      navigate(`/summary-check-scales/${encodeURIComponent(String(res.checkScaleId))}/edit`);
    } catch (err) {
      const serverFieldErrors =
        (err as { response?: { data?: { fieldErrors?: Parameters<typeof mapServerFieldErrors>[0] } } })
          ?.response?.data?.fieldErrors ?? null;
      if (serverFieldErrors && serverFieldErrors.length > 0) {
        // Inline the server-side referential errors (e.g. scaler/timber mark/scale site not found).
        const { errors, banner } = mapServerFieldErrors(serverFieldErrors);
        setServerErrors(errors);
        // Placed fields need no banner; only what could not be placed shows there.
        setFormError(banner ?? null);
        setScrollTick((t) => t + 1);
      } else {
        setFormError(extractApiError(err, 'Unable to save the summary check scale. Please try again.'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Cancel returns the way the user came: to the caller's `backTo` (the scaler record), else back.
  const onCancel = () => {
    if (backState.backTo) {
      navigate(backState.backTo);
    } else {
      navigate(-1);
    }
  };

  return (
    // Laid out as nr-cbr's Add Site: the title with the page's two actions beside it, then the form's
    // sections as cards on a grey pane.
    <Grid fullWidth className="default-grid create-summary-check-scale">
      <PageTitle title="Summary Check Scale - Create">
        <div className="page-title-actions">
          <Button kind="secondary" onMouseDown={holdFocus} onClick={onCancel} disabled={isSaving} noIcon>
            Cancel
          </Button>
          <Button kind="primary" onMouseDown={holdFocus} onClick={onSaveRecord} renderIcon={SaveIcon} disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </PageTitle>

      <Column sm={4} md={8} lg={16}>
        <Form onSubmit={(e) => e.preventDefault()} className="summary-check-scale-create-form record-page__pane">
          {/* A failed save only: client-side validation shows under the fields. */}
          {formError ? (
            <InlineNotification kind="error" lowContrast title="Save failed" subtitle={formError} />
          ) : null}

          <RecordCard title="Summary Check Scale" icon={Scales} testId="summary-check-scale-header">
            <SummaryCheckScaleForm
              values={header}
              onChange={onHeaderChange}
              errors={shown as Record<string, string>}
              onFieldBlur={leave}
              checkScaleTypeOptions={checkScaleTypeOptions}
              onReturnTypeChange={onReturnTypeChange}
              loadWeighError={loadWeighError}
            />
          </RecordCard>

          <RecordCard title="Species Product Grade Summary" icon={Tree} testId="summary-check-scale-spg">
            <SpgRowFields
              values={spgRow}
              onChange={onSpgChange}
              errors={shown as Record<string, string>}
              onFieldBlur={leave}
              returnType={header.returnType}
              speciesLov={speciesLov}
              productLov={productLov}
              gradeLov={gradeLov}
              xref={spgXref}
            />
          </RecordCard>
        </Form>
      </Column>
    </Grid>
  );
};

export default SummaryCheckScaleCreatePage;
