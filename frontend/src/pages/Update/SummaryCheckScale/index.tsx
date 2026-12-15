import { Button as CarbonButton, Column, Form, Grid, InlineNotification, SkeletonText } from '@carbon/react';
import {
  Add as AddIcon,
  Document as LetterIcon,
  Edit as EditIcon,
  Scales,
  Tree,
} from '@carbon/icons-react';
import { type FC, useEffect, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import AuditFields from '@/components/core/AuditFields';
import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import PageEditActions from '@/components/core/PageEditActions';
import PageTitle from '@/components/core/PageTitle';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import SpeciesProductGradeSummary from '@/components/core/SpeciesProductGradeSummary';
import SummaryCheckScaleForm, {
  type SummaryCheckScaleHeaderField,
} from '@/components/Form/SummaryCheckScaleForm';
import SpgRowFields from '@/components/Form/SummaryCheckScaleForm/SpgRowFields';
import {
  buildSpeciesRows,
  buildSpeciesTotals,
  toCheckScaleTypeOptions,
} from '@/components/Form/CheckScaleForm/checkScaleViewModel';
import {
  EMPTY_SPG_ROW,
  RETURN_TYPE_API,
  buildHeaderValues,
  buildSpgRowRequest,
  isSpecialForestProduct,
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
import { extractApiError, extractFieldErrors } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { CheckScaleApiModel } from '@/services/checkScales.service';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { useSummaryCheckScaleLovs } from '@/hooks/useSummaryCheckScaleLovs';
import type {
  SummaryCheckScaleSpgRowKey,
  SummaryCheckScaleUpdateRequest,
} from '@/services/summaryCheckScales.service';

// The one confirm left here is a species product grade row's. Deleting the whole record is the Scaler
// record's Summary Check Scales tab's row action (SummaryCheckScalesTab), not part of this edit.
type ConfirmState = { type: 'row'; id: string } | null;

/**
 * Route state the page reads. `backTo` / `scalerName` come from the scaler's Summary Check Scales tab;
 * `editing` opens the page with the edit already showing (the tab's row Edit), where the Check Scale #
 * link opens the record to read.
 */
type UpdateRouteState = { backTo?: string; scalerName?: string; editing?: boolean };

/** The Load Arrival # / Weigh Slip # pair, whose "exactly one" rule belongs to neither field alone. */
const LOAD_WEIGH_FIELDS = ['loadArrivalNumber', 'weighSlipNumber'] as const;
const NO_ERRORS: Record<string, string> = {};

/**
 * The Load Arrival # / Weigh Slip # rule's message, once it should show: after Save, or once either
 * field has been left. Null otherwise, or when the pair is valid.
 */
const shownLoadWeighError = (
  formError: string | null | undefined,
  fields: { submitted: boolean; anyVisited: (keys: readonly string[]) => boolean },
): string | null => {
  if (!formError) {
    return null;
  }
  return fields.submitted || fields.anyVisited(LOAD_WEIGH_FIELDS) ? formError : null;
};

const SummaryCheckScaleUpdatePage: FC = () => {
  const { checkScaleId } = useParams<{ checkScaleId: string }>();
  const trailNavigate = useTrailNavigate();
  const location = useLocation();
  const { userToken } = useAuth();
  const queryClient = useQueryClient();
  // Any header/SPG change alters the scaler tab's list rows or roll-up variances; drop the
  // cached list so the Summary Check Scales tab reloads fresh on return.
  const clearSummaryTabList = () =>
    queryClient.removeQueries({ queryKey: ['scaler-summary-check-scales'] });

  // The summary check scale tab passes { backTo, scalerName } in the route state: the breadcrumb's way back.
  const backState = (location.state ?? {}) as UpdateRouteState;

  // nr-cbr's whole-page edit (as the Scaler Authorization record): the record reads first, and
  // "Edit Summary Check Scale" in the title bar turns both cards into the form, with Cancel / Save
  // changes in the title bar in place of the record actions.
  const [editing, setEditing] = useState(Boolean(backState.editing));

  const { checkScaleTypeOptions, speciesLov, productLov, gradeLov, spgXref } =
    useSummaryCheckScaleLovs();

  const [header, setHeader] = useState<SummaryCheckScaleHeaderValues | null>(null);
  const [spgRow, setSpgRow] = useState<SummaryCheckScaleSpgRowValues>(EMPTY_SPG_ROW);
  // What the server refused, per form (the header's Save, the row's Add), kept apart from each form's
  // own rules, which are worked out from the values on every render and shown as nr-cbr shows them
  // (useFieldErrors): once a field is left, every one on that form's Save / Add.
  const [headerServerErrors, setHeaderServerErrors] = useState<Record<string, string>>({});
  const [addServerErrors, setAddServerErrors] = useState<Record<string, string>>({});

  const xrefIndex = useMemo(() => buildSpeciesXrefIndex(spgXref), [spgXref]);
  const headerResult = useMemo(
    () => (header ? validateHeader(header, { checkScaleTypeOptions }) : null),
    [header, checkScaleTypeOptions],
  );
  const headerFields = useFieldErrors<string>(headerResult?.errors ?? NO_ERRORS, headerServerErrors);
  // The Load Arrival # / Weigh Slip # rule: shown under that pair, never as a banner — after Save, or
  // once either field has been left.
  const loadWeighError = shownLoadWeighError(headerResult?.formError, headerFields);

  const spgReturnType = header?.returnType ?? 'Special Forest Product';
  const addResult = useMemo(
    () => validateSpgRow(spgReturnType, spgRow, { speciesLov, productLov, gradeLov, xrefIndex }),
    [spgReturnType, spgRow, speciesLov, productLov, gradeLov, xrefIndex],
  );
  const addFields = useFieldErrors<string>(addResult.errors, addServerErrors);
  const { change: changeHeaderField, reset: resetHeaderFields } = headerFields;
  const { change: changeAddField, reset: resetAddFields } = addFields;

  const [serverError, setServerError] = useState('');
  const [isMutating, setIsMutating] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  // Bumped on each failed save/add attempt; the effect below scrolls to the first error post-commit
  // (so it works on the async server-error path too).
  const [scrollTick, setScrollTick] = useState(0);


  const { data: loaded, isLoading, isError } = useQuery<CheckScaleApiModel, Error>({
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
    changeHeaderField(field);
  };

  const onSpgChange = (field: keyof SummaryCheckScaleSpgRowValues, value: string) => {
    setSpgRow((prev) => nextSpgRowAfterChange(prev, field, value, spgReturnType));
    changeAddField(field);
  };

  // Only reachable on a zero-row record (the radios are disabled otherwise). Reset the dependent SPG
  // row so Product/Grade re-gate on the new type, mirroring the create page.
  const onReturnTypeChange = (value: ReturnTypeLabel) => {
    setHeader((prev) => (prev ? { ...prev, returnType: value } : prev));
    changeHeaderField('returnType');
    setSpgRow((prev) => ({ ...prev, speciesCode: '', productCode: '', gradeCode: '' }));
  };

  const onSaveHeader = async () => {
    if (!header || !checkScaleId) {
      return;
    }
    setServerError('');
    if (!headerFields.submit()) {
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
    setHeaderServerErrors({});
    setIsMutating(true);
    try {
      const token = await userToken();
      const fresh = await API.summaryCheckScale.updateSummaryCheckScale(checkScaleId, payload, token);
      applyLoaded(fresh);
      clearSummaryTabList();
      resetHeaderFields();
      // Back to the record, showing what was stored.
      setEditing(false);
    } catch (err) {
      const data = (err as { response?: { data?: { message?: string; fieldErrors?: unknown } } })?.response?.data;
      const serverFieldErrors = (data?.fieldErrors as Parameters<typeof mapServerFieldErrors>[0]) ?? null;
      if (serverFieldErrors && serverFieldErrors.length > 0) {
        // Inline the server-side referential errors (e.g. scaler/timber mark/scale site not found).
        const { errors, banner } = mapServerFieldErrors(serverFieldErrors);
        // Placed errors need no banner; only what could not be placed shows there.
        setHeaderServerErrors(errors);
        setServerError(banner ?? '');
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
    if (!addFields.submit()) {
      setScrollTick((t) => t + 1);
      return;
    }

    const row = buildSpgRowRequest(header.returnType, spgRow);

    setServerError('');
    setAddServerErrors({});
    setIsMutating(true);
    try {
      const token = await userToken();
      const fresh = await API.summaryCheckScale.addSpgRow(checkScaleId, row, token);
      applyLoaded(fresh);
      clearSummaryTabList();
      // A fresh row to add: nothing left yet, nothing added yet.
      setSpgRow(EMPTY_SPG_ROW);
      resetAddFields();
    } catch (err) {
      // A species / product / grade no longer in effect (the server's ReferenceDataValidator) shows
      // under its select; anything else is the page's error.
      const { errors, banner } = mapServerFieldErrors(extractFieldErrors(err));
      const placed = Object.keys(errors).length > 0;
      if (placed) {
        setAddServerErrors(errors);
        setScrollTick((t) => t + 1);
      }
      setServerError(
        banner ?? (placed ? '' : extractApiError(err, 'Unable to add the species product grade row.')),
      );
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
    // With the trail, so the letter page's breadcrumb leads back here.
    trailNavigate(`/check-scales/${checkScaleId}/advisory-letter`);
  };

  /** Drops what was typed and any errors, and re-seeds the form from the stored record. */
  const resetForm = () => {
    resetHeaderFields();
    setHeaderServerErrors({});
    resetAddFields();
    setAddServerErrors({});
    setSpgRow(EMPTY_SPG_ROW);
    setServerError('');
    if (loaded) {
      setHeader(buildHeaderValues(loaded));
    }
  };

  const startEdit = () => {
    resetForm();
    setEditing(true);
  };

  // nr-cbr's Cancel: drop what was typed and go back to reading the record. Rows added or deleted while
  // editing were saved as they were made, so the record shown is the stored one.
  const cancelEdit = () => {
    resetForm();
    setEditing(false);
  };

  const title = checkScaleId ? `Summary Check Scale ${checkScaleId}` : 'Summary Check Scale';
  // Its parent is the scaler whose tab it was reached from (the trail, when there is one, wins).
  const breadCrumbs = [
    ...(backState.backTo ? [{ name: 'Scaler', path: backState.backTo }] : []),
    { name: 'Summary Check Scale' },
  ];

  if (isLoading || !header) {
    return (
      <Grid fullWidth className="default-grid update-summary-check-scale">
        <PageTitle title={title} breadCrumbs={breadCrumbs} />
        <Column sm={4} md={8} lg={16}>
          <SkeletonText paragraph lineCount={10} />
        </Column>
      </Grid>
    );
  }

  if (isError || !loaded) {
    return (
      <Grid fullWidth className="default-grid update-summary-check-scale">
        <PageTitle title={title} breadCrumbs={breadCrumbs} />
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

  const persisted = buildHeaderValues(loaded);
  const checkScaleTypeText =
    toCheckScaleTypeOptions(checkScaleTypeOptions).find((o) => o.value === persisted.checkScaleType)?.text ??
    persisted.checkScaleType;
  const speciesTotals = speciesRows.length > 0 ? buildSpeciesTotals(loaded.speciesSummary) : undefined;

  const titleActions = editing ? (
    <PageEditActions onCancel={cancelEdit} onSave={() => void onSaveHeader()} saving={isMutating} />
  ) : (
    <>
      {/* Edit covers the whole page, so it sits in the title bar; Delete is the list row's action. */}
      <PermissionGate permission={PERMISSIONS.SUMMARY_CHECK_SCALE_UPDATE}>
        <CarbonButton kind="tertiary" size="md" type="button" renderIcon={EditIcon} onClick={startEdit}>
          Edit Summary Check Scale
        </CarbonButton>
      </PermissionGate>
      <PermissionGate permission={PERMISSIONS.CHECK_SCALE_ADVISORY_LETTER_CREATE}>
        <CarbonButton kind="tertiary" size="md" type="button" renderIcon={LetterIcon} onClick={onCreateLetter}>
          Create Letter
        </CarbonButton>
      </PermissionGate>
    </>
  );

  const view = (
    <div className="record-page__pane summary-check-scale-update-view" data-testid="summary-check-scale-view">
      <RecordCard title="Summary Check Scale" icon={Scales} testId="summary-check-scale-header">
        <div className="record-card__fields">
          <ReadOnlyField label="Check Scale #" valueId="check-scale-id" value={String(loaded.checkScaleId ?? '')} />
          <ReadOnlyField label="Return Type" valueId="return-type" value={persisted.returnType} />
          <ReadOnlyField label="Check Scale Type" valueId="check-scale-type" value={checkScaleTypeText} />
          <ReadOnlyField label="Check Scaler Licence #" valueId="check-scaler-licence" value={persisted.checkScalerLicence} />
          <ReadOnlyField
            label="Original Scaler Licence #"
            valueId="original-scaler-licence"
            value={persisted.originalScalerLicence}
          />
          <ReadOnlyField label="Load Arrival #" valueId="load-arrival-number" value={persisted.loadArrivalNumber} />
          <ReadOnlyField label="Weigh Slip #" valueId="weigh-slip-number" value={persisted.weighSlipNumber} />
          <ReadOnlyField label="Timber Mark" valueId="timber-mark" value={persisted.timberMark} />
          <ReadOnlyField label="Scale Site #" valueId="scale-site-number" value={persisted.scaleSiteNumber} />
          <ReadOnlyField
            label="Followed Good Practices?"
            valueId="followed-good-practices"
            value={persisted.followedGoodPractices}
          />
          <ReadOnlyField
            label="Original within Standard?"
            valueId="original-within-standard"
            value={persisted.originalWithinStandard}
          />
          <ReadOnlyField
            label="Check Replaces Original?"
            valueId="check-replaces-original"
            value={persisted.checkReplacesOriginal}
          />
          {isSpecialForestProduct(persisted.returnType) ? (
            <ReadOnlyField label="Partial Load?" valueId="partial-load" value={persisted.partialLoad} />
          ) : null}
          <ReadOnlyField
            label="Original Date of Scale"
            valueId="original-date-of-scale"
            value={persisted.originalDateOfScale}
          />
          <ReadOnlyField
            label="Original Scale Return #"
            valueId="original-scale-return"
            value={persisted.originalScaleReturn}
          />
          <ReadOnlyField label="Check Date of Scale" valueId="check-date-of-scale" value={persisted.checkDateOfScale} />
          <ReadOnlyField label="Check Scale Return #" valueId="check-scale-return" value={persisted.checkScaleReturn} />
          <AuditFields audit={loaded} />
          <div className="record-card__field--wide record-card__comment">
            <ReadOnlyField
              label="Check Scaler Comment"
              valueId="check-scaler-comment"
              value={persisted.checkScalerComment}
            />
          </div>
        </div>
      </RecordCard>

      <RecordCard title="Species Product Grade Summary" icon={Tree} testId="summary-check-scale-spg">
        {speciesRows.length > 0 ? (
          <div className="record-card__table-scroll summary-check-scale-form__table">
            <SpeciesProductGradeSummary rows={speciesRows} size="md" showNetValue totals={speciesTotals} />
          </div>
        ) : (
          <p className="record-card__empty">This summary check scale has no species product grade rows.</p>
        )}
      </RecordCard>
    </div>
  );

  const form = (
    <Form onSubmit={(e) => e.preventDefault()} className="summary-check-scale-update-form record-edit record-page__pane">
      {/* API failures only (save, add or delete): client-side validation shows under the fields. */}
      {serverError ? (
        <InlineNotification kind="error" lowContrast title="Action failed" subtitle={serverError} />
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
          errors={headerFields.shown as Record<string, string>}
          onFieldBlur={headerFields.leave}
          checkScaleTypeOptions={checkScaleTypeOptions}
          returnTypeLocked={returnTypeLocked}
          onReturnTypeChange={onReturnTypeChange}
          loadWeighError={loadWeighError}
        />
      </RecordCard>

      <RecordCard title="Species Product Grade Summary" icon={Tree} testId="summary-check-scale-spg">
        <h3 className="record-card__subtitle summary-check-scale-form__add-title">Add Species Product Grade</h3>
        <SpgRowFields
          values={spgRow}
          onChange={onSpgChange}
          errors={addFields.shown as Record<string, string>}
          onFieldBlur={addFields.leave}
          returnType={header.returnType}
          speciesLov={speciesLov}
          productLov={productLov}
          gradeLov={gradeLov}
          xref={spgXref}
          action={
            <Button
              kind="tertiary"
              onMouseDown={holdFocus}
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
            totals={speciesTotals}
          />
        </div>
      </RecordCard>
    </Form>
  );

  return (
    // nr-cbr's record page without tabs: the title with the record's actions beside it (Cancel / Save
    // changes while editing), then each section a card on a grey pane.
    <Grid fullWidth className="default-grid update-summary-check-scale">
      <PageTitle title={title} breadCrumbs={breadCrumbs}>
        <div className="page-title-actions">
          {titleActions}
        </div>
      </PageTitle>

      <Column sm={4} md={8} lg={16}>
        {editing ? form : view}

        {confirm ? (
          <Dialog
            open
            heading="Delete Species Product Grade Row"
            variant="confirm"
            data-testid="summary-check-scale-delete-dialog"
            onRequestClose={() => setConfirm(null)}
          >
            <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
            <p className="scs-dialog__message">This permanently deletes the selected species product grade row.</p>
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
