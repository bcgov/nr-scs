import { useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Certificate, Edit, Location, Product, Tools, UserProfile } from '@carbon/icons-react';
import { Button as CarbonButton, Column, Grid, InlineNotification, SkeletonText } from '@carbon/react';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import StatusTag from '@/components/core/StatusTag';
import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import ScaleSiteLink from '@/components/core/ScaleSiteLink';
import AuditFields from '@/components/core/AuditFields';
import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import TableResource from '@/components/Form/TableResource';
import type { PageableResponse, TableHeaderType } from '@/components/Form/TableResource/types';
import PageTitle from '@/components/core/PageTitle';
import { useAuth } from '@/context/auth/useAuth';
import { useAuthorizationLetterDownload } from '@/hooks/useAuthorizationLetterDownload';
import ScalerAuthorizationEditForm from '@/pages/Edit/ScalerAuthorization/ScalerAuthorizationEditForm';
import API from '@/services/APIs';
import type { RegionDistrictLov, StaticLov } from '@/services/lov.service';
import type { ScaleAuthCondition, ScalerAuthorizationDetail } from '@/services/scalerAuthorizations.service';
import type { ScalerSummary } from '@/services/scalers.service';
import type { ScalerTombstone } from '@/services/scalersTombstone.types';
import { extractApiError } from '@/utils/extractApiError';

import './index.scss';
import { useTrailNavigate } from '@/context/breadcrumbTrail';

/** Why Delete is refused on an authorization with a letter (it was the legacy browser alert). */
const DELETE_BLOCKED_MESSAGE =
  'The current record has a Scaler Authorization Designation Letter associated to it and cannot be deleted. ' +
  'You can cancel this Authorization by setting a cancellation date and reason for this Scaler Authorization.';

type Props = {
  /**
   * Open with the edit in place already showing: the old `/scaler-authorizations/edit/:id` route
   * (pages/Edit/ScalerAuthorization). Cancel and Save changes then go to the view's own route.
   */
  initialEditing?: boolean;
};

const ScalerAuthorizationViewPage: React.FC<Props> = ({ initialEditing = false }) => {
  const { scalerAuthorizationId } = useParams<{ scalerAuthorizationId: string }>();
  const navigate = useNavigate();
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const trailNavigate = useTrailNavigate();
  const { userToken } = useAuth();
  const queryClient = useQueryClient();
  const [record, setRecord] = useState<ScalerAuthorizationDetail | null>(null);
  const [districtLovs, setDistrictLovs] = useState<RegionDistrictLov[]>([]);
  const [jobFunctionLovs, setJobFunctionLovs] = useState<StaticLov[]>([]);
  const [sfpLovs, setSfpLovs] = useState<StaticLov[]>([]);
  const [scalerSummary, setScalerSummary] = useState<ScalerSummary | null>(null);
  const [scalerTombstone, setScalerTombstone] = useState<ScalerTombstone | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteBlocked, setDeleteBlocked] = useState(false);
  const [loading, setLoading] = useState(true);
  // nr-cbr's edit in place: "Edit Scaler Authorization" turns every card into its inputs (one PUT saves
  // the whole record), Cancel / Save changes turn them back.
  const [editing, setEditing] = useState(initialEditing);
  const resolvedNumericId = useMemo(() => Number(scalerAuthorizationId ?? 0), [scalerAuthorizationId]);
  // Shared with the Scaler/Scale Site authorization tabs: navigates to the letter page when no
  // letter exists yet, otherwise downloads the stored PDF. It reads blob error bodies correctly,
  // which a hand-rolled copy of this flow on this page previously did not.
  const letter = useAuthorizationLetterDownload({
    fetchLetter: (id, token) => API.scalerAuthorizations.getScalerAuthorizationLetter(id, token),
    letterRoute: (id) => `/scaler-authorizations/${id}/letter`,
    fallbackBaseName: `scaler-authorization-letter-${resolvedNumericId}`,
  });
  const isGeneratingReport = letter.busyId !== null;

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      setRecord(null);
      try {
        const token = await userToken();
        if (!Number.isFinite(resolvedNumericId) || resolvedNumericId <= 0) {
          setError('Invalid ID');
          return;
        }

        const [detail, districts, jobFunctions, sfpProducts] = await Promise.all([
          API.scalerAuthorizations.getScalerAuthorization(resolvedNumericId, token),
          API.lov.getRegionDistrictLov(undefined, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_METHOD_TYPE_CODE' }, token),
          API.lov.getStaticLov({ tableKey: 'SCALE_PRODUCT_CODE' }, token),
        ]);

        if (!mounted) {
          return;
        }
        setRecord(detail ?? null);
        setDistrictLovs(districts ?? []);
        setJobFunctionLovs(jobFunctions ?? []);
        setSfpLovs(sfpProducts ?? []);
      } catch (e: unknown) {
        if (mounted) {
          setError(e instanceof Error ? e.message : 'Could not load record.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    load();
    return () => { mounted = false; };
  }, [resolvedNumericId, userToken]);

  useEffect(() => {
    let mounted = true;
    const loadScalerHeader = async () => {
      if (!record?.scalerLicenceNo) {
        setScalerSummary(null);
        setScalerTombstone(null);
        return;
      }

      try {
        const token = await userToken();
        const [summary, tombstone] = await Promise.all([
          API.scalers.getScalerSummary(record.scalerLicenceNo, token),
          API.scalers.getScalerTombstone(record.scalerLicenceNo, token),
        ]);

        if (!mounted) {
          return;
        }
        setScalerSummary(summary ?? null);
        setScalerTombstone(tombstone ?? null);
      } catch {
        if (!mounted) {
          return;
        }
        setScalerSummary(null);
        setScalerTombstone(null);
      }
    };

    loadScalerHeader();
    return () => { mounted = false; };
  }, [record?.scalerLicenceNo, userToken]);

  /** The record again, quietly (no skeleton), after a save: the cards show what was stored. */
  const reloadRecord = useCallback(async () => {
    try {
      const token = await userToken();
      const detail = await API.scalerAuthorizations.getScalerAuthorization(resolvedNumericId, token);
      setRecord(detail ?? null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not load record.');
    }
  }, [resolvedNumericId, userToken]);

  const viewPath = `/scaler-authorizations/view/${resolvedNumericId}`;

  const cancelEdit = useCallback(() => {
    if (initialEditing) {
      navigate(viewPath);
      return;
    }
    setEditing(false);
  }, [initialEditing, navigate, viewPath]);

  const onSaved = useCallback(async () => {
    if (initialEditing) {
      // The old edit route: the view's own route loads the saved record.
      navigate(viewPath);
      return;
    }
    await reloadRecord();
    setEditing(false);
  }, [initialEditing, navigate, reloadRecord, viewPath]);

  const districtText = useMemo(() => {
    const code = record?.orgUnitNo ? String(record.orgUnitNo) : '';
    const match = districtLovs.find((lov) => String(lov.code ?? '').trim() === code.trim());
    return match?.description ?? code;
  }, [districtLovs, record?.orgUnitNo]);

  const jobFunctionLabels = useMemo(() => {
    const map = new Map(jobFunctionLovs.map((lov) => [String(lov.code ?? ''), String(lov.description ?? '')]));
    return (record?.jobFunctions ?? [])
      .map((code) => {
        const key = String(code ?? '');
        return map.get(key) || key;
      })
      .filter((value) => value && value.trim().length > 0);
  }, [jobFunctionLovs, record?.jobFunctions]);

  const sfpLabels = useMemo(() => {
    const map = new Map(sfpLovs.map((lov) => [String(lov.code ?? ''), String(lov.description ?? '')]));
    return (record?.authForestProducts ?? [])
      .map((code) => {
        const key = String(code ?? '');
        return map.get(key) || key;
      })
      .filter((value) => value && value.trim().length > 0);
  }, [sfpLovs, record?.authForestProducts]);

  const scalerName = useMemo(() => {
    if (!scalerTombstone) {
      return '';
    }
    return [scalerTombstone.clientName, scalerTombstone.legalFirstName]
      .filter(Boolean)
      .join(', ');
  }, [scalerTombstone]);

  const scalerRegion = useMemo(() => {
    return scalerTombstone?.regionName ?? scalerSummary?.orgUnitName ?? '';
  }, [scalerSummary, scalerTombstone]);

  const scalerDistrict = useMemo(() => {
    return scalerTombstone?.districtName ?? scalerSummary?.orgUnitName ?? '';
  }, [scalerSummary, scalerTombstone]);

  const textValue = useCallback((value?: string | number | null) => {
    if (value === null || value === undefined) {
      return '';
    }
    return String(value);
  }, []);

  const jobFunctionRows = useMemo(
    () => jobFunctionLabels.map((label, index) => ({ id: `${label}-${index}`, label })),
    [jobFunctionLabels],
  );

  const sfpRows = useMemo(
    () => sfpLabels.map((label, index) => ({ id: `${label}-${index}`, label })),
    [sfpLabels],
  );

  const isDistrictWide = useMemo(() => {
    return String(record?.districtWideInd ?? '').trim().toUpperCase() === 'Y';
  }, [record?.districtWideInd]);

  const scaleSiteRows = useMemo(() => (
    record?.scaleSites ?? []
  ).map((site, index) => ({
    id: String(site.scaleSiteIdNmbr ?? index),
    scaleSiteIdNmbr: textValue(site.scaleSiteIdNmbr ?? ''),
    siteName: textValue(site.siteName ?? ''),
  })), [record?.scaleSites, textValue]);

  const tableContent = useCallback(<T,>(rows: Array<T & { id: string }>): PageableResponse<T & { id: string }> => ({
    content: rows,
    page: {
      size: Math.max(1, rows.length),
      number: 0,
      totalElements: rows.length,
      totalPages: 1,
    },
  }), []);

  const conditionSetNoop = useCallback<React.Dispatch<React.SetStateAction<ScaleAuthCondition[]>>>(
    () => undefined,
    [],
  );

  /**
   * Where this page came from: the Authorizations tab of the scaler that owns the authorization. Used
   * by both the breadcrumb and the Back button, so they always agree.
   *
   * Falls back to the scaler search when the record has not loaded (or carries no licence number),
   * which is the closest reachable ancestor.
   */
  const scalerPath = useMemo(
    () =>
      record?.scalerLicenceNo
        ? `/scalers/view/${encodeURIComponent(record.scalerLicenceNo)}?tab=authorizations`
        : '/scalers',
    [record?.scalerLicenceNo],
  );

  /**
   * `Scaler / Scaler Authorization`. The previous trail was copied from the create flow
   * ("Create / Scaler Authorizations / Scaler Authorization") and pointed at the create and *edit*
   * routes — so the breadcrumb offered a link into the edit form even to a role with no permission to
   * edit. The parent of an authorization is the scaler it belongs to.
   */
  const breadCrumbs = useMemo(
    () => [{ name: 'Scaler', path: scalerPath }, { name: 'Scaler Authorization' }],
    [scalerPath],
  );

  // Delete asks first, in a dialog; a record with a letter cannot be deleted, which the page says in a
  // notice instead (it was a browser alert).
  const requestDelete = useCallback(() => {
    if (!record?.scalerAuthorizationId) {
      return;
    }
    if (record.letterExists) {
      setDeleteBlocked(true);
      return;
    }
    setDeleteBlocked(false);
    setConfirmDeleteOpen(true);
  }, [record?.letterExists, record?.scalerAuthorizationId]);

  const handleDelete = useCallback(async () => {
    if (!record?.scalerAuthorizationId) {
      return;
    }
    setIsDeleting(true);
    try {
      const token = await userToken();
      await API.scalerAuthorizations.deleteScalerAuthorization(record.scalerAuthorizationId, token);
      // The scaler's Authorizations tab is cached under refetchOnMount:false + a 3h staleTime, so
      // without this the deleted row lingers as a phantom entry until a manual refresh. The
      // create/edit forms already drop these keys; the delete path was missed.
      queryClient.removeQueries({ queryKey: ['scaler-authorizations'] });
      queryClient.removeQueries({ queryKey: ['workbench', 'scaler-authorizations'] });
      if (record.scalerLicenceNo) {
        navigate(`/scalers/view/${record.scalerLicenceNo}?tab=authorizations`);
      } else {
        navigate(-1);
      }
    } catch (e) {
      setConfirmDeleteOpen(false);
      setError(extractApiError(e, 'Could not delete record.'));
    } finally {
      setIsDeleting(false);
    }
  }, [navigate, queryClient, record?.scalerAuthorizationId, record?.scalerLicenceNo, userToken]);

  const title = scalerAuthorizationId ? `Scaler Authorization ${scalerAuthorizationId}` : 'Scaler Authorization';

  return (
    // Laid out as nr-cbr's Structure page without tabs: the title with the record's actions beside it,
    // then each section a card on a grey pane.
    <Grid fullWidth className="default-grid scaler-authorization-view">
      <PageTitle title={title} breadCrumbs={breadCrumbs}>
        {record && !loading ? (
          <div className="page-title-actions">
            <Button
              kind="secondary"
              onClick={() => trailNavigate(scalerPath)}
              disabled={isGeneratingReport}
            >
              Back
            </Button>
            <PermissionGate permission={PERMISSIONS.SCALER_AUTHORIZATION_DELETE}>
              <Button kind="danger" onClick={requestDelete} disabled={isGeneratingReport}>
                Delete
              </Button>
            </PermissionGate>
            {/* One button, two capabilities: it downloads the stored letter when there is one
                and opens the composer when there is not, so it is gated on whichever verb the
                click would actually use. The C&E Technician holds only the view half. */}
            <PermissionGate
              permission={
                record?.letterExists
                  ? PERMISSIONS.SCALER_AUTHORIZATION_LETTER_VIEW
                  : PERMISSIONS.SCALER_AUTHORIZATION_LETTER_CREATE
              }
            >
              <Button
                kind="secondary"
                onClick={() => letter.open(record.scalerAuthorizationId, record.letterExists)}
                disabled={isGeneratingReport}
              >
                {record?.letterExists ? 'View Letter' : 'Create Letter'}
              </Button>
            </PermissionGate>
          </div>
        ) : null}
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        {error ? (
          <InlineNotification
            kind="error"
            title="Error"
            subtitle={error}
            className="scaler-authorization-view__notification"
          />
        ) : null}
        {deleteBlocked ? (
          <InlineNotification
            kind="warning"
            lowContrast
            title="This authorization cannot be deleted."
            subtitle={DELETE_BLOCKED_MESSAGE}
            onCloseButtonClick={() => setDeleteBlocked(false)}
            className="scaler-authorization-view__notification"
          />
        ) : null}
        {letter.error ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Authorization letter unavailable."
            subtitle={letter.error}
            onCloseButtonClick={letter.clearError}
            className="scaler-authorization-view__notification"
          />
        ) : null}
        {letter.busyId !== null ? (
          <InlineNotification
            kind="info"
            lowContrast
            title="Downloading letter"
            subtitle="Please wait while the letter is downloaded."
            hideCloseButton
            className="scaler-authorization-view__notification"
          />
        ) : null}
        {loading ? (
          <SkeletonText paragraph lineCount={6} />
        ) : null}
        {record && !loading && editing ? (
          <ScalerAuthorizationEditForm
            scalerAuthorizationId={resolvedNumericId}
            record={record}
            jobFunctionLovs={jobFunctionLovs}
            sfpLovs={sfpLovs}
            scaler={{ name: scalerName, region: scalerRegion, district: scalerDistrict }}
            onCancel={cancelEdit}
            onSaved={onSaved}
          />
        ) : null}
        {record && !loading && !editing ? (
          <div className="record-page__pane">
            {/* The ids on the values are the ones the read-only inputs carried; the E2E suite reads them. */}
            <RecordCard title="Authorized Scaler" icon={UserProfile} testId="scaler-authorization-scaler">
              <div className="record-card__fields">
                <ReadOnlyField
                  label="Authorized Scaler Licence #"
                  valueId="authorized-scaler-licence"
                  value={textValue(record.scalerLicenceNo)}
                />
                <ReadOnlyField label="Name" valueId="authorized-scaler-name" value={textValue(scalerName)} />
                <ReadOnlyField label="Region" valueId="authorized-scaler-region" value={textValue(scalerRegion)} />
                <ReadOnlyField
                  label="District"
                  valueId="authorized-scaler-district"
                  value={textValue(scalerDistrict)}
                />
              </div>
            </RecordCard>

            <RecordCard
              title="Scaler Authorization"
              icon={Certificate}
              testId="scaler-authorization-details"
              action={
                // Gated as the old "Edit Record" page action was.
                <PermissionGate permission={PERMISSIONS.SCALER_AUTHORIZATION_UPDATE}>
                  <Button
                    kind="tertiary"
                    type="button"
                    size="sm"
                    renderIcon={Edit}
                    onClick={() => setEditing(true)}
                    disabled={isGeneratingReport}
                  >
                    Edit Scaler Authorization
                  </Button>
                </PermissionGate>
              }
            >
              <div className="record-card__fields">
                <ReadOnlyField
                  label="Authorization #"
                  valueId="authorization-number"
                  value={textValue(record.scalerAuthorizationId)}
                />
                <ReadOnlyField
                  label="Status"
                  valueId="status"
                  value={record.status ? <StatusTag status={record.status} /> : null}
                />
                <ReadOnlyField
                  label="Effective Date"
                  valueId="effective-date"
                  value={textValue(record.authorizationEffectiveDate)}
                />
                <ReadOnlyField
                  label="Expiry Date"
                  valueId="expiry-date"
                  value={textValue(record.authorizationExpiryDate)}
                />
                <ReadOnlyField label="Reg / Dist" valueId="reg-dist" value={textValue(districtText)} />
                <ReadOnlyField
                  label="District Wide?"
                  valueId="district-wide"
                  value={isDistrictWide ? 'Yes' : record?.districtWideInd === 'N' ? 'No' : ''}
                />
                <ReadOnlyField
                  label="Cancellation Date"
                  valueId="cancellation-date"
                  value={textValue(record.cancellationDate)}
                />
                <AuditFields audit={record} />
                <div className="record-card__field--wide record-card__comment">
                  <ReadOnlyField
                    label="Cancellation Reason"
                    valueId="cancellation-reason"
                    value={textValue(record.cancellationReasonTxt)}
                  />
                </div>
              </div>
            </RecordCard>

            <RecordCard title="Job Functions" icon={Tools} testId="scaler-authorization-job-functions">
              {jobFunctionRows.length > 0 ? (
                <div className="record-card__table-scroll">
                  <TableResource
                    headers={[
                      { key: 'label', header: 'Job Function', selected: true },
                    ] as TableHeaderType<(typeof jobFunctionRows)[number]>[]}
                    content={tableContent(jobFunctionRows)}
                    loading={false}
                    error={false}
                    hideHeader
                    size="md"
                  />
                </div>
              ) : (
                <p className="record-card__empty">No job functions recorded.</p>
              )}
            </RecordCard>

            <RecordCard title="Special Forest Products" icon={Product} testId="scaler-authorization-sfp">
              {sfpRows.length > 0 ? (
                <div className="record-card__table-scroll">
                  <TableResource
                    headers={[
                      { key: 'label', header: 'Special Forest Product', selected: true },
                    ] as TableHeaderType<(typeof sfpRows)[number]>[]}
                    content={tableContent(sfpRows)}
                    loading={false}
                    error={false}
                    hideHeader
                    size="md"
                  />
                </div>
              ) : (
                <p className="record-card__empty">No special forest products recorded.</p>
              )}
            </RecordCard>

            {!isDistrictWide ? (
              <RecordCard title="Scale Sites" icon={Location} testId="scaler-authorization-scale-sites">
                <div className="record-card__table-scroll">
                  <TableResource
                    headers={[
                      {
                        key: 'scaleSiteIdNmbr',
                        header: 'Site #',
                        selected: true,
                        // Legacy parity: viewScalerAuthorization.jsp:156-158 links each site number
                        // to scaleSiteView.do. This is the route by which an Industry Scaler reaches a
                        // site record, so rendering it as text left the destination unreachable.
                        renderAs: (value: unknown) => <ScaleSiteLink scaleSiteIdNmbr={value as string} />,
                      },
                      { key: 'siteName', header: 'Site Name', selected: true },
                    ] as TableHeaderType<(typeof scaleSiteRows)[number]>[]}
                    content={tableContent(scaleSiteRows)}
                    loading={false}
                    error={false}
                    size="md"
                    emptyText="No scale sites recorded."
                  />
                </div>
              </RecordCard>
            ) : null}

            <AuthorizationConditionsSection
              asCard
              conditionClassCode="SCA"
              templateFilterField="SCA"
              conditions={record.conditions ?? []}
              setConditions={conditionSetNoop}
              disabled
              readOnly
              showControls={false}
              loadDefaults={false}
              conditionLinkPath="/maintenance/conditions"
              searchConditions={API.scalerAuthorizations.searchActiveScaleAuthConditions}
              getTemplateConditions={API.scalerAuthorizations.getScaleAuthTemplateConditions}
            />
          </div>
        ) : null}
      </Column>

      {confirmDeleteOpen ? (
        <Dialog
          open
          onRequestClose={() => setConfirmDeleteOpen(false)}
          heading="Delete Scaler Authorization"
          variant="confirm"
          data-testid="scaler-authorization-delete-dialog"
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton
              kind="tertiary"
              size="md"
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </CarbonButton>
            <CarbonButton kind="danger" size="md" type="button" onClick={handleDelete} disabled={isDeleting}>
              Delete
            </CarbonButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </Grid>
  );
};

export default ScalerAuthorizationViewPage;
