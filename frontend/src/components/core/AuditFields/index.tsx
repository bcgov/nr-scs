import { SkeletonText } from '@carbon/react';
import type { FC } from 'react';

import ReadOnlyField from '@/components/core/ReadOnlyField';
import { useAuth } from '@/context/auth/useAuth';
import type { AuditDetails } from '@/services/audit.types';
import { formatAuditDateTime } from '@/utils/auditDateTime';

import './index.scss';

type Props = {
  /** The record's five audit fields. Undefined while the record loads. */
  audit?: AuditDetails | null;
  /** Show a skeleton while the record carrying the audit fields is fetched. */
  loading?: boolean;
  /**
   * 'inline' (default): the four fields are cells of the card's own field grid, placed last in it, so
   * they continue straight after the record's values. 'standalone': a grid of their own, for a host
   * whose values are not in a card's field grid (the maintenance dialogs).
   */
  layout?: 'inline' | 'standalone';
};

/**
 * Who created and last changed a record (UC-SYS-005): Created On, Created By, Updated On and Updated
 * By, as read-only fields continuing the record's own values in its card — in place of legacy's "Who
 * Did It" popup, so the trail is read where the record is, without a click.
 *
 * <p>IDIR users only, as legacy's taglib emitted the trigger only for government users: the user ids
 * are other people's, so this is a disclosure boundary decided by the IdP, not by a permission.
 *
 * <p>Values come straight from the record; the two timestamps are formatted as Pacific time
 * (`YYYY-MM-DD hh:mm:ss`). An absent value reads "—".
 */
const AuditFields: FC<Props> = ({ audit, loading = false, layout = 'inline' }) => {
  const { user } = useAuth();
  if (user?.idpProvider !== 'IDIR') {
    return null;
  }

  const fields = loading ? (
    <SkeletonText paragraph lineCount={2} />
  ) : (
    <>
      <ReadOnlyField label="Created On" value={formatAuditDateTime(audit?.entryTimestamp)} />
      <ReadOnlyField label="Created By" value={audit?.entryUserid} />
      <ReadOnlyField label="Updated On" value={formatAuditDateTime(audit?.updateTimestamp)} />
      <ReadOnlyField label="Updated By" value={audit?.updateUserid} />
    </>
  );

  return (
    // `display: contents` inline, so the fields are the host grid's own cells.
    <div className={`audit-fields audit-fields--${layout}`} data-testid="audit-fields">
      {layout === 'standalone' ? <div className="record-card__fields">{fields}</div> : fields}
    </div>
  );
};

export default AuditFields;
