import { Location } from '@carbon/icons-react';
import type { FC } from 'react';

import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import type { ScaleSiteTombstone } from '@/services/scaleSites.service';

interface Props {
  tombstone: ScaleSiteTombstone | null;
}

/**
 * Legacy's header band (Scale Site #, name, region, district) for a role that cannot open the Summary
 * tab, which otherwise carries these fields. Read from the tombstone, which every role that can open
 * the record may load.
 */
const ScaleSiteTombstoneCard: FC<Props> = ({ tombstone }) => (
  <RecordCard title="Scale Site" icon={Location} testId="scale-site-tombstone">
    <div className="record-card__fields">
      <ReadOnlyField label="Scale Site #" value={tombstone?.scaleSiteIdNmbr} />
      <ReadOnlyField label="Scale Site Name" value={tombstone?.siteName} />
      <ReadOnlyField label="Region" value={tombstone?.regionName} />
      <ReadOnlyField label="District" value={tombstone?.districtName} />
    </div>
  </RecordCard>
);

export default ScaleSiteTombstoneCard;
