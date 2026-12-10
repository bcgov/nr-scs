package ca.bc.gov.nrs.scs.backend.controller;

import ca.bc.gov.nrs.scs.backend.constants.Permissions;
import ca.bc.gov.nrs.scs.backend.security.annotations.RequiresPermission;

import ca.bc.gov.nrs.scs.backend.api.ScalerRiskAssessmentApi;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentDetail;
import ca.bc.gov.nrs.scs.backend.model.RiskAssessmentSaveRequest;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScalerRiskAssessmentSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.ratelimit.RateLimitCategory;
import ca.bc.gov.nrs.scs.backend.ratelimit.RateLimited;
import ca.bc.gov.nrs.scs.backend.service.ScalerRiskAssessmentSearchService;
import ca.bc.gov.nrs.scs.backend.service.ScalerRiskAssessmentService;
import ca.bc.gov.nrs.scs.backend.service.mapper.RiskAssessmentApiMapper;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ScalerRiskAssessmentController implements ScalerRiskAssessmentApi {

  private final ScalerRiskAssessmentService scalerRiskAssessmentService;
  private final ScalerRiskAssessmentSearchService scalerRiskAssessmentSearchService;

  public ScalerRiskAssessmentController(
      ScalerRiskAssessmentService scalerRiskAssessmentService,
      ScalerRiskAssessmentSearchService scalerRiskAssessmentSearchService) {
    this.scalerRiskAssessmentService = scalerRiskAssessmentService;
    this.scalerRiskAssessmentSearchService = scalerRiskAssessmentSearchService;
  }

  @RateLimited(RateLimitCategory.SEARCH)
  @Override
  @RequiresPermission(Permissions.SCALER_RISK_ASSESSMENT_QUERY)
  public ResponseEntity<ScalerRiskAssessmentSearchPage> searchScalerRiskAssessments(
      String riskQuestionnaireId,
      String riskTypeCode,
      String completeInd,
      String scalerLicenceNo,
      Long orgUnitNo,
      String clientNumber,
      String scalerLicenceTypeCode,
      Integer pageNumber,
      Integer pageSize,
      List<ScalerRiskAssessmentSortColumn> sortBy,
      List<SortDirection> sortDirection) {
    return ResponseEntity.ok(
        scalerRiskAssessmentSearchService.search(
            new ScalerRiskAssessmentSearchService.Criteria(
                riskQuestionnaireId,
                riskTypeCode,
                completeInd,
                scalerLicenceNo,
                orgUnitNo,
                clientNumber,
                scalerLicenceTypeCode),
            pageNumber == null ? 0 : pageNumber,
            pageSize == null ? 20 : pageSize,
            sortBy,
            sortDirection));
  }

  @Override
  @RequiresPermission(Permissions.SCALER_RISK_ASSESSMENT_READ)
  public ResponseEntity<ScalerRiskAssessmentDetail> getScalerRiskAssessment(
      Long riskQuestionnaireId) {
    return ResponseEntity.ok(scalerRiskAssessmentService.getScalerRiskAssessment(riskQuestionnaireId));
  }

  @Override
  @RequiresPermission(Permissions.SCALER_RISK_ASSESSMENT_CREATE)
  public ResponseEntity<ScalerRiskAssessmentDetail> getScalerRiskAssessmentCreateInit(
      String scalerLicenceNo) {
    return ResponseEntity.ok(
        scalerRiskAssessmentService.getScalerRiskAssessmentCreateInit(scalerLicenceNo));
  }

  @Override
  @RequiresPermission(Permissions.SCALER_RISK_ASSESSMENT_CREATE)
  public ResponseEntity<ScalerRiskAssessmentDetail> createScalerRiskAssessment(
      String scalerLicenceNo,
      @RequestBody RiskAssessmentSaveRequest riskAssessmentSaveRequest) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(scalerRiskAssessmentService.createScalerRiskAssessment(
            scalerLicenceNo, RiskAssessmentApiMapper.toCreateCommand(riskAssessmentSaveRequest)));
  }

  @Override
  @RequiresPermission(Permissions.SCALER_RISK_ASSESSMENT_UPDATE)
  public ResponseEntity<ScalerRiskAssessmentDetail> updateScalerRiskAssessment(
      Long riskQuestionnaireId,
      @RequestBody RiskAssessmentSaveRequest scalerRiskAssessmentSaveRequest) {
    return ResponseEntity.ok(
        scalerRiskAssessmentService.updateScalerRiskAssessment(
            riskQuestionnaireId,
            RiskAssessmentApiMapper.toUpdateCommand(scalerRiskAssessmentSaveRequest)));
  }
}
