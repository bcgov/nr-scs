import { Button as CarbonButton, Column, Form, Grid, InlineNotification, SkeletonText } from '@carbon/react';
import {
  Add as AddIcon,
  Document as LetterIcon,
  Scales,
  TrashCan as DeleteIcon,
  Tree,
} from '@carbon/icons-react';
import { type FC, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import PageTitle from '@/components/core/PageTitle';
import RecordCard from '@/components/core/RecordCard';
import SpeciesProductGradeSummary from '@/components/core/SpeciesProductGradeSummary';
import SummaryCheckScaleForm, {
  type SummaryCheckScaleHeaderField,
} from '@/components/Form/SummaryCheckScaleForm';
import SpgRowFields from '@/components/Form/SummaryCheckScaleForm/SpgRowFields';
import { buildSpeciesRows, buildSpeciesTotals } from '@/components/Form/CheckScaleForm/checkScaleViewModel';
import {
  EMPTY_SPG_ROW,
  RETURN_TYPE_API,
  buildHeaderValues,
  buildSpgRowRequest,
  isSpecialForestProduct,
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
import type { CheckScaleApiModel } from '@/services/checkScales.service';
import { useSummaryCheckScaleLovs } from '@/hooks/useSummaryCheckScaleLovs';
import type {
  SummaryCheckScaleSpgRowKey,
  SummaryCheckScaleUpdateRequest,
} from '@/services/summaryCheckScales.service';

type ConfirmState = { type: 'row'; id: string } | { type: 'record' } | null;

const SummaryCheckScaleUpdatePage: FC = () => {
  const { checkScaleId } = useParams<{ checkScaleId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { userToken } = useAuth();
  const queryClient = useQueryClient();
  // Any header/SPG/delete change alters the scaler tab's list rows or roll-up variances; drop the
  // cached list so the Summary Check Scales tab reloads fresh on return.
  const clearSummaryTabList = () =>
    queryClient.removeQueries({ queryKey: ['scaler-summary-check-scales'] });

  // The summary check scale tab passes { backTo, scalerName } in the route state; Cancel returns there.
  const backState = (location.state ?? {}) as { backTo?: string; scalerName?: string };

  const { checkScaleTypeOptions, speciesLov, productLov, gradeLov, spgXref } =
    useSummaryCheckScaleLovs();

  const [header, setHeader] = useState<SummaryCheckScaleHeaderValues | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [headerErrors, setHeaderErrors] = useState<Record<string, string>>({});
  const [headerFormError, setHeaderFormError] = useState<string | null>(null);

  const [spgRow, setSpgRow] = useState<SummaryCheckScaleSpgRowValues>(EMPTY_SPG_ROW);
  const [addAttempted, setAddAttempted] = useState(false);
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});

  const [serverError, setServerError] = useState('');
  const [isMutating, setIsMutating] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  // Bumped on each failed save/add attempt; the effect below scrolls to the first error post-commit
  // (so it works on the async server-error path too).
  const [scrollTick, setScrollTick] = useState(0);


  const { data: loaded, isLoading, isError, refetch } = useQuery<CheckScaleApiModel, Error>({
    queryKey: ['summaryCheckScale', checkScaleId],
    queryFn: async () => {
      const token = await userToken();
      if (!checkScaleId) {
        throw new Error('Check Scale ID is not provided');
      }
      return API.summaryCheckScale.getSummaryCheckScale(checkScaleId, token);
    },
    enabled: !!checkScaleId,
  });

  // Hydrate the header once when the record first loads. Save/add/delete/reset re-apply via applyLoaded.
  useEffect(() => {
    if (loaded && header === null) {
      setHeader(buildHeaderValues(loaded));
    }
  }, [loaded, header]);

  // Scroll to the first error after the render that applied the invalid state has committed.
  useEffect(() => {
    if (scrollTick > 0) {
      scrollToError();
    }
  }, [scrollTick]);

  /** Apply a freshly persisted record: refresh the query cache and re-hydrate the header. */
  const applyLoaded = (data: CheckScaleApiModel) => {
    queryClient.setQueryData(['summaryCheckScale', checkScaleId], data);
    setHeader(buildHeaderValues(data));
  };

  const speciesRows = useMemo(
    () => buildSpeciesRows(loaded?.speciesSummary, speciesLov, gradeLov, productLov),
    [loaded, speciesLov, gradeLov, productLov],
  );

  // Map each display-row id back to its raw composite key for deletion (correlated by index, using
  // the ids buildSpeciesRows actually produced — no id-formula duplication).
  const keyById = useMemo(() => {
    const map = new Map<string, SummaryCheckScaleSpgRowKey>();
    (loaded?.speciesSummary ?? []).forEach((s, i) => {
      const id = speciesRows[i]?.id;
      if (id) {
        map.set(id, {
          scaleSpeciesCode: s.speciesCode ?? '',
          scaleProductCode: s.productCode ?? '',
          scaleGradeCode: s.speciesGrade ?? '',
        });
      }
    });
    return map;
  }, [loaded, speciesRows]);

  const canDeleteRow = speciesRows.length > 1;

  // Legacy updateSummaryCheckScale.jsp: the Return Type radios are disabled once the record has any
  // SPG row (size > 0), and editable only on a zero-row record. Zero-row records are legacy partial
  // saves (header persisted, first SPG row rejected) — our atomic create never produces them.
  const returnTypeLocked = speciesRows.length > 0;
  const persistedReturnType = loaded ? buildHeaderValues(loaded).returnType : null;
  // Legacy returnTypeChange(): when the type is editable and the user crosses the SFP/non-SFP
  // boundary (which changes the SPG gating), Add stays disabled until the new type is saved.
  // LT↔SLT does not change gating, so it does not block Add.
  const returnTypeChanged =
    !!header &&
    !!persistedReturnType &&
    isSpecialForestProduct(header.returnType) !== isSpecialForestProduct(persistedReturnType);

  const onHeaderChange = (field: SummaryCheckScaleHeaderField, value: string) => {
    setHeader((prev) =>
      prev ? { ...prev, [field]: value as SummaryCheckScaleHeaderValues[typeof field] } : prev,
    );
  };

  const onSpgChange = (field: keyof SummaryCheckScaleSpgRowValues, value: string) => {
    const returnType = header?.returnType ?? 'Special Forest Product';
    setSpgRow((prev) => nextSpgRowAfterChange(prev, field, value, returnType));
  };

  // Only reachable on a zero-row record (the radios are disabled otherwise). Reset the dependent SPG
  // row so Product/Grade re-gate on the new type, mirroring the create page.
  const onReturnTypeChange = (value: ReturnTypeLabel) => {
    setHeader((prev) => (prev ? { ...prev, returnType: value } : prev));
    setSpgRow((prev) => ({ ...prev, speciesCode: '', productCode: '', gradeCode: '' }));
  };

  const onSaveHeader = async () => {
    if (!header || !checkScaleId) {
      return;
    }
    setSubmitAttempted(true);
    const result = validateHeader(header);
    setHeaderErrors(result.errors);
    setHeaderFormError(result.formError);
    if (!result.ok) {
      setScrollTick((t) => t + 1);
      return;
    }

    const payload: SummaryCheckScaleUpdateRequest = {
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
    };

    setServerError('');
    setIsMutating(true);
    try {
      const token = await userToken();
      const fresh = await API.summaryCheckScale.updateSummaryCheckScale(checkScaleId, payload, token);
      applyLoaded(fresh);
      clearSummaryTabList();
      setSubmitAttempted(false);
      setHeaderErrors({});
      setHeaderFormError(null);
    } catch (err) {
      const data = (err as { response?: { data?: { message?: string; fieldErrors?: unknown } } })?.response?.data;
      const serverFieldErrors = (data?.fieldErrors as Parameters<typeof mapServerFieldErrors>[0]) ?? null;
      if (serverFieldErrors && serverFieldErrors.length > 0) {
        // Inline the server-side referential errors (e.g. scaler/timber mark/scale site not found).
        const { errors, banner } = mapServerFieldErrors(serverFieldErrors);
        setHeaderErrors((prev) => ({ ...prev, ...errors }));
        setSubmitAttempted(true);
        setHeaderFormError(banner);
        setScrollTick((t) => t + 1);
      } else {
        setServerError(extractApiError(err, 'Unable to save the summary check scale.'));
      }
    } finally {
      setIsMutating(false);
    }
  };

  const onAddSpgRow = async () => {
    if (!header || !checkScaleId) {
      return;
    }
    // Legacy: the changed Return Type must be saved before a row can be added.
    if (returnTypeChanged) {
      return;
    }
    setAddAttempted(true);
    const result = validateSpgRow(header.returnType, spgRow);
    setAddErrors(result.errors);
    if (!result.ok) {
      setScrollTick((t) => t + 1);
      return;
    }

    const row = buildSpgRowRequest(header.returnType, spgRow);

    setServerError('');
    setIsMutating(true);
    try {
      const token = await userToken();
      const fresh = await API.summaryCheckScale.addSpgRow(checkScaleId, row, token);
      applyLoaded(fresh);
      clearSummaryTabList();
      setSpgRow(EMPTY_SPG_ROW);
      setAddAttempted(false);
      setAddErrors({});
    } catch (err) {
      setServerError(extractApiError(err, 'Unable to add the species product grade row.'));
    } finally {
      setIsMutating(false);
    }
  };

  const onConfirmDelete = async () => {
    if (!confirm || !checkScaleId) {
      return;
    }
    const pending = confirm;
    setConfirm(null);
    setServerError('');
    setIsMutating(true);
    try {
      const token = await userToken();
      if (pending.type === 'record') {
        await API.summaryCheckScale.deleteSummaryCheckScale(checkScaleId, token);
        queryClient.removeQueries({ queryKey: ['summaryCheckScale', checkScaleId] });
        clearSummaryTabList();
        // After deleting the whole record, return to the create form.
        navigate('/summary-check-scales/create');
        return;
      }
      const key = keyById.get(pending.id);
      if (!key) {
        return;
      }
      const fresh = await API.summaryCheckScale.deleteSpgRow(checkScaleId, key, token);
      applyLoaded(fresh);
      clearSummaryTabList();
    } catch (err) {
      setServerError(extractApiError(err, 'Unable to delete.'));
    } finally {
      setIsMutating(false);
    }
  };

  const onCreateLetter = () => {
    navigate(`/check-scales/${checkScaleId}/advisory-letter`);
  };

  // nr-cbr's Cancel (it replaces legacy's Back and Reset): drop what was typed and leave — to the scaler
  // context the form was reached from, else back through history. Opened directly (no history in the
  // app to go back to), it re-seeds the form from the saved record instead.
  const onCancel = () => {
    if (backState.backTo) {
      navigate(backState.backTo);
      return;
    }
    const historyIdx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (historyIdx > 0) {
      navigate(-1);
      return;
    }
    void onReset();
  };

  const onReset = async () => {
    // Reload the current persisted values via a fresh fetch (not a client-side clear).
    setSubmitAttempted(false);
    setHeaderErrors({});
    setHeaderFormError(null);
    setAddAttempted(false);
    setAddErrors({});
    setSpgRow(EMPTY_SPG_ROW);
    setServerError('');
    const result = await refetch();
    if (result.data) {
      setHeader(buildHeaderValues(result.data));
    }
  };

  if (isLoading || !header) {
    return (
      <Grid fullWidth className="default-grid update-summary-check-scale">
        <PageTitle title="Summary Check Scale - Update" />
        <Column sm={4} md={8} lg={16}>
          <SkeletonText paragraph lineCount={10} />
        </Column>
      </Grid>
    );
  }

  if (isError || !loaded) {
    return (
      <Grid fullWidth className="default-grid update-summary-check-scale">
        <PageTitle title="Summary Check Scale - Update" />
        <Column sm={4} md={8} lg={16}>
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load summary check scale"
            subtitle="Could not retrieve the summary check scale."
          />
        </Column>
      </Grid>
    );
  }

  return (
    // Laid out as nr-cbr's Add Site: the title, then the form's sections as cards on a grey pane, the
    // form's buttons under the last card.
    <Grid fullWidth className="default-grid update-summary-check-scale">
      <PageTitle title="Summary Check Scale - Update" subtitle={`Check Scale #${loaded.checkScaleId}`} />

      <Column sm={4} md={8} lg={16}>
        <Form onSubmit={(e) => e.preventDefault()} className="summary-check-scale-update-form record-page__pane">
          {submitAttempted && (headerFormError || Object.keys(headerErrors).length > 0) ? (
            <InlineNotification
              kind="error"
              lowContrast
              title="Please fix the errors below."
              subtitle={headerFormError ?? 'Some required fields are missing.'}
            />
          ) : null}

          {serverError ? (
            <InlineNotification
              kind="error"
              lowContrast
              title="Action failed"
              subtitle={serverError}
            />
          ) : null}

          {returnTypeChanged ? (
            <InlineNotification
              kind="warning"
              lowContrast
              hideCloseButton
              title="You must save the changed return type before you will be able to add species product grade."
            />
          ) : null}

          <RecordCard title="Summary Check Scale" icon={Scales} testId="summary-check-scale-header">
            <SummaryCheckScaleForm
              values={header}
              onChange={onHeaderChange}
              errors={headerErrors}
              showErrors={submitAttempted}
              checkScaleTypeOptions={checkScaleTypeOptions}
              returnTypeLocked={returnTypeLocked}
              onReturnTypeChange={onReturnTypeChange}
            />
          </RecordCard>

          <RecordCard title="Species Product Grade Summary" icon={Tree} testId="summary-check-scale-spg">
            <h3 className="record-card__subtitle summary-check-scale-form__add-title">Add Species Product Grade</h3>
            <SpgRowFields
              values={spgRow}
              onChange={onSpgChange}
              errors={addErrors}
              showErrors={addAttempted}
              returnType={header.returnType}
              speciesLov={speciesLov}
              productLov={productLov}
              gradeLov={gradeLov}
              xref={spgXref}
              action={
                <Button
                  kind="tertiary"
                  onClick={onAddSpgRow}
                  className="action-btn"
                  renderIcon={AddIcon}
                  disabled={isMutating || returnTypeChanged}
                >
                  Add
                </Button>
              }
            />

            <div className="record-card__table-scroll summary-check-scale-form__table">
              <SpeciesProductGradeSummary
                rows={speciesRows}
                size="md"
                onDelete={(id) => setConfirm({ type: 'row', id })}
                canDelete={canDeleteRow}
                showNetValue
                totals={speciesRows.length > 0 ? buildSpeciesTotals(loaded.speciesSummary) : undefined}
              />
            </div>

            {/*
              nr-cbr's form buttons, small and right-aligned under the last card: Delete Record set apart at
              the left, then Create Letter, Cancel and Save changes. Cancel covers legacy's Back and Reset.
            */}
            <div className="record-edit__actions summary-check-scale-update__actions">
              <PermissionGate permission={PERMISSIONS.SUMMARY_CHECK_SCALE_DELETE}>
                <Button
                  kind="danger--ghost"
                  size="sm"
                  type="button"
                  onClick={() => setConfirm({ type: 'record' })}
                  className="record-edit__delete"
                  renderIcon={DeleteIcon}
                  disabled={isMutating}
                >
                  Delete Record
                </Button>
              </PermissionGate>
              <PermissionGate permission={PERMISSIONS.CHECK_SCALE_ADVISORY_LETTER_CREATE}>
                <Button kind="tertiary" size="sm" type="button" onClick={onCreateLetter} renderIcon={LetterIcon} disabled={isMutating}>
                  Create Letter
                </Button>
              </PermissionGate>
              <Button kind="tertiary" size="sm" type="button" noIcon onClick={onCancel} disabled={isMutating}>
                Cancel
              </Button>
              <Button kind="primary" size="sm" type="button" noIcon onClick={onSaveHeader} disabled={isMutating}>
                {isMutating ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </RecordCard>
        </Form>

        {confirm ? (
          <Dialog
            open
            heading={confirm.type === 'record' ? 'Delete Summary Check Scale' : 'Delete Species Product Grade Row'}
            variant="confirm"
            data-testid="summary-check-scale-delete-dialog"
            onRequestClose={() => setConfirm(null)}
          >
            <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
            <p className="scs-dialog__message">
              {confirm.type === 'record'
                ? 'This permanently deletes the record and all its species product grade rows.'
                : 'This permanently deletes the selected species product grade row.'}
            </p>
            <DialogActions>
              <CarbonButton kind="tertiary" size="md" type="button" onClick={() => setConfirm(null)}>
                Cancel
              </CarbonButton>
              <CarbonButton kind="danger" size="md" type="button" onClick={onConfirmDelete}>
                Delete
              </CarbonButton>
            </DialogActions>
          </Dialog>
        ) : null}
      </Column>
    </Grid>
  );
};

export default SummaryCheckScaleUpdatePage;
