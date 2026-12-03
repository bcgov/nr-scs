import axios from "axios";

import { BackendApiConfig } from "./APIs";
import { jsonHeaders } from "./utils/headers";

import type {
  RiskAssessmentRiskRating,
  RiskAssessmentSaveRequest,
  RiskAssessmentSection,
  RiskRatingSummary,
} from "./riskAssessment.types";

export interface ScalerRiskAssessmentSearchResult {
  riskQuestionnaireId?: number | null;
  riskRating?: number | null;
  maxRiskRating?: number | null;
  numResp?: number | null;
  questCount?: number | null;
  riskTypeCode?: string | null;
  codeDescription?: string | null;
  rangeLowValue?: number | null;
  rangeHighValue?: number | null;
  versionNo?: number | null;
  scalerLicenceNo?: string | null;
  scalerClientLoc?: string | null;
  orgUnitName?: string | null;
  clientName?: string | null;
}

export interface ScalerRiskAssessmentDetail extends ScalerRiskAssessmentSearchResult {
  templateId?: number | null;
  districtName?: string | null;
  regionName?: string | null;
  comments?: string | null;
  sections?: RiskAssessmentSection[] | null;
  riskRatings?: RiskAssessmentRiskRating[] | null;
}

/**
 * A read-only risk-assessment summary row for the scaler record's "Risk Rating" tab. Sourced from
 * `scs_risk_summary_vw` (via `/scalers/{scalerLicenceNo}/risk-ratings`), which — unlike the query
 * search — carries `entryTimestamp` (Date Created).
 */
export type ScalerRiskRatingSummary = RiskRatingSummary;

export type ScalerRiskAssessmentSearchParams = {
  riskQuestionnaireId?: string;
  riskTypeCode?: string;
  completeInd?: "Y" | "N";
  scalerLicenceNo?: string;
  orgUnitNo?: number;
  clientNumber?: string;
  scalerLicenceTypeCode?: "SCS" | "WA";
};

/** A column the scaler risk assessment search can be ordered by (the results table's sortable headers). */
export type ScalerRiskAssessmentSortColumn =
  | "ASSESSMENT_ID"
  | "RATING"
  | "RESPONSES"
  | "LEVEL"
  | "RANGE"
  | "VERSION"
  | "LICENCE_NUMBER"
  | "SCALER_CLIENT"
  | "REG_DIST"
  | "CLIENT_NAME";

/** One page of scaler risk assessments, and the total across all pages. `pageNumber` is zero-based. */
export interface ScalerRiskAssessmentSearchPage {
  content: ScalerRiskAssessmentSearchResult[];
  totalElements: number;
  totalPages: number;
  pageNumber: number;
  pageSize: number;
}

export type ScalerRiskAssessmentSearchPaging = {
  pageNumber: number;
  pageSize: number;
  sortBy?: ScalerRiskAssessmentSortColumn[];
  sortDirection?: ("ASC" | "DESC")[];
};

export class ScalerRiskAssessmentsService {
  async getScalerRiskAssessment(
    riskQuestionnaireId: number,
    token?: string,
  ): Promise<ScalerRiskAssessmentDetail> {
    const response = await axios.get<ScalerRiskAssessmentDetail>(
      `${BackendApiConfig.BASE}/scaler-risk-assessments/${riskQuestionnaireId}`,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  async updateScalerRiskAssessment(
    riskQuestionnaireId: number,
    request: RiskAssessmentSaveRequest,
    token?: string,
  ): Promise<ScalerRiskAssessmentDetail> {
    const response = await axios.put<ScalerRiskAssessmentDetail>(
      `${BackendApiConfig.BASE}/scaler-risk-assessments/${riskQuestionnaireId}`,
      request,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  /**
   * Calls GET /api/scaler-risk-assessments/search — one page, paged and sorted in the database (as the
   * scale site search). Blank criteria are dropped rather than sent as empty filters.
   */
  async searchScalerRiskAssessmentsPage(
    params: ScalerRiskAssessmentSearchParams,
    paging: ScalerRiskAssessmentSearchPaging,
    token?: string,
  ): Promise<ScalerRiskAssessmentSearchPage> {
    const criteria = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== ""),
    );
    const response = await axios.get<ScalerRiskAssessmentSearchPage>(
      `${BackendApiConfig.BASE}/scaler-risk-assessments/search`,
      {
        params: { ...criteria, ...paging },
        // sortBy=A&sortBy=B, which Spring binds to a list (axios' default is sortBy[]=A).
        paramsSerializer: { indexes: null },
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  async getScalerRiskRatings(
    scalerLicenceNo: string,
    token?: string,
  ): Promise<ScalerRiskRatingSummary[]> {
    const response = await axios.get<ScalerRiskRatingSummary[]>(
      `${BackendApiConfig.BASE}/scalers/${encodeURIComponent(scalerLicenceNo)}/risk-ratings`,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  /**
   * The blank "Add Risk Assessment" payload for a scaler: the scaler header, the active SCLE
   * template's blank questionnaire, and the Risk Levels table. No record is persisted until the
   * create POST.
   */
  async getScalerRiskAssessmentCreateInit(
    scalerLicenceNo: string,
    token?: string,
  ): Promise<ScalerRiskAssessmentDetail> {
    const response = await axios.get<ScalerRiskAssessmentDetail>(
      `${BackendApiConfig.BASE}/scalers/${encodeURIComponent(scalerLicenceNo)}/risk-assessments/create-init`,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }

  async createScalerRiskAssessment(
    scalerLicenceNo: string,
    request: RiskAssessmentSaveRequest,
    token?: string,
  ): Promise<ScalerRiskAssessmentDetail> {
    const response = await axios.post<ScalerRiskAssessmentDetail>(
      `${BackendApiConfig.BASE}/scalers/${encodeURIComponent(scalerLicenceNo)}/risk-assessments`,
      request,
      {
        headers: jsonHeaders(token),
      },
    );

    return response.data;
  }
}
