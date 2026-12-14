import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    Grid,
    Column,
    Button as CarbonButton,
    InlineNotification,
    SkeletonText,
    Tag,
} from '@carbon/react';
import { Calculator, Document, Edit, TrashCan, Tree } from '@carbon/icons-react';
import { useAuth } from '@/context/auth/useAuth';
import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import API from '@/services/APIs';
import { detached } from '@/utils/detached';
import { extractApiError } from '@/utils/extractApiError';
import PermissionGate from '@/components/PermissionGate';
import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import PageTitle from '@/components/core/PageTitle';
import RecordCard from '@/components/core/RecordCard';
import SpeciesProductGradeSummary from '@/components/core/SpeciesProductGradeSummary';
import AuditFields from '@/components/core/AuditFields';
import PageEditActions from '@/components/core/PageEditActions';
import { usePageEdit } from '@/components/core/PageEditActions/usePageEdit';
import CheckScaleForm from '@/components/Form/CheckScaleForm';
import { asString, buildFormValues, buildSpeciesRows } from '@/components/Form/CheckScaleForm/checkScaleViewModel';
import type { CheckScaleApiModel } from '@/services/checkScales.service';
import type { StaticLov } from '@/services/lov.service';
import CheckScaleEditForm from './CheckScaleEditForm';
import './index.scss';
import { useTrailNavigate } from '@/context/breadcrumbTrail';

interface CheckScaleTotals {
    tops?: number | null;
    butts?: number | null;
    length?: number | null;
    volume?: number | null;
    pieces?: number | null;
    netValue?: number | null;
}

const formatNumber = (value: number | string | null | undefined, options?: Intl.NumberFormatOptions): string => {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const numericValue = typeof value === 'string' ? Number(value) : value;
    if (typeof numericValue !== 'number' || Number.isNaN(numericValue)) {
      return String(value);
    }
    return new Intl.NumberFormat('en-CA', options).format(numericValue);
};

const scalerSummaryHref = (licenceNo: string) => `/scalers/view/${encodeURIComponent(licenceNo)}`;

const buildAnalysis = (apiModel: CheckScaleApiModel): {
    originalScale: CheckScaleTotals;
    checkScale: CheckScaleTotals;
    difference: Partial<CheckScaleTotals>;
    variance: Partial<CheckScaleTotals>;
} => {
    // Summary cells default to 0 (legacy format="0"/"0.0"); the Variance % row is always populated.
    const originalScale: CheckScaleTotals = {
        tops: apiModel.originalScaleTotalTops ?? 0,
        butts: apiModel.originalScaleTotalButts ?? 0,
        length: apiModel.originalScaleTotalLength ?? 0,
        volume: apiModel.originalScaleTotalVolume ?? 0,
        pieces: apiModel.originalScaleTotalPieces ?? 0,
        netValue: apiModel.originalScaleNetValue ?? 0,
    };
    const checkScale: CheckScaleTotals = {
        tops: apiModel.chkScaleTotalTops ?? 0,
        butts: apiModel.chkScaleTotalButts ?? 0,
        length: apiModel.chkScaleTotalLength ?? 0,
        volume: apiModel.chkScaleTotalVolume ?? 0,
        pieces: apiModel.chkScaleTotalPieces ?? 0,
        netValue: apiModel.checkScaleNetValue ?? 0,
    };

    const difference: Partial<CheckScaleTotals> = {};
    const variance: Partial<CheckScaleTotals> = {};
    const setDiffAndVar = (key: keyof CheckScaleTotals) => {
        const orig = originalScale[key] ?? 0;
        const chk = checkScale[key] ?? 0;
        difference[key] = orig - chk;
        // Legacy divides the difference by the CHECK total, not the original
        // (TallyBo.getVariance(checkScale, difference) in CheckScaleVwBo) — its `original`
        // parameter name is misleading. Zero check total guards against divide-by-zero.
        variance[key] = chk !== 0 ? ((orig - chk) / chk) * 100 : 0;
    };
    setDiffAndVar('tops');
    setDiffAndVar('butts');
    setDiffAndVar('length');
    setDiffAndVar('volume');
    setDiffAndVar('pieces');
    setDiffAndVar('netValue');

    return { originalScale, checkScale, difference, variance };
};

interface CheckScaleTitleActionsProps {
    showEditor: boolean;
    isLegacyCheckScale: boolean;
    pageEdit: Pick<ReturnType<typeof usePageEdit>, 'save' | 'saving' | 'canSave'>;
    onCancelEdit: () => void;
    onEdit: () => void;
    onCreateLetter: () => void;
    onDelete: () => void;
}

/**
 * The route only requires CHECK_SCALE_QUERY, so every control that does something names its own
 * permission — §I gives this row CR/RU to the field roles and the D to the administrator alone. As
 * nr-cbr: Edit first (it edits the whole page), the tertiary record actions, then Delete last as
 * danger--tertiary; no Back button, the breadcrumb is the way back. While editing, only Cancel / Save
 * changes. A legacy record has neither Edit nor Delete. Add Check Scale lives on the Scaler's Check
 * Scales tab and the Create menu, not on a check scale.
 */
const CheckScaleTitleActions: React.FC<CheckScaleTitleActionsProps> = ({
    showEditor,
    isLegacyCheckScale,
    pageEdit,
    onCancelEdit,
    onEdit,
    onCreateLetter,
    onDelete,
}) => {
    if (showEditor) {
        return (
            // PageEditActions keeps focus in the field being typed in (holdFocus on its buttons).
            <div className="page-title-actions">
                <PageEditActions
                    onCancel={onCancelEdit}
                    onSave={pageEdit.save}
                    saving={pageEdit.saving}
                    canSave={pageEdit.canSave}
                />
            </div>
        );
    }
    return (
        <div className="page-title-actions">
            {isLegacyCheckScale ? null : (
                <PermissionGate permission={PERMISSIONS.CHECK_SCALE_UPDATE}>
                    <CarbonButton kind="tertiary" size="md" type="button" renderIcon={Edit} onClick={onEdit}>
                        Edit Check Scale
                    </CarbonButton>
                </PermissionGate>
            )}
            <PermissionGate permission={PERMISSIONS.CHECK_SCALE_ADVISORY_LETTER_CREATE}>
                <CarbonButton kind="tertiary" size="md" type="button" renderIcon={Document} onClick={onCreateLetter}>
                    Create Letter
                </CarbonButton>
            </PermissionGate>
            {isLegacyCheckScale ? null : (
                <PermissionGate permission={PERMISSIONS.CHECK_SCALE_DELETE}>
                    <CarbonButton
                        kind="danger--tertiary"
                        size="md"
                        type="button"
                        renderIcon={TrashCan}
                        onClick={onDelete}
                    >
                        Delete
                    </CarbonButton>
                </PermissionGate>
            )}
        </div>
    );
};

interface CheckScaleViewPageProps {
    /**
     * Open with the record's edit in place already showing: the `/check-scales/edit/:id` route renders
     * the view this way, so existing links and bookmarks still land in the editor.
     */
    initialEditing?: boolean;
}

const CheckScaleViewPage: React.FC<CheckScaleViewPageProps> = ({ initialEditing = false }) => {
    const { checkScaleId } = useParams<{ checkScaleId: string }>();
    const navigate = useNavigate();
    // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
    const trailNavigate = useTrailNavigate();
    const location = useLocation();
    // The Check Scales tabs pass the list URL as { backTo } route state so post-delete (and the load-error Back) return
    // to the list, not to browser history (which can be the deleted record's own Edit page).
    const backTo = (location.state as { backTo?: string } | null)?.backTo;
    const { userToken } = useAuth();
    const { can } = usePermissions();
    const queryClient = useQueryClient();
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [deleteError, setDeleteError] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);
    // nr-cbr's edit in place: "Edit Check Scale" turns the details and comparison cards into the form. It is
    // the page's only edit, so Edit — and, while editing, Cancel / Save changes in place of the record
    // actions — sit in the title bar.
    const [editing, setEditing] = useState(initialEditing);
    const pageEdit = usePageEdit();
    const [checkScaleTypeOptions, setCheckScaleTypeOptions] = useState<StaticLov[]>([]);
    const [speciesLov, setSpeciesLov] = useState<StaticLov[]>([]);
    const [productLov, setProductLov] = useState<StaticLov[]>([]);
    const [gradeLov, setGradeLov] = useState<StaticLov[]>([]);

    useEffect(() => {
        let cancelled = false;
        const loadLovs = async () => {
            try {
                const token = await userToken();
                const [typeLov, species, product, grade] = await Promise.all([
                    API.lov.getStaticLov({ tableKey: 'CHECK_SCALE_TYPE_CODE' }, token),
                    API.lov.getStaticLov({ tableKey: 'SCALE_SPECIES_CODE' }, token),
                    API.lov.getStaticLov({ tableKey: 'SCALE_PRODUCT_CODE' }, token),
                    API.lov.getStaticLov({ tableKey: 'SCALE_GRADE_CODE' }, token),
                ]);
                if (!cancelled) {
                    setCheckScaleTypeOptions(typeLov ?? []);
                    setSpeciesLov(species ?? []);
                    setProductLov(product ?? []);
                    setGradeLov(grade ?? []);
                }
            } catch {
                if (!cancelled) {
                    setCheckScaleTypeOptions([]);
                    setSpeciesLov([]);
                    setProductLov([]);
                    setGradeLov([]);
                }
            }
        };
        detached(loadLovs());
        return () => {
            cancelled = true;
        };
    }, [userToken]);

    const { data, isLoading, isError } = useQuery<CheckScaleApiModel, Error>({
        queryKey: ['checkScale', checkScaleId],
        queryFn: async () => {
            const token = await userToken();
            if (!checkScaleId) {
                throw new Error('Check Scale ID is not provided');
            }
            return (await API.checkScale.getCheckScale(checkScaleId, token)) as unknown as CheckScaleApiModel;
        },
        enabled: !!checkScaleId,
    });

    const speciesRows = useMemo(
        () => buildSpeciesRows(data?.speciesSummary, speciesLov, gradeLov, productLov),
        [data?.speciesSummary, speciesLov, gradeLov, productLov],
    );

    const goBack = () => {
        if (backTo) {
            detached(navigate(backTo));
        } else {
            detached(navigate(-1));
        }
    };

    const handleDelete = async () => {
        if (!checkScaleId) {
          return;
        }
        setDeleteError('');
        setIsDeleting(true);
        try {
            const token = await userToken();
            await API.checkScale.deleteCheckScale(checkScaleId, token);
            // Drop only the cached tab lists so the scaler / scale site Check Scales tabs no longer
            // show the deleted row. Deliberately NOT removing ['checkScale', checkScaleId]: that
            // query is still this page's active observer, and dropping it would trigger a doomed
            // refetch of the just-deleted id (GET -> 404) before we navigate away.
            queryClient.removeQueries({ queryKey: ['scaler-check-scales'] });
            queryClient.removeQueries({ queryKey: ['scale-site-check-scales'] });
            setDeleteConfirmOpen(false);
            goBack();
        } catch (err) {
            setDeleteConfirmOpen(false);
            setDeleteError(extractApiError(err, 'Delete failed'));
        } finally {
            setIsDeleting(false);
        }
    };

    // Leaving the edit (Cancel, or after a save): back to the values. Opened through the edit route,
    // the address returns to the view's too, keeping the route state (backTo) the edit link carried.
    const endEditing = () => {
        setEditing(false);
        if (initialEditing && checkScaleId) {
            detached(
                navigate(`/check-scales/view/${encodeURIComponent(checkScaleId)}`, {
                    replace: true,
                    state: location.state,
                }),
            );
        }
    };
    const title = checkScaleId ? `Check Scale ${checkScaleId}` : 'Check Scale';
    // As the Scaler record: the section, then the search that leads here. Check scales are reached from
    // a scaler's (or a scale site's) Check Scales tab, so the trail runs back to the scaler search; a
    // role without it gets no trail to a page it cannot open.
    const breadCrumbs = can(PERMISSIONS.SCALER_QUERY)
        ? [
            { name: 'Queries', path: '/client' },
            { name: 'Scaler Search', path: '/scalers' },
        ]
        : undefined;

    if (isLoading) {
        return (
            <Grid fullWidth className="default-grid view-check-scale">
                <PageTitle title={title} breadCrumbs={breadCrumbs} />
                <Column sm={4} md={8} lg={16}>
                    <SkeletonText paragraph lineCount={10} />
                </Column>
            </Grid>
        );
    }

    if (isError || !data) {
        return (
            <Grid fullWidth className="default-grid view-check-scale">
                <PageTitle title={title} breadCrumbs={breadCrumbs} />
                <Column sm={4} md={8} lg={16}>
                    <InlineNotification
                        kind="error"
                        lowContrast
                        hideCloseButton
                        title="Could not load check scale"
                        subtitle="Could not retrieve check scale data."
                    />
                    <Button kind="secondary" type="button" className="view-check-scale__error-back" onClick={goBack}>
                        Back
                    </Button>
                </Column>
            </Grid>
        );
    }

    // View displays net value at 0 decimals to match legacy format="0".
    const formValues = buildFormValues(data, 0);
    const { originalScale, checkScale, difference, variance } = buildAnalysis(data);

    // Legacy (LGCS) check scales, imported from the previous system, are read-only (legacy
    // viewCheckScale.jsp disabled Edit Record and Delete on CheckScaleBo.LEGACY_CKSC). Rather than greyed-out
    // buttons, Edit and Delete are not offered at all, and a "Legacy record" tag and a notice say why. The
    // edit route opens such a record on its values rather than in the editor.
    const isLegacyCheckScale = data.ckscType === 'LGCS';
    const showEditor = editing && !isLegacyCheckScale;
    const checkScaleNumber = <span className="view-check-scale__check-scale-id">{asString(data.checkScaleId)}</span>;

    const summaryRow = (label: string, totals: Partial<CheckScaleTotals>, percent = false) => {
        const whole: Intl.NumberFormatOptions = percent
            ? { minimumFractionDigits: 1, maximumFractionDigits: 1 }
            : { maximumFractionDigits: 0 };
        const tenth: Intl.NumberFormatOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
        return (
            <TableRow>
                <TableCell className="view-check-scale__label">{label}</TableCell>
                <TableCell>{formatNumber(totals.tops, whole)}</TableCell>
                <TableCell>{formatNumber(totals.butts, whole)}</TableCell>
                <TableCell>{formatNumber(totals.length, tenth)}</TableCell>
                <TableCell>{formatNumber(totals.volume, tenth)}</TableCell>
                <TableCell>{formatNumber(totals.pieces, whole)}</TableCell>
                <TableCell>{formatNumber(totals.netValue, whole)}</TableCell>
            </TableRow>
        );
    };

    return (
        // Laid out as nr-cbr's record pages: the title and the record's actions, then its sections as
        // white cards on a grey pane.
        <Grid fullWidth className="default-grid view-check-scale">
            <PageTitle title={title} breadCrumbs={breadCrumbs}>
                {/* As nr-cbr's "Archived" on a structure: the record's state, beside its title. */}
                {isLegacyCheckScale ? (
                    <Tag type="gray" size="md" className="page-title-tag" data-testid="check-scale-legacy-tag">
                        Legacy record
                    </Tag>
                ) : null}
                {/* Edit, Create Letter and Delete — or, while editing, Cancel / Save changes. */}
                <CheckScaleTitleActions
                    showEditor={showEditor}
                    isLegacyCheckScale={isLegacyCheckScale}
                    pageEdit={pageEdit}
                    onCancelEdit={endEditing}
                    onEdit={() => setEditing(true)}
                    onCreateLetter={() =>
                        trailNavigate(`/check-scales/${encodeURIComponent(String(data.checkScaleId))}/advisory-letter`)
                    }
                    onDelete={() => setDeleteConfirmOpen(true)}
                />
            </PageTitle>

            <Column sm={4} md={8} lg={16}>
                <div className="record-page__pane">
                    {isLegacyCheckScale ? (
                        <InlineNotification
                            kind="info"
                            lowContrast
                            hideCloseButton
                            subtitle="This check scale was imported from the previous system and can't be edited or deleted."
                            data-testid="check-scale-legacy-notice"
                        />
                    ) : null}
                    {deleteError && (
                        <InlineNotification
                            kind="error"
                            lowContrast
                            title="Delete failed"
                            subtitle={deleteError}
                            onCloseButtonClick={() => setDeleteError('')}
                        />
                    )}

                    {showEditor && checkScaleId ? (
                        <CheckScaleEditForm
                            checkScaleId={checkScaleId}
                            checkScale={data}
                            checkScaleTypeOptions={checkScaleTypeOptions}
                            checkScaleNumber={checkScaleNumber}
                            pageEdit={pageEdit.binding}
                            onDone={endEditing}
                        />
                    ) : (
                        <CheckScaleForm
                            mode="view"
                            values={formValues}
                            checkScaleTypeOptions={checkScaleTypeOptions}
                            licenceLinkHref={scalerSummaryHref}
                            checkScaleNumber={checkScaleNumber}
                            cardFields={<AuditFields audit={data} />}
                        />
                    )}

                    <RecordCard title="Check Scale Summary" icon={Calculator} testId="check-scale-summary">
                        <div className="record-card__table-scroll">
                            <Table
                                size="md"
                                useZebraStyles
                                aria-label="Check scale summary"
                                className="view-check-scale__summary-table"
                            >
                                <TableHead>
                                    <TableRow>
                                        <TableHeader scope="col">Totals</TableHeader>
                                        <TableHeader scope="col">Tops</TableHeader>
                                        <TableHeader scope="col">Butts</TableHeader>
                                        <TableHeader scope="col">Length</TableHeader>
                                        <TableHeader scope="col">Volume</TableHeader>
                                        <TableHeader scope="col">Pieces</TableHeader>
                                        <TableHeader scope="col">Net Value</TableHeader>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {summaryRow('Original:', originalScale)}
                                    {summaryRow('Check:', checkScale)}
                                    {summaryRow('Difference:', difference)}
                                    {summaryRow('Variance %:', variance, true)}
                                </TableBody>
                            </Table>
                        </div>
                    </RecordCard>

                    <RecordCard title="Species Product Grade Summary" icon={Tree} testId="check-scale-species">
                        {speciesRows.length ? (
                            <div className="record-card__table-scroll">
                                <SpeciesProductGradeSummary rows={speciesRows} isSortable size="md" />
                            </div>
                        ) : (
                            <p className="record-card__empty">
                                This check scale has no species product grade rows.
                            </p>
                        )}
                    </RecordCard>
                </div>
            </Column>

            {deleteConfirmOpen ? (
                <Dialog
                    open
                    onRequestClose={() => setDeleteConfirmOpen(false)}
                    heading="Delete Check Scale"
                    variant="confirm"
                    data-testid="check-scale-delete-dialog"
                >
                    <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
                    <DialogActions>
                        <CarbonButton kind="tertiary" size="md" type="button" onClick={() => setDeleteConfirmOpen(false)}>
                            Cancel
                        </CarbonButton>
                        <CarbonButton
                            kind="danger"
                            size="md"
                            type="button"
                            onClick={() => detached(handleDelete())}
                            disabled={isDeleting}
                        >
                            Delete
                        </CarbonButton>
                    </DialogActions>
                </Dialog>
            ) : null}
        </Grid>
    );
};

export default CheckScaleViewPage;
