import {
  Calendar,
  Certificate,
  ChartColumn,
  Chat,
  Education,
  Report,
  Scales,
  WarningAlt,
  type CarbonIconType,
} from '@carbon/icons-react';
import type { ReactNode } from 'react';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS, type PERMISSION_TYPE } from '@/context/auth/permissions';
import type { ScalerSummary } from '@/services/scalers.service';
import type { ScalerTombstone } from '@/services/scalersTombstone.types';
import AddressTab from './tabs/AddressTab';
import AppointmentsTab from './tabs/AppointmentsTab';
import AuthorizationsTab from './tabs/AuthorizationsTab';
import CheckScalesTab from './tabs/CheckScalesTab';
import ExamUpgradesTab from './tabs/ExamUpgradesTab';
import PerformanceRemarksTab from './tabs/PerformanceRemarks/PerformanceRemarksTab';
import RiskRatingTab from './tabs/RiskRatingTab';
import SummaryCheckScalesTab from './tabs/SummaryCheckScalesTab';
import SummaryTab from './tabs/SummaryTab';

/**
 * One section of the scaler record. Declared so the tab strip, panels and `?tab=` slugs all
 * derive from one list, which keeps them aligned when a section is filtered out.
 */
export type ScalerTabDefinition = {
  /** URL slug for `?tab=`; also the stable identity of the section. */
  slug: string;
  label: string;
  /** Shown beside the label, as nr-cbr's record tabs. */
  icon: CarbonIconType;
  /** The permission that reveals the section. */
  permission: PERMISSION_TYPE;
  /** `isActive` tells the panel to load lazily once its tab is selected. */
  render: (props: {
    isActive: boolean;
    scalerLicenceNo: string;
    summary: ScalerSummary;
    tombstone?: ScalerTombstone | null;
  }) => ReactNode;
};

/**
 * Every section of the scaler record, in order, with the permission that reveals it (matrix §C).
 */
export const SCALER_TABS: readonly ScalerTabDefinition[] = [
  {
    slug: 'summary',
    label: 'Summary',
    icon: Report,
    permission: PERMISSIONS.SCALER_READ,
    // The scaler's details and, under them, its contact info and address — one tab, as the record's
    // first page. The address cards keep their own permission (matrix §C "Address"), so a role
    // without it sees the summary alone. Every role that reads the address reads the summary.
    render: ({ isActive, summary, tombstone, scalerLicenceNo }) => (
      <div className="record-card-stack">
        <SummaryTab summary={summary} tombstone={tombstone} />
        <PermissionGate permission={PERMISSIONS.SCALER_ADDRESS_READ}>
          <AddressTab isActive={isActive} scalerLicenceNo={scalerLicenceNo} />
        </PermissionGate>
      </div>
    ),
  },
  {
    slug: 'authorizations',
    label: 'Authorizations',
    icon: Certificate,
    permission: PERMISSIONS.SCALER_AUTHORIZATION_QUERY,
    render: ({ isActive, scalerLicenceNo }) => (
      <AuthorizationsTab isActive={isActive} scalerLicenceNo={scalerLicenceNo} />
    ),
  },
  {
    slug: 'check-scales',
    label: 'Check Scales',
    icon: Scales,
    permission: PERMISSIONS.SCALER_CHECK_SCALE_QUERY,
    render: ({ isActive, scalerLicenceNo }) => (
      <CheckScalesTab isActive={isActive} scalerLicenceNo={scalerLicenceNo} />
    ),
  },
  {
    slug: 'summary-check-scales',
    label: 'Summary Check Scales',
    icon: ChartColumn,
    permission: PERMISSIONS.SCALER_CHECK_SCALE_QUERY,
    render: ({ isActive, scalerLicenceNo }) => (
      <SummaryCheckScalesTab isActive={isActive} scalerLicenceNo={scalerLicenceNo} />
    ),
  },
  {
    slug: 'exams-upgrades',
    label: 'Exams / Upgrades',
    icon: Education,
    permission: PERMISSIONS.SCALER_EXAM_QUERY,
    render: ({ isActive, scalerLicenceNo }) => (
      <ExamUpgradesTab isActive={isActive} scalerLicenceNo={scalerLicenceNo} />
    ),
  },
  {
    slug: 'appointments',
    label: 'Appointments',
    icon: Calendar,
    permission: PERMISSIONS.SCALER_APPOINTMENT_QUERY,
    render: ({ isActive, scalerLicenceNo }) => (
      <AppointmentsTab isActive={isActive} scalerLicenceNo={scalerLicenceNo} />
    ),
  },
  {
    slug: 'performance-remarks',
    label: 'Performance Remarks',
    icon: Chat,
    permission: PERMISSIONS.SCALER_PERFORMANCE_REMARK_QUERY,
    render: ({ isActive, scalerLicenceNo, summary }) => (
      <PerformanceRemarksTab
        isActive={isActive}
        scalerLicenceNo={scalerLicenceNo}
        summary={summary}
      />
    ),
  },
  {
    slug: 'risk-rating',
    label: 'Risk Rating',
    icon: WarningAlt,
    permission: PERMISSIONS.SCALER_RISK_RATING_QUERY,
    render: ({ isActive, scalerLicenceNo }) => (
      <RiskRatingTab isActive={isActive} scalerLicenceNo={scalerLicenceNo} />
    ),
  },
];
