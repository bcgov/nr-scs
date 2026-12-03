package ca.bc.gov.nrs.scs.backend.controller;

import ca.bc.gov.nrs.scs.backend.constants.Permissions;
import ca.bc.gov.nrs.scs.backend.security.annotations.RequiresPermission;

import ca.bc.gov.nrs.scs.backend.api.ScaleSiteRiskAssessmentApi;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentDetail;
import ca.bc.gov.nrs.scs.backend.model.RiskAssessmentSaveRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSearchPage;
import ca.bc.gov.nrs.scs.backend.model.ScaleSiteRiskAssessmentSortColumn;
import ca.bc.gov.nrs.scs.backend.model.SortDirection;
import ca.bc.gov.nrs.scs.backend.ratelimit.RateLimitCategory;
import ca.bc.gov.nrs.scs.backend.ratelimit.RateLimited;
import ca.bc.gov.nrs.scs.backend.service.ScaleSiteRiskAssessmentSearchService;
import ca.bc.gov.nrs.scs.backend.service.ScaleSiteRiskAssessmentService;
import ca.bc.gov.nrs.scs.backend.service.mapper.RiskAssessmentApiMapper;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ScaleSiteRiskAssessmentController implements ScaleSiteRiskAssessmentApi {

  private final ScaleSiteRiskAssessmentService scaleSiteRiskAssessmentService;
  private final ScaleSiteRiskAssessmentSearchService scaleSiteRiskAssessmentSearchService;

  public ScaleSiteRiskAssessmentController(
      ScaleSiteRiskAssessmentService scaleSiteRiskAssessmentService,
      ScaleSiteRiskAssessmentSearchService scaleSiteRiskAssessmentSearchService) {
    this.scaleSiteRiskAssessmentService = scaleSiteRiskAssessmentService;
    this.scaleSiteRiskAssessmentSearchService = scaleSiteRiskAssessmentSearchService;
  }

  @RateLimited(RateLimitCategory.SEARCH)
  @Override
  @RequiresPermission(Permissions.SCALE_SITE_RISK_ASSESSMENT_READ)
  public ResponseEntity<ScaleSiteRiskAssessmentDetail> getScaleSiteRiskAssessment(
      Long riskQuestionnaireId) {
    return ResponseEntity.ok(
        scaleSiteRiskAssessmentService.getScaleSiteRiskAssessment(riskQuestionnaireId));
  }

  @Override
  @RequiresPermission(Permissions.SCALE_SITE_RISK_ASSESSMENT_UPDATE)
  public ResponseEntity<ScaleSiteRiskAssessmentDetail> updateScaleSiteRiskAssessment(
      Long riskQuestionnaireId,
      RiskAssessmentSaveRequest scaleSiteRiskAssessmentSaveRequest) {
    return ResponseEntity.ok(
        scaleSiteRiskAssessmentService.updateScaleSiteRiskAssessment(
            riskQuestionnaireId,
            RiskAssessmentApiMapper.toUpdateCommand(scaleSiteRiskAssessmentSaveRequest)));
  }

  @Override
  @RequiresPermission(Permissions.SCALE_SITE_RISK_ASSESSMENT_CREATE)
  public ResponseEntity<ScaleSiteRiskAssessmentDetail> getScaleSiteRiskAssessmentCreateInit(
      String scaleSiteIdNmbr) {
    return ResponseEntity.ok(
        scaleSiteRiskAssessmentService.getScaleSiteRiskAssessmentCreateInit(scaleSiteIdNmbr));
  }

  @Override
  @RequiresPermission(Permissions.SCALE_SITE_RISK_ASSESSMENT_CREATE)
  public ResponseEntity<ScaleSiteRiskAssessmentDetail> createScaleSiteRiskAssessment(
      String scaleSiteIdNmbr,
      @RequestBody RiskAssessmentSaveRequest riskAssessmentSaveRequest) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(scaleSiteRiskAssessmentService.createScaleSiteRiskAssessment(
            scaleSiteIdNmbr, RiskAssessmentApiMapper.toCreateCommand(riskAssessmentSaveRequest)));
  }

  @Override
  @RequiresPermission(Permissions.SCALE_SITE_RISK_ASSESSMENT_QUERY)
  public ResponseEntity<ScaleSiteRiskAssessmentSearchPage> searchScaleSiteRiskAssessments(
      String riskQuestionnaireId,
      String riskTypeCode,
      String completeInd,
      String scaleSiteIdNmbr,
      Long orgUnitNo,
      List<String> methodTypes,
      String siteName,
      String ownerClientNumber,
      String ownerClientLocnCode,
      Integer pageNumber,
      Integer pageSize,
      List<ScaleSiteRiskAssessmentSortColumn> sortBy,
      List<SortDirection> sortDirection) {
    return ResponseEntity.ok(
        scaleSiteRiskAssessmentSearchService.search(
            new ScaleSiteRiskAssessmentSearchService.Criteria(
                riskQuestionnaireId,
                riskTypeCode,
                completeInd,
                scaleSiteIdNmbr,
                orgUnitNo,
                methodTypes,
                siteName,
                ownerClientNumber,
                ownerClientLocnCode),
            pageNumber == null ? 0 : pageNumber,
            pageSize == null ? 20 : pageSize,
            sortBy,
            sortDirection));
  }
}
