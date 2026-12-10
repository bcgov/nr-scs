import type { CarbonIconType } from "@carbon/icons-react";
import { InlineNotification, SkeletonText } from "@carbon/react";
import { useQuery } from "@tanstack/react-query";
import { type FC, type ReactNode } from "react";

import PermissionGate from '@/components/PermissionGate';
import Button from "@/components/core/Button";
import RecordCard from "@/components/core/RecordCard";
import RiskRatingTable from "@/components/core/RiskRatingTable";
import { useAuth } from "@/context/auth/useAuth";

import type { RiskRatingSummary } from "@/services/riskAssessment.types";
import { type PERMISSION_TYPE } from '@/context/auth/permissions';
import { useTrailNavigate } from '@/context/breadcrumbTrail';

interface Props {
  isActive: boolean;
  /** Raw entity id (scaler licence no / scale site id); trimmed before use. */
  entityId: string;
  /** react-query key prefix that scopes this tab's cache. */
  queryKeyPrefix: string;
  /** Loads the summaries for the (trimmed) entity id. */
  loadRatings: (
    entityId: string,
    token?: string,
  ) => Promise<RiskRatingSummary[]>;
  /** Builds the assessment view href from an assessment id. */
  assessmentViewPath: (riskQuestionnaireId: number) => string;
  /** Permission the assessment view route requires; passed through to RiskRatingTable. */
  viewPermission: PERMISSION_TYPE;
  /** Permission required to create an assessment for this subject. */
  createPermission: PERMISSION_TYPE;
  /** Shown when there are no assessments (e.g. "No risk assessments found for this scaler."). */
  emptyMessage: string;
  /** Domain-specific wrapper class for the error notification. */
  notificationClassName?: string;
  /**
   * When provided, the "Add Risk Assessment" action is enabled and navigates to this route (the
   * shared routed create page). When omitted, the action stays a disabled "coming later" placeholder.
   */
  createPath?: string;
  /**
   * Drawn as a card on a record's grey pane (nr-cbr's layout), titled with this icon, the Add button
   * in its header. Without it, the older flat panel.
   */
  cardIcon?: CarbonIconType;
}

const LoadErrorNotification: FC<{ loadError: string | null; className?: string }> = ({
  loadError,
  className,
}) =>
  loadError ? (
    <InlineNotification
      kind="error"
      lowContrast
      title="Risk assessments unavailable."
      subtitle={loadError}
      className={className}
    />
  ) : null;

interface RatingsBodyProps {
  loading: boolean;
  loadError: string | null;
  ratings: RiskRatingSummary[];
  /** Shown when the list loaded empty. */
  empty: ReactNode;
  /** Wraps the table (the card's scroll container); the flat panel shows it bare. */
  wrapTable?: (table: ReactNode) => ReactNode;
  assessmentViewPath: (riskQuestionnaireId: number) => string;
  viewPermission: PERMISSION_TYPE;
}

/** A skeleton while loading; nothing after a load error (the notification says why); else the list. */
const RatingsBody: FC<RatingsBodyProps> = ({
  loading,
  loadError,
  ratings,
  empty,
  wrapTable = (table) => table,
  assessmentViewPath,
  viewPermission,
}) => {
  if (loading) {
    return <SkeletonText paragraph lineCount={6} />;
  }
  if (loadError) {
    return null;
  }
  if (ratings.length === 0) {
    return empty;
  }
  return wrapTable(
    <RiskRatingTable rows={ratings} assessmentViewPath={assessmentViewPath} viewPermission={viewPermission} />,
  );
};

/**
 * The read-only "Risk Rating" record tab shared by the Scaler and Scale Site view pages. Both fetch
 * the same summary shape and render the same shell ("Add Risk Assessment" action, section heading,
 * loading skeleton, empty state, then {@link RiskRatingTable}); only the query, view route, empty
 * message and notification styling differ, so those are injected by the thin per-domain wrappers.
 */
const RiskRatingTabView: FC<Props> = ({
  isActive,
  entityId,
  queryKeyPrefix,
  loadRatings,
  assessmentViewPath,
  viewPermission,
  createPermission,
  emptyMessage,
  notificationClassName,
  createPath,
  cardIcon,
}) => {
  const { userToken } = useAuth();
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const navigate = useTrailNavigate();
  const normalizedEntityId = entityId.trim();

  const ratingsQuery = useQuery({
    queryKey: [queryKeyPrefix, normalizedEntityId],
    queryFn: async () => {
      const token = await userToken();
      return loadRatings(normalizedEntityId, token);
    },
    enabled: isActive && normalizedEntityId.length > 0,
  });

  const ratings = ratingsQuery.data ?? [];
  const loading = ratingsQuery.isLoading && !ratingsQuery.data;
  const loadError = ratingsQuery.error?.message ?? null;

  const canCreate = Boolean(createPath);

  const addButton = (
    <PermissionGate permission={createPermission}>
      <Button
        kind={cardIcon ? 'tertiary' : 'primary'}
        size="sm"
        type="button"
        disabled={!canCreate}
        title={canCreate ? undefined : 'Coming in a later release'}
        onClick={canCreate && createPath ? () => navigate(createPath) : undefined}
      >
        Add Risk Assessment
      </Button>
    </PermissionGate>
  );

  if (cardIcon) {
    return (
      <div className="scs__tab-view__panel">
        <RecordCard
          title="Risk Assessments"
          icon={cardIcon}
          testId="record-section-risk-assessments"
          action={addButton}
        >
          <LoadErrorNotification loadError={loadError} className={notificationClassName} />
          <RatingsBody
            loading={loading}
            loadError={loadError}
            ratings={ratings}
            empty={<p className="record-card__empty">{emptyMessage}</p>}
            wrapTable={(table) => <div className="record-card__table-scroll">{table}</div>}
            assessmentViewPath={assessmentViewPath}
            viewPermission={viewPermission}
          />
        </RecordCard>
      </div>
    );
  }

  return (
    <div className="scs__tab-view__panel">
      <LoadErrorNotification loadError={loadError} className={notificationClassName} />

      <div className="scs__view-tab-actions scs__view-tab-actions--top">{addButton}</div>

      {/* Section heading below the tab action, matching the other record tabs (Check Scales,
          Scale Site Summary). */}
      <h4 className="scs__tab-view__section-title">Risk Assessments</h4>

      <RatingsBody
        loading={loading}
        loadError={loadError}
        ratings={ratings}
        empty={<p>{emptyMessage}</p>}
        assessmentViewPath={assessmentViewPath}
        viewPermission={viewPermission}
      />
    </div>
  );
};

export default RiskRatingTabView;
