import { InlineNotification, SkeletonText } from '@carbon/react';
import type { ReactNode } from 'react';

import type { CarbonIconType } from '@carbon/icons-react';

import EmptySection from '@/components/core/EmptySection';
import RecordCard from '@/components/core/RecordCard';
import { StatusFilterSelect } from '@/components/Form/StatusFilterSelect';
import type { StatusFilterValue } from '@/hooks/useStatusFilter';

/** The subset of `useAuthorizationLetterDownload`'s result this shell needs. */
type LetterState = {
  error: string | null;
  busyId: number | null;
  clearError: () => void;
};

type Props = {
  /** The permission-gated Add button, rendered above the body in every state. */
  addAction: ReactNode;
  isPending: boolean;
  isError: boolean;
  /** Shown when the list request fails. */
  errorDescription: string;
  letter: LetterState;
  /** Entity-specific notification class (`view-scaler__notification` and friends). */
  notificationClassName: string;
  statusFilterId: string;
  status: StatusFilterValue;
  onStatusChange: (value: StatusFilterValue) => void;
  /** True when the status filter leaves no rows; shows the empty state instead of the table. */
  isEmpty: boolean;
  emptyDescription: string;
  /** The entity's own authorizations table. */
  children: ReactNode;
  /**
   * Drawn as a card on a record's grey pane (nr-cbr's layout): the Add button in the card's header,
   * an empty list or a failed load as a sentence. Without it, the older flat panel.
   */
  card?: { title: string; icon: CarbonIconType; testId?: string };
};

/** The letter-download notifications: a failed download, and one in progress. */
const LetterNotifications = ({ letter, className }: { letter: LetterState; className: string }) => (
  <>
    {letter.error ? (
      <InlineNotification
        kind="error"
        lowContrast
        title="Authorization letter unavailable."
        subtitle={letter.error}
        className={className}
        onCloseButtonClick={letter.clearError}
      />
    ) : null}

    {letter.busyId !== null ? (
      <InlineNotification
        kind="info"
        lowContrast
        title="Downloading letter"
        subtitle="Please wait while the letter is downloaded."
        className={className}
        hideCloseButton
      />
    ) : null}
  </>
);

/** The shell drawn as a card on a record's grey pane (see `Props.card`). */
const AuthorizationsCard = ({
  addAction,
  isPending,
  isError,
  errorDescription,
  letter,
  notificationClassName,
  statusFilterId,
  status,
  onStatusChange,
  isEmpty,
  emptyDescription,
  children,
  card,
}: Props & { card: NonNullable<Props['card']> }) => (
  <div className="scs__tab-view__panel">
    <RecordCard title={card.title} icon={card.icon} testId={card.testId} action={addAction}>
      {isPending ? <SkeletonText paragraph lineCount={6} /> : null}

      {!isPending && isError ? (
        <InlineNotification
          kind="error"
          lowContrast
          hideCloseButton
          title="Could not load authorizations"
          subtitle={errorDescription}
          className={notificationClassName}
        />
      ) : null}

      {!isPending && !isError ? (
        <>
          <LetterNotifications letter={letter} className={notificationClassName} />

          <div className="record-card__toolbar">
            <StatusFilterSelect id={statusFilterId} value={status} onChange={onStatusChange} />
          </div>

          {isEmpty ? (
            <p className="record-card__empty">{emptyDescription}</p>
          ) : (
            <div className="record-card__table-scroll">{children}</div>
          )}
        </>
      ) : null}
    </RecordCard>
  </div>
);

/**
 * The list shell shared by the Scaler and Scale Site authorization tabs: loading skeleton, load
 * failure, letter-download notifications, the status filter and the empty state. Only the table
 * itself differs between the two, so it comes in as `children`.
 */
const AuthorizationsTabShell = ({
  addAction,
  isPending,
  isError,
  errorDescription,
  letter,
  notificationClassName,
  statusFilterId,
  status,
  onStatusChange,
  isEmpty,
  emptyDescription,
  children,
  card,
}: Props) => {
  if (card) {
    return (
      <AuthorizationsCard
        card={card}
        addAction={addAction}
        isPending={isPending}
        isError={isError}
        errorDescription={errorDescription}
        letter={letter}
        notificationClassName={notificationClassName}
        statusFilterId={statusFilterId}
        status={status}
        onStatusChange={onStatusChange}
        isEmpty={isEmpty}
        emptyDescription={emptyDescription}
      >
        {children}
      </AuthorizationsCard>
    );
  }

  if (isPending) {
    return (
      <div className="scs__tab-view__panel">
        {addAction}
        <SkeletonText paragraph lineCount={6} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="scs__tab-view__panel">
        {addAction}
        <EmptySection
          icon="WarningFilled"
          title="Could not load authorizations"
          description={errorDescription}
          whiteLayer
        />
      </div>
    );
  }

  return (
    <div className="scs__tab-view__panel">
      {addAction}

      <LetterNotifications letter={letter} className={notificationClassName} />

      <StatusFilterSelect id={statusFilterId} value={status} onChange={onStatusChange} />

      {isEmpty ? (
        <EmptySection
          icon="Information"
          title="No authorizations found"
          description={emptyDescription}
          whiteLayer
        />
      ) : (
        children
      )}
    </div>
  );
};

export default AuthorizationsTabShell;
