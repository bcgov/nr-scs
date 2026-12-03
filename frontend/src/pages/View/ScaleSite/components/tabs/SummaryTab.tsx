import { Category, Edit, Location } from '@carbon/icons-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@carbon/react';
import { type FC, useState } from 'react';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import AuditFields from '@/components/core/AuditFields';
import type { StaticLov } from '@/services/lov.service';
import type { ScaleSiteSummary, ScaleSiteTombstone } from '@/services/scaleSites.service';

import {
  asText,
  buildScaleSiteSiteTypeDisplayRows,
  formatCoordinate,
  formatOwnerClientDisplay,
} from '../../utils';
import ScaleSiteEditForm from '../ScaleSiteEditForm';

interface Props {
  summary: ScaleSiteSummary;
  /** Region and district: legacy's header band above the tabs. */
  tombstone?: ScaleSiteTombstone | null;
  priorityLovs: StaticLov[];
  scaleMethodTypeLovs: StaticLov[];
}

/**
 * The scale site's record: what legacy showed in the header band above its tabs (Scale Site #, name,
 * region, district) and on its Summary tab, as a card of label-over-value fields in nr-cbr's
 * four-column grid, then the site's types in a second card.
 */
const SummaryTab: FC<Props> = ({ summary, tombstone, priorityLovs, scaleMethodTypeLovs }) => {
  // nr-cbr's edit in place: "Edit Summary" turns this card's values (and the site types) into the form.
  const [editing, setEditing] = useState(false);

  const siteTypeRows = buildScaleSiteSiteTypeDisplayRows(
    summary.siteTypes,
    priorityLovs,
    scaleMethodTypeLovs,
  );

  const siteLocationValue = summary.siteLocation?.trim() ?? '';

  return (
    <div className="scs__tab-view__panel record-card-stack">
      <RecordCard
        title="Summary"
        icon={Location}
        testId="scale-site-summary"
        action={
          <>
            {!editing ? (
              <PermissionGate permission={PERMISSIONS.SCALE_SITE_UPDATE}>
                <Button
                  kind="tertiary"
                  type="button"
                  size="sm"
                  renderIcon={Edit}
                  onClick={() => setEditing(true)}
                >
                  Edit Summary
                </Button>
              </PermissionGate>
            ) : null}
          </>
        }
      >
        {editing ? (
          <ScaleSiteEditForm onDone={() => setEditing(false)} summary={summary} />
        ) : (
          <div className="record-card__fields">
            <ReadOnlyField
              label="Scale Site #"
              value={asText(tombstone?.scaleSiteIdNmbr ?? summary.scaleSiteIdNmbr)}
            />
            <ReadOnlyField label="Scale Site Name" value={asText(summary.siteName ?? tombstone?.siteName)} />
            <ReadOnlyField label="Region" value={tombstone?.regionName} />
            <ReadOnlyField label="District" value={tombstone?.districtName} />
            <ReadOnlyField
              label="Site Owner (Client / Loc)"
              value={formatOwnerClientDisplay(summary.ownerClientNumber, summary.ownerClientLocnCode)}
            />
            <ReadOnlyField label="Reg / Dist" value={asText(summary.regDistDisplay)} />
            <ReadOnlyField label="Timber Brand" value={asText(summary.timberBrand)} />
            <ReadOnlyField
              label="Latitude"
              value={formatCoordinate(
                summary.latitudeDegrees,
                summary.latitudeMinutes,
                summary.latitudeSeconds,
              )}
            />
            <ReadOnlyField
              label="Longitude"
              value={formatCoordinate(
                summary.longitudeDegrees,
                summary.longitudeMinutes,
                summary.longitudeSeconds,
              )}
            />
            <AuditFields audit={summary} />
            <div className="record-card__field--wide">
              <ReadOnlyField
                label="Description of Site Location"
                value={
                  siteLocationValue ? (
                    <span className="record-card__comment" data-testid="site-location-description">
                      {siteLocationValue}
                    </span>
                  ) : null
                }
              />
            </div>
          </div>
        )}
      </RecordCard>

      {/* While the Summary is being edited its form holds the site types too. */}
      {!editing ? (
        <RecordCard title="Site Type" icon={Category} testId="scale-site-section-site-types">
          <div className="record-card__table-scroll">
            <Table size="md" useZebraStyles aria-label="Scale site types">
              <TableHead>
                <TableRow>
                  <TableHeader>Priority</TableHeader>
                  <TableHeader>Site Type</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {siteTypeRows.map((siteTypeRow) => (
                  <TableRow key={siteTypeRow.slot}>
                    <TableCell>{siteTypeRow.priorityDescription}</TableCell>
                    <TableCell>{siteTypeRow.scaleMethodTypeDescription}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </RecordCard>
      ) : null}
    </div>
  );
};

export default SummaryTab;
