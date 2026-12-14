import { Edit, Identification, Save as SaveIcon } from '@carbon/icons-react';
import { Button as CarbonButton, Column, Form, Grid, InlineNotification } from '@carbon/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageEditActions from '@/components/core/PageEditActions';
import PageTitle from '@/components/core/PageTitle';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import AuditFields from '@/components/core/AuditFields';
import PermissionGate from '@/components/PermissionGate';
import type { PERMISSION_TYPE } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import type {
  RiskAssessmentDetailBase,
  RiskAssessmentSaveRequest,
  RiskAssessmentSection,
} from '@/services/riskAssessment.types';
import { detached } from '@/utils/detached';
import { extractApiError } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';

import RiskAssessmentQuestionnaire from './RiskAssessmentQuestionnaire';
import { buildSelections, unansweredQuestionErrors, type Selections } from './riskAssessmentQuestionnaireUtils';

import './index.scss';

/**
 * view = the assessment read-only, with "Edit Risk Assessment" to edit it in place; edit = the same
 * view with the editor already open (the `/edit/:id` route); create = add a new one.
 */
export type RiskAssessmentFormMode = 'view' | 'edit' | 'create';

/** A read-only field shown in the assessment's domain-specific header (e.g. Licence #, Site Name). */
export interface RiskAssessmentHeaderField {
  id: string;
  label: string;
  value: string;
}

/**
 * Everything the shared risk-assessment form needs that differs between the scaler and scale-site
 * features: labels, routes, the API calls, and the domain-specific header fields. The same config
 * drives all three surfaces (view, edit, create) for one entity.
 */
export interface RiskAssessmentFormConfig<D extends RiskAssessmentDetailBase> {
  /** Breadcrumb label for the list page. */
  listLabel: string;
  /** List/search route; also the base for the edit route and the post-save redirect. */
  listPath: string;
  /**
   * The permission the edit route requires, so view mode can gate its "Edit Risk Assessment" on it. Injected per
   * subject rather than hardcoded, because the scaler and scale-site assessments are governed by
   * different permissions — the same reason `RiskRatingTable` takes a `viewPermission`.
   *
   * Who it actually hides Edit from: the **read-only** columns that can open an assessment but not
   * author one — `SCS_CLERICAL`, `SCS_BRANCH_SYS_SUPPORT`, `SCS_REGIONAL_MANAGER` and
   * `SCS_DIST_MANAGER`. Without it the view page would offer them an editor whose save the API refuses.
   *
   * (This gate was added while §D's lone "Risk Rating Criteria" `CR` was read as the ceiling, when it
   * hid Edit from the scaling managers too. They now hold `_UPDATE` under the "risk follows the record"
   * rule — see `RolePermissions`' class javadoc — so the gate is unchanged but its audience is not.)
   */
  updatePermission: PERMISSION_TYPE;
  /** Heading for the domain header block, e.g. "Scaler Record" / "Scale Site Record". */
  recordSectionTitle: string;
  getAssessment: (id: number, token?: string) => Promise<D>;
  updateAssessment: (
    id: number,
    request: RiskAssessmentSaveRequest,
    token?: string,
  ) => Promise<D>;
  /**
   * Load the blank "create" payload (active-template questionnaire + record header) for an entity id
   * (scaler licence no / scale site id). Required only for the create surface.
   */
  createInit?: (entityId: string, token?: string) => Promise<D>;
  /** Persist a new assessment for an entity id. Required only for the create surface. */
  create?: (
    entityId: string,
    request: RiskAssessmentSaveRequest,
    token?: string,
  ) => Promise<D>;
  /**
   * The Risk Rating tab's list query key for an owning entity id (scaler licence no / scale site id).
   * After a successful create *or* update the cached list is dropped, so the saved assessment shows
   * up on return rather than the pre-save row.
   */
  riskRatingsQueryKey?: (entityId: string) => unknown[];
  /**
   * The owning entity id (scaler licence no / scale site id) carried on a loaded assessment.
   *
   * Create knows that id from the route (`entityId`), but edit and view only know the assessment id,
   * so this is how the update path finds the Risk Rating tab cache it has to drop. Reads the same
   * field {@link successRedirect} builds its path from.
   */
  entityIdFromDetail: (detail: D) => string | null | undefined;
  /** Where Cancel returns from the create surface — the record's Risk Rating tab. */
  createReturnPath?: (entityId: string) => string;
  /**
   * Breadcrumb trail for the create surface. Create is launched from (and returns to) the owning
   * record, so this is a record trail (e.g. Scale Sites → Scale Site 123 → Create), not the
   * assessment search trail used by view/edit. Required only for the create surface.
   */
  createBreadcrumbs?: (entityId: string) => { name: string; path?: string }[];
  /** The domain header fields, rendered read-only in a four-column grid. */
  headerFields: (detail: D | null) => RiskAssessmentHeaderField[];
  /** The record's Risk Rating tab: where a successful create lands. */
  successRedirect: (detail: D) => string;
}

type Snapshot = {
  selections: Selections;
  comments: string;
};

/**
 * Every question in the active template must be answered before an assessment can be saved (matches
 * the backend "full save" rule). The rule's message when a question has no answer: shown over the
 * questions, not as a banner.
 */
const UNANSWERED_MESSAGE = 'All questions must be answered in order to save the assessment.';

/** No answers to check while the assessment is only being viewed. */
const NO_ANSWER_ERRORS: Record<string, string> = {};

function toResponses(sections: RiskAssessmentSection[], selections: Selections) {
  return sections.flatMap((section) =>
    (section.questions ?? [])
      .filter((question) => question.questionId != null)
      .map((question) => ({
        questionId: question.questionId as number,
        answerId: selections[question.questionId as number] ?? null,
      })),
  );
}

type Crumb = { name: string; path?: string };

/** Create's record trail (or a bare "Create"); view/edit's assessment search trail. */
function riskAssessmentBreadcrumbs<D extends RiskAssessmentDetailBase>(
  config: RiskAssessmentFormConfig<D>,
  isCreate: boolean,
  entityId: string | undefined,
  resolvedId: number,
): Crumb[] {
  if (!isCreate) {
    return [
      { name: config.listLabel, path: config.listPath },
      { name: resolvedId > 0 ? String(resolvedId) : '' },
    ];
  }
  if (entityId && config.createBreadcrumbs) {
    return config.createBreadcrumbs(entityId);
  }
  return [{ name: 'Create' }];
}

function riskAssessmentFormClassName(readOnly: boolean, editingInPlace: boolean): string {
  let className = 'risk-assessment-form scs__form';
  if (readOnly) {
    className += ' risk-assessment-form--view';
  }
  if (editingInPlace) {
    className += ' record-edit';
  }
  return className;
}

/**
 * The title bar's actions. Create has its two page actions. An existing assessment is edited in place,
 * and the edit covers the whole page, so its Edit — and, while editing, Cancel / Save changes — sit here.
 * No Back button — the breadcrumb is the way back, as nr-cbr.
 */
function RiskAssessmentTitleActions({
  isCreate,
  editingInPlace,
  isSubmitting,
  isLoading,
  hasDetail,
  updatePermission,
  onCancelCreate,
  onCancelEdit,
  onSave,
  onStartEdit,
}: {
  isCreate: boolean;
  editingInPlace: boolean;
  isSubmitting: boolean;
  isLoading: boolean;
  hasDetail: boolean;
  updatePermission: PERMISSION_TYPE;
  onCancelCreate: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onStartEdit: () => void;
}) {
  if (isCreate) {
    return (
      <div className="page-title-actions">
        <Button kind="secondary" onMouseDown={holdFocus} onClick={onCancelCreate} disabled={isSubmitting} noIcon>
          Cancel
        </Button>
        <Button
          kind="primary"
          renderIcon={SaveIcon}
          onMouseDown={holdFocus}
          onClick={onSave}
          disabled={isSubmitting || isLoading || !hasDetail}
        >
          {isSubmitting ? 'Saving…' : 'Save'}
        </Button>
      </div>
    );
  }
  return (
    <div className="page-title-actions">
      {editingInPlace ? (
        <PageEditActions
          onCancel={onCancelEdit}
          onSave={onSave}
          saving={isSubmitting}
          canSave={!isLoading && hasDetail}
        />
      ) : (
        <PermissionGate permission={updatePermission}>
          <CarbonButton
            kind="tertiary"
            size="md"
            type="button"
            renderIcon={Edit}
            onClick={onStartEdit}
            disabled={isLoading || !hasDetail}
          >
            Edit Risk Assessment
          </CarbonButton>
        </PermissionGate>
      )}
    </div>
  );
}

/**
 * The data-driven risk assessment form shared by the scaler and scale-site features across all three
 * surfaces — view (read-only), edit (update an existing assessment), and create (add a new one). View
 * and edit are one page, edited in place as nr-cbr edits a card: "Edit Risk Assessment" in the title bar
 * turns the questionnaire's answers and comments into inputs — the whole page — and while it is open the
 * title bar shows only Cancel / Save changes; the `/edit/:id` route opens the page with the editor open. The
 * questionnaire, product-rule totals, comments field, and Risk Levels table come from
 * {@link RiskAssessmentQuestionnaire}; only the header fields, labels, routes, and API calls differ,
 * and those come from {@link RiskAssessmentFormConfig}. View/edit read the assessment id from the
 * route (`riskQuestionnaireId`); create takes the owning entity id via {@code entityId} and persists
 * a brand-new assessment (no route assessment id exists yet).
 */
function RiskAssessmentForm<D extends RiskAssessmentDetailBase>({
  config,
  mode,
  title,
  entityId,
}: {
  config: RiskAssessmentFormConfig<D>;
  /** view (read-only), edit, or create. */
  mode: RiskAssessmentFormMode;
  /** Page title shown in the header (e.g. "Scaler Risk Assessment - View"). */
  title: string;
  /** The owning entity id (scaler licence no / scale site id) — required for create mode. */
  entityId?: string;
}) {
  const { riskQuestionnaireId } = useParams<{ riskQuestionnaireId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const isCreate = mode === 'create';
  // The view's edit in place; the /edit/ route opens with it already on.
  const [editingInPlace, setEditingInPlace] = useState(mode === 'edit');
  const isEditing = isCreate || editingInPlace;
  const readOnly = !isEditing;

  const [detail, setDetail] = useState<D | null>(null);
  const [selections, setSelections] = useState<Selections>({});
  const [comments, setComments] = useState('');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // A failed load or save (the banner), apart from the every-question rule (shown over the questions).
  const [formError, setFormError] = useState<string | null>(null);

  const resolvedId = useMemo(() => Number(riskQuestionnaireId ?? 0), [riskQuestionnaireId]);
  const sections = useMemo(() => detail?.sections ?? [], [detail]);

  // The every-question rule, applied to the answers as they are now and shown as nr-cbr shows a
  // form's errors (useFieldErrors): a question's mark once it is left unanswered, every one after Save.
  const answerErrors = useMemo(
    () => (isEditing ? unansweredQuestionErrors(sections, selections) : NO_ANSWER_ERRORS),
    [isEditing, sections, selections],
  );
  const {
    shown: shownAnswerErrors,
    leave,
    submit,
    reset: resetAnswerErrors,
  } = useFieldErrors<string>(answerErrors);
  // The rule's message over the questions shows whenever a question is marked.
  const unansweredError = Object.keys(shownAnswerErrors).length > 0 ? UNANSWERED_MESSAGE : null;
  const riskRatings = useMemo(() => detail?.riskRatings ?? [], [detail]);
  const headerFields = config.headerFields(detail);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      setIsLoading(true);
      setFormError(null);
      try {
        const token = await userToken();

        let data: D;
        if (isCreate) {
          if (!entityId || !config.createInit) {
            setFormError('Invalid record.');
            return;
          }
          data = await config.createInit(entityId, token);
        } else {
          if (!Number.isFinite(resolvedId) || resolvedId <= 0) {
            setFormError('Invalid Risk Assessment ID.');
            return;
          }
          data = await config.getAssessment(resolvedId, token);
        }
        if (!mounted) {
          return;
        }

        const initialSelections = buildSelections(data.sections ?? []);
        const initialComments = data.comments ?? '';

        setDetail(data);
        setSelections(initialSelections);
        setComments(initialComments);
        setSnapshot({ selections: initialSelections, comments: initialComments });
      } catch (e) {
        if (mounted) {
          setFormError(extractApiError(e, 'Could not load record.'));
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    detached(load());
    return () => {
      mounted = false;
    };
  }, [isCreate, entityId, resolvedId, userToken, config]);

  const onSelect = (questionId: number, value: string) => {
    setSelections((prev) => ({ ...prev, [questionId]: value === '' ? null : Number(value) }));
    setFormError(null);
  };

  const resetToSnapshot = () => {
    if (!snapshot) {
      return;
    }
    setSelections(snapshot.selections);
    setComments(snapshot.comments);
    setFormError(null);
  };

  /**
   * Back to the read-only view. Opened from the `/edit/:id` route, the address goes back to the view's
   * too (replaced, so the browser's Back does not reopen the editor).
   */
  const leaveEditInPlace = () => {
    setEditingInPlace(false);
    resetAnswerErrors();
    if (mode === 'edit' && resolvedId > 0) {
      detached(navigate(`${config.listPath}/view/${resolvedId}`, { replace: true }));
    }
  };

  /** Cancel: what was changed is dropped and the view shows the saved assessment again. */
  const cancelEditInPlace = () => {
    resetToSnapshot();
    leaveEditInPlace();
  };

  /**
   * Drop the owning record's cached Risk Rating tab list, so a save is reflected on return instead of
   * the pre-save row. Queries default to refetchOnMount:false + a 3h staleTime, so removing forces a
   * fresh fetch when the tab remounts (invalidate alone would keep serving the stale cached list).
   */
  const dropCachedRiskRatings = (owningEntityId: string | null | undefined) => {
    if (owningEntityId && config.riskRatingsQueryKey) {
      queryClient.removeQueries({ queryKey: config.riskRatingsQueryKey(owningEntityId) });
    }
  };

  /** Create: persist the new assessment, then land on the record's Risk Rating tab. */
  const saveNew = async (owningEntityId: string, payload: RiskAssessmentSaveRequest) => {
    if (!config.create) {
      return;
    }
    setIsSubmitting(true);
    const token = await userToken();
    const created = await config.create(owningEntityId, payload, token);
    dropCachedRiskRatings(owningEntityId);
    detached(navigate(config.successRedirect(created)));
  };

  /** Edit: persist the changes, then go back to the view with the saved assessment. */
  const saveExisting = async (current: D, payload: RiskAssessmentSaveRequest) => {
    setIsSubmitting(true);
    const token = await userToken();
    const updated = await config.updateAssessment(resolvedId, payload, token);
    // An update can move the assessment into a different Risk Level band, so the tab's cached row
    // is stale exactly as it is after a create. Keyed off the *saved* record; the owning entity
    // cannot change on an edit, so `detail` is the fallback when the response omits the id.
    dropCachedRiskRatings(config.entityIdFromDetail(updated) ?? config.entityIdFromDetail(current));
    // Back to the view with the saved assessment: the update's response when it carries the
    // questionnaire, else what was just saved.
    if (updated?.sections) {
      const savedSelections = buildSelections(updated.sections);
      const savedComments = updated.comments ?? '';
      setDetail(updated);
      setSelections(savedSelections);
      setComments(savedComments);
      setSnapshot({ selections: savedSelections, comments: savedComments });
    } else {
      setSnapshot({ selections, comments });
    }
    leaveEditInPlace();
  };

  const onSave = async () => {
    if (!detail) {
      return;
    }
    try {
      setFormError(null);

      // Always send the box value (an empty string explicitly clears the comment). Omitting the
      // field is reserved as the API's "leave unchanged" signal, which the UI never intends.
      const payload: RiskAssessmentSaveRequest = {
        comments,
        responses: toResponses(sections, selections),
      };

      // Create needs the owning entity and a create call; edit needs the assessment's id.
      const canSave = isCreate ? Boolean(entityId && config.create) : resolvedId > 0;
      if (!canSave) {
        return;
      }
      // Edit mirrors create: every question must be answered (see RiskQuestionnaireService.save ->
      // requireAllAnswered). This replaced the earlier ERR-002 "at least one answer" rule — a
      // sub-complete assessment rates below the lowest risk band, which the banded DB view filters
      // out, so it would silently vanish from the Risk Rating tab and every search. Guarding here
      // keeps the user on the form with a clear message instead of letting the under-complete save
      // reach the API (where the vanished record then surfaced a misleading "record not found" 404).
      if (!submit()) {
        scrollToError();
        return;
      }
      if (isCreate) {
        await saveNew(entityId as string, payload);
      } else {
        await saveExisting(detail, payload);
      }
    } catch (e) {
      setFormError(extractApiError(e, 'Could not save record.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Create's Cancel leaves the page the way the user came: the caller's `backTo`, else the record's
   * Risk Rating tab, else the previous page.
   */
  const onCancelCreate = () => {
    const backTo = (location.state as { backTo?: string } | null)?.backTo;
    if (backTo) {
      detached(navigate(backTo));
    } else if (entityId && config.createReturnPath) {
      detached(navigate(config.createReturnPath(entityId)));
    } else {
      detached(navigate(-1));
    }
  };

  // The view shows the answers and comments as text; while editing or creating, their controls are
  // disabled while loading/saving. The header, ID and totals are ReadOnlyFields in every mode.
  const editingDisabled = !isEditing || isSubmitting || isLoading;

  return (
    // Laid out as nr-cbr's inspection record: the title with the actions beside it, then the record
    // header, the questionnaire's sections, the totals and the comments as cards on a grey pane.
    <Grid fullWidth className="default-grid risk-assessment-page">
      <PageTitle
        title={title}
        breadCrumbs={riskAssessmentBreadcrumbs(config, isCreate, entityId, resolvedId)}
      >
        <RiskAssessmentTitleActions
          isCreate={isCreate}
          editingInPlace={editingInPlace}
          isSubmitting={isSubmitting}
          isLoading={isLoading}
          hasDetail={Boolean(detail)}
          updatePermission={config.updatePermission}
          onCancelCreate={onCancelCreate}
          onCancelEdit={cancelEditInPlace}
          onSave={() => detached(onSave())}
          onStartEdit={() => {
            resetAnswerErrors();
            setEditingInPlace(true);
          }}
        />
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        <Form
          onSubmit={(e) => e.preventDefault()}
          className={riskAssessmentFormClassName(readOnly, editingInPlace)}
          data-testid={editingInPlace ? 'risk-assessment-edit-form' : undefined}
        >
          <div className="risk-assessment__fieldset scs__disabled-plain record-page__pane">
            {formError ? (
              <InlineNotification
                id="risk-assessment-form-error"
                kind="error"
                lowContrast
                title="Error"
                subtitle={formError}
              />
            ) : null}

            {/* The record the assessment is for: fixed in every mode, so label-over-value text, each value
                under the id its read-only input carried (the E2E suite reads them by id). */}
            <RecordCard
              title={config.recordSectionTitle}
              icon={Identification}
              testId="risk-assessment-record"
            >
              <div className="record-card__fields">
                {headerFields.map((field) => (
                  <ReadOnlyField key={field.id} label={field.label} valueId={field.id} value={field.value} />
                ))}
                {!isCreate && !editingInPlace ? <AuditFields audit={detail} loading={isLoading} /> : null}
              </div>
            </RecordCard>

            <RiskAssessmentQuestionnaire
              sections={sections}
              riskRatings={riskRatings}
              selections={selections}
              comments={comments}
              readOnly={readOnly}
              disabled={editingDisabled}
              onSelect={onSelect}
              onCommentsChange={setComments}
              assessmentId={resolvedId > 0 ? String(resolvedId) : ''}
              unansweredError={unansweredError}
              answerErrors={shownAnswerErrors}
              onQuestionBlur={(questionId) => leave(String(questionId))}
            />
          </div>
        </Form>
      </Column>
    </Grid>
  );
}

export default RiskAssessmentForm;
