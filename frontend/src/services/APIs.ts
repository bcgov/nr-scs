import { freshAccessToken, handleUnauthorized } from '@/context/auth/refreshSession';
import axios from 'axios';
import { notify } from '@/context/notification/notificationBridge';
import { CheckScalesService } from '@/services/checkScales.service';
import { SummaryCheckScalesService } from '@/services/summaryCheckScales.service';
import { ClientsService } from '@/services/clients.service';
import { HaulMarkAuthorizationsService } from '@/services/haulMarkAuthorizations.service';
import { TimberMarksService } from '@/services/timberMarks.service';
import { LovService } from '@/services/lov.service';
import { MarkSiteDesignationService } from '@/services/markSiteDesignation.service';
import { ReportsService } from '@/services/reports.service';
import { ScaleAuthTemplatesService } from '@/services/scaleAuthTemplates.service';
import { ScalerAppointmentsService } from '@/services/scalerAppointments.service';
import { ScalerExamsService } from '@/services/scalerExams.service';
import { ScalerPerformanceRemarksService } from '@/services/scalerPerformanceRemarks.service';
import { ScalerAuthorizationsService } from '@/services/scalerAuthorizations.service';
import { ScalersService } from '@/services/scalers.service';
import { ScaleSiteAuthorizationsService } from '@/services/scaleSiteAuthorizations.service';
import { ScaleSiteAuthorizedScalersService } from '@/services/scaleSiteAuthorizedScalers.service';
import { ScaleSiteInspectionsService } from '@/services/scaleSiteInspections.service';
import { ScaleSiteMarkSiteDesignationsService } from '@/services/scaleSiteMarkSiteDesignations.service';
import { ScaleSiteRiskAssessmentsService } from '@/services/scaleSiteRiskAssessments.service';
import { ScaleSiteSoftwareService } from '@/services/scaleSiteSoftware.service';
import { ScaleSitesService } from '@/services/scaleSites.service';
import { ScalerRiskAssessmentsService } from '@/services/scalerRiskAssessments.service';
import { SignatureBlocksService } from '@/services/signatureBlocks.service';
import { WelcomeService } from '@/services/welcome.service';
import { getApiBasePath } from '@/utils/appBasePath';

import type { APIConfig } from '@/config/api/types';
import { ConditionsService } from './conditions.service';
import { ExamUpgradesService } from './examUpgrades.service';
import { AuthorizationClausesService } from './authorizationClauses.service';
import { InspectionQuestionsService } from './inspectionQuestions.service';
import { SystemSettingsService } from './systemSettings.service';
import { SystemStatusService } from './systemStatus.service';
import { ScaleSiteContactsService } from './scaleSiteContacts.service';
import { ScaleSiteActivityService } from './scaleSiteActivity.service';
import { ValidLicenceAttributesService } from './validLicenceAttributes.service';
import { AppointmentTypesService } from './appointmentTypes.service';

export const BackendApiConfig: APIConfig = {
  BASE: getApiBasePath(),
  VERSION: '0',
  WITH_CREDENTIALS: true,
  CREDENTIALS: 'include',
  // The Keycloak ACCESS token (renewed first if near expiry): the API validates its issuer and
  // that it was issued to this integration (azp), and reads the roles from it.
  // If it cannot be renewed the session is ended (sign-in page) rather than the request sent unsigned.
  TOKEN: async () => {
    try {
      return (await freshAccessToken()) ?? '';
    } catch {
      return '';
    }
  },
  USERNAME: undefined,
  PASSWORD: undefined,
  HEADERS: undefined,
  ENCODE_PATH: undefined,
};

// A 401 means the server no longer honours the session: end it and return to sign-in, as nr-cbr does
// (context/auth/refreshSession). It acts when a Keycloak session is stored — whether or not this
// request carried a token: an expired session's requests went out unsigned, and skipping those (and
// the dashboard, as this used to) left the app looking signed in while every call failed — or when
// the request was signed with no session stored (the in-memory mock session). A signed-out visitor's
// unsigned 401 is ignored, so the sign-in page cannot loop.
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const headers = error.config?.headers;
      const signed = Boolean(headers?.Authorization ?? headers?.authorization);
      void handleUnauthorized(signed);
    }

    // Surface server-side (5xx) errors consistently via a global toast, rather than relying on each
    // page to handle them individually.
    if (axios.isAxiosError(error) && (error.response?.status ?? 0) >= 500) {
      notify({
        kind: 'error',
        title: 'Something went wrong',
        subtitle: 'The server encountered an error. Please try again shortly.',
        timeout: 8000,
      });
    }
    return Promise.reject(error);
  },
);

// Register all services here
const serviceConstructors = {
  client: new ClientsService(),
  haulMarkAuthorization: new HaulMarkAuthorizationsService(),
  timberMarks: new TimberMarksService(),
  lov: new LovService(),
  checkScale: new CheckScalesService(),
  summaryCheckScale: new SummaryCheckScalesService(),
  scalers: new ScalersService(),
  scaleSiteInspections: new ScaleSiteInspectionsService(),
  scaleSiteRiskAssessments: new ScaleSiteRiskAssessmentsService(),
  scaleSites: new ScaleSitesService(),
  scalerRiskAssessments: new ScalerRiskAssessmentsService(),
  scalerAppointments: new ScalerAppointmentsService(),
  scalerExams: new ScalerExamsService(),
  scalerPerformanceRemarks: new ScalerPerformanceRemarksService(),
  scalerAuthorizations: new ScalerAuthorizationsService(),
  scaleSiteAuthorizations: new ScaleSiteAuthorizationsService(),
  scaleSiteAuthorizedScalers: new ScaleSiteAuthorizedScalersService(),
  scaleSiteMarkSiteDesignations: new ScaleSiteMarkSiteDesignationsService(),
  scaleSiteSoftware: new ScaleSiteSoftwareService(),
  scaleAuthTemplates: new ScaleAuthTemplatesService(),
  reports: new ReportsService(),
  welcome: new WelcomeService(),
  markSiteDesignation: new MarkSiteDesignationService(),
  inspectionQuestions: new InspectionQuestionsService(),
  conditions: new ConditionsService(),
  authorizationClauses: new AuthorizationClausesService(),
  systemSettings: new SystemSettingsService(),
  systemStatus: new SystemStatusService(),
  signatureBlocks: new SignatureBlocksService(),
  validLicenceAttributes: new ValidLicenceAttributesService(),
  examUpgrades: new ExamUpgradesService(),
  appointmentTypes: new AppointmentTypesService(),
  scaleSiteContacts: new ScaleSiteContactsService(),
  scaleSiteActivity: new ScaleSiteActivityService(),
} as const;

type ExternalApiType = {
  [K in keyof typeof serviceConstructors]: (typeof serviceConstructors)[K];
};

const API: ExternalApiType = serviceConstructors;

export default API;
