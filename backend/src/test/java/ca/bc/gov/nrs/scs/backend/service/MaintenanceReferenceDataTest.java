package ca.bc.gov.nrs.scs.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ca.bc.gov.nrs.scs.backend.dto.ExamUpgradeRow;
import ca.bc.gov.nrs.scs.backend.dto.ScaleMethodAuthClauseRow;
import ca.bc.gov.nrs.scs.backend.dto.ValidLicenceAttributeRow;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.AppointmentTypeLov;
import ca.bc.gov.nrs.scs.backend.model.ExamUpgradeCreateRequest;
import ca.bc.gov.nrs.scs.backend.model.InspectionQuestion;
import ca.bc.gov.nrs.scs.backend.model.InspectionQuestionCreateRequest;
import ca.bc.gov.nrs.scs.backend.model.InspectionQuestionDetail;
import ca.bc.gov.nrs.scs.backend.model.InspectionQuestionUpdateRequest;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.model.ScaleAuthConditionCreateRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleAuthConditionDetail;
import ca.bc.gov.nrs.scs.backend.model.ScaleAuthConditionUpdateRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleAuthTemplate;
import ca.bc.gov.nrs.scs.backend.model.ScaleAuthTemplateSaveRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleMethodAuthClauseCreateRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleMethodAuthClauseUpdateRequest;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import ca.bc.gov.nrs.scs.backend.model.ValidLicenceAttributeCreateRequest;
import ca.bc.gov.nrs.scs.backend.repository.AuthorizationClauseRepository;
import ca.bc.gov.nrs.scs.backend.repository.ConditionRepository;
import ca.bc.gov.nrs.scs.backend.repository.ExamUpgradeRepository;
import ca.bc.gov.nrs.scs.backend.repository.InspectionQuestionRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScaleAuthTemplateRepository;
import ca.bc.gov.nrs.scs.backend.repository.ValidLicenceAttributeRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

/**
 * The maintenance saves with the real {@link ReferenceDataValidator} over a mocked {@link LovService}:
 * a code or district the dropdowns no longer offer is refused with a field error the form maps onto
 * its input, and a current one is saved.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("Maintenance saves — current reference data")
class MaintenanceReferenceDataTest {

  private static final LocalDate EFFECTIVE = LocalDate.of(2026, 1, 1);
  private static final long CURRENT_DISTRICT = 1826L;
  private static final long RETIRED_DISTRICT = 1830L; // DEV: "OBSOLETE - Arrow Boundary Forest District"

  @Mock private LovService lovService;

  private ReferenceDataValidator referenceData;

  @BeforeEach
  void currentReferenceData() {
    referenceData = new ReferenceDataValidator(lovService);
    lenient().when(lovService.getRegionDistrictLov(null, null)).thenReturn(List.of(
        new RegionDistrictLov().code(String.valueOf(CURRENT_DISTRICT)).description("DCC - Cariboo-Chilcotin")));
    lenient().when(lovService.getStaticLov("SCALER_TRAINING_CLASS_CODE")).thenReturn(codes("EXM", "UPG"));
    lenient().when(lovService.getStaticLov("SCALE_METHOD_TYPE_CODE")).thenReturn(codes("P", "W"));
    lenient().when(lovService.getStaticLov("SCALE_CONDITION_CLASS_CODE")).thenReturn(codes("MSD", "SCA", "SIA"));
    lenient().when(lovService.getStaticLov("SCALE_GRADING_SYSTEM_CODE")).thenReturn(codes("B", "C", "I"));
    lenient().when(lovService.getStaticLov("SCALE_SITE_INSPCTN_TYPE_CODE")).thenReturn(codes("ANN"));
    lenient().when(lovService.getStaticLov("INSPECTION_ANSWER_CODE")).thenReturn(codes("Y", "N"));
  }

  private static List<StaticLov> codes(String... codes) {
    return java.util.Arrays.stream(codes).map(code -> new StaticLov().code(code).description(code)).toList();
  }

  private static List<String> fields(FieldValidationException ex) {
    return ex.getFieldErrors().stream().map(FieldErrorDetail::field).toList();
  }

  @Nested
  @DisplayName("Exam / Upgrade create")
  class ExamUpgrades {
    @Mock private ExamUpgradeRepository repository;

    private ExamUpgradeCreateRequest request(String classCode) {
      ExamUpgradeCreateRequest req = new ExamUpgradeCreateRequest();
      req.setScalerTrainingClassCode(classCode);
      req.setLicenceAccreditInd("Y");
      req.setDescription("Stick scale exam");
      req.setEffectiveDate(EFFECTIVE);
      return req;
    }

    @Test
    void refusesARetiredType() {
      ExamUpgradeService service = new ExamUpgradeService(repository, referenceData);
      assertThatThrownBy(() -> service.createExamUpgrade(request("OLD")))
          .isInstanceOfSatisfying(FieldValidationException.class, ex -> assertThat(ex.getFieldErrors())
              .containsExactly(new FieldErrorDetail("scalerTrainingClassCode",
                  "Type is no longer available. Choose a current type.")));
      verify(repository, never()).save(any());
    }

    @Test
    void savesACurrentType() {
      ExamUpgradeService service = new ExamUpgradeService(repository, referenceData);
      ExamUpgradeRow row = new ExamUpgradeRow();
      row.setScalerTrainingClassCode("EXM");
      row.setScalerTrainingTypeId("001");
      when(repository.save(any())).thenReturn(row);
      assertThat(service.createExamUpgrade(request("EXM")).getScalerTrainingTypeId()).isEqualTo("001");
    }
  }

  @Nested
  @DisplayName("Authorization Clause create / update")
  class AuthorizationClauses {
    @Mock private AuthorizationClauseRepository repository;

    private ScaleMethodAuthClauseRow row() {
      ScaleMethodAuthClauseRow row = new ScaleMethodAuthClauseRow();
      row.setScaleMethodAuthClauseId(7L);
      row.setScaleMethodTypeCode("P");
      row.setScalerAuthorizationClause("Clause");
      row.setEffectiveDate(EFFECTIVE);
      return row;
    }

    @Test
    void createRefusesARetiredScaleMethod() {
      AuthorizationClauseService service = new AuthorizationClauseService(repository, referenceData);
      ScaleMethodAuthClauseCreateRequest req = new ScaleMethodAuthClauseCreateRequest()
          .scaleMethodTypeCode("X").scalerAuthorizationClause("Clause").effectiveDate(EFFECTIVE);
      assertThatThrownBy(() -> service.createAuthorizationClause(req))
          .isInstanceOfSatisfying(FieldValidationException.class,
              ex -> assertThat(fields(ex)).containsExactly("scaleMethodTypeCode"));
      verify(repository, never()).createAuthorizationClause(any());
    }

    @Test
    void updateRefusesKeepingARetiredScaleMethod() {
      AuthorizationClauseService service = new AuthorizationClauseService(repository, referenceData);
      ScaleMethodAuthClauseUpdateRequest req = new ScaleMethodAuthClauseUpdateRequest()
          .scaleMethodTypeCode("X").scalerAuthorizationClause("Clause").effectiveDate(EFFECTIVE);
      assertThatThrownBy(() -> service.updateAuthorizationClause("X", 7L, req))
          .isInstanceOfSatisfying(FieldValidationException.class,
              ex -> assertThat(fields(ex)).containsExactly("scaleMethodTypeCode"));
      verify(repository, never()).updateAuthorizationClause(any(), any(), any());
    }

    @Test
    void savesACurrentScaleMethod() {
      AuthorizationClauseService service = new AuthorizationClauseService(repository, referenceData);
      when(repository.createAuthorizationClause(any())).thenReturn(row());
      ScaleMethodAuthClauseCreateRequest req = new ScaleMethodAuthClauseCreateRequest()
          .scaleMethodTypeCode("p").scalerAuthorizationClause("Clause").effectiveDate(EFFECTIVE);
      assertThat(service.createAuthorizationClause(req).getScaleMethodAuthClauseId()).isEqualTo(7L);
    }
  }

  @Nested
  @DisplayName("Condition create / update")
  class Conditions {
    @Mock private ConditionRepository repository;

    private ScaleAuthConditionCreateRequest create(String classCode, List<String> siteTypes) {
      return new ScaleAuthConditionCreateRequest()
          .scaleConditionClassCode(classCode)
          .scaleAuthConditionTitle("Title")
          .scaleAuthConditionDesc("Text")
          .ministryStandardInd("Y")
          .sortOrderNo(1)
          .effectiveDate(EFFECTIVE)
          .siteMethodTypeCodes(siteTypes);
    }

    private ScaleAuthConditionUpdateRequest update(List<String> siteTypes) {
      return new ScaleAuthConditionUpdateRequest()
          .scaleConditionClassCode("SIA")
          .scaleAuthConditionTitle("Title")
          .scaleAuthConditionDesc("Text")
          .ministryStandardInd("Y")
          .sortOrderNo(1)
          .effectiveDate(EFFECTIVE)
          .siteMethodTypeCodes(siteTypes);
    }

    @Test
    void createRefusesARetiredTypeAndSiteType() {
      ConditionService service = new ConditionService(repository, referenceData);
      assertThatThrownBy(() -> service.createCondition(create("OLD", List.of())))
          .isInstanceOfSatisfying(FieldValidationException.class,
              ex -> assertThat(fields(ex)).containsExactly("scaleConditionClassCode"));
      assertThatThrownBy(() -> service.createCondition(create("SIA", List.of("P", "X"))))
          .isInstanceOfSatisfying(FieldValidationException.class, ex -> assertThat(ex.getFieldErrors())
              .containsExactly(new FieldErrorDetail("siteMethodTypeCodes",
                  "Site Type is no longer available. Choose a current site type.")));
      verify(repository, never()).createCondition(any());
    }

    @Test
    void createSavesCurrentCodes() {
      ConditionService service = new ConditionService(repository, referenceData);
      when(repository.createCondition(any())).thenReturn(new ScaleAuthConditionDetail().scaleAuthConditionId(3L));
      assertThat(service.createCondition(create("SIA", List.of("P"))).getScaleAuthConditionId()).isEqualTo(3L);
    }

    @Test
    void updateKeepsAHeldRetiredSiteTypeButRefusesAddingOne() {
      ConditionService service = new ConditionService(repository, referenceData);
      when(repository.getCondition("SIA", 3L)).thenReturn(
          new ScaleAuthConditionDetail().scaleAuthConditionId(3L).siteMethodTypeCodes(List.of("X")));
      when(repository.updateCondition(eq("SIA"), eq(3L), any()))
          .thenReturn(new ScaleAuthConditionDetail().scaleAuthConditionId(3L));

      assertThat(service.updateCondition("SIA", 3L, update(List.of("X", "P")))).isNotNull();

      assertThatThrownBy(() -> service.updateCondition("SIA", 3L, update(List.of("X", "Z"))))
          .isInstanceOfSatisfying(FieldValidationException.class,
              ex -> assertThat(fields(ex)).containsExactly("siteMethodTypeCodes"));
    }
  }

  @Nested
  @DisplayName("Template create / update")
  class Templates {
    @Mock private ScaleAuthTemplateRepository repository;

    private ScaleAuthTemplateSaveRequest request(String classCode, Long orgUnitNo) {
      return new ScaleAuthTemplateSaveRequest()
          .scaleAuthTemplateName("Template")
          .scaleConditionClassCode(classCode)
          .orgUnitNo(orgUnitNo);
    }

    @Test
    void createRefusesARetiredDistrictAndTypeTogether() {
      ScaleAuthTemplateService service = new ScaleAuthTemplateService(repository, referenceData);
      assertThatThrownBy(() -> service.createTemplate(request("OLD", RETIRED_DISTRICT)))
          .isInstanceOfSatisfying(FieldValidationException.class, ex -> assertThat(ex.getFieldErrors())
              .containsExactly(
                  new FieldErrorDetail("scaleConditionClassCode", "Type is no longer available. Choose a current type."),
                  new FieldErrorDetail("orgUnitNo",
                      "Reg / Dist is no longer available. Choose a current district.")));
      verify(repository, never()).createTemplate(any(), any(), any());
    }

    @Test
    void createRefusesAMissingDistrict() {
      ScaleAuthTemplateService service = new ScaleAuthTemplateService(repository, referenceData);
      assertThatThrownBy(() -> service.createTemplate(request("MSD", null)))
          .isInstanceOfSatisfying(FieldValidationException.class, ex -> assertThat(ex.getFieldErrors())
              .containsExactly(new FieldErrorDetail("orgUnitNo", "Reg / Dist is required.")));
    }

    @Test
    void updateRefusesKeepingARetiredDistrict() {
      ScaleAuthTemplateService service = new ScaleAuthTemplateService(repository, referenceData);
      when(repository.getTemplate(9L)).thenReturn(new ScaleAuthTemplate()
          .scaleAuthTemplateId(9L).scaleConditionClassCode("MSD").orgUnitNo(RETIRED_DISTRICT));
      assertThatThrownBy(() -> service.updateTemplate(9L, request("MSD", RETIRED_DISTRICT)))
          .isInstanceOfSatisfying(FieldValidationException.class,
              ex -> assertThat(fields(ex)).containsExactly("orgUnitNo"));
      verify(repository, never()).updateTemplate(anyLong(), any(), any(), any());
    }

    @Test
    void savesACurrentDistrict() {
      ScaleAuthTemplateService service = new ScaleAuthTemplateService(repository, referenceData);
      ScaleAuthTemplate saved = new ScaleAuthTemplate().scaleAuthTemplateId(9L);
      when(repository.createTemplate("Template", "MSD", CURRENT_DISTRICT)).thenReturn(saved);
      when(repository.getTemplate(9L)).thenReturn(saved);
      assertThat(service.createTemplate(request("MSD", CURRENT_DISTRICT)).getScaleAuthTemplateId()).isEqualTo(9L);
    }
  }

  @Nested
  @DisplayName("Valid Licence Attribute create")
  class ValidLicenceAttributes {
    @Mock private ValidLicenceAttributeRepository repository;

    private ValidLicenceAttributeCreateRequest request(String grading, String appointmentType) {
      return new ValidLicenceAttributeCreateRequest()
          .scaleGradingSystemCode(grading)
          .scalerAppointmentType(appointmentType)
          .effectiveDate(EFFECTIVE);
    }

    @BeforeEach
    void currentAppointmentTypes() {
      lenient().when(lovService.getAppointmentTypeLov(null, null))
          .thenReturn(List.of(new AppointmentTypeLov().code("F").description("Forest")));
    }

    @Test
    void refusesARetiredGradingSystemAndAppointmentType() {
      ValidLicenceAttributeService service = new ValidLicenceAttributeService(repository, lovService, referenceData);
      assertThatThrownBy(() -> service.createValidLicenceAttribute(request("NA", "OLD")))
          .isInstanceOfSatisfying(FieldValidationException.class, ex -> assertThat(ex.getFieldErrors())
              .containsExactly(
                  new FieldErrorDetail("scaleGradingSystemCode",
                      "Grading System Code is no longer available. Choose a current grading system code."),
                  new FieldErrorDetail("scalerAppointmentType",
                      "Appointment Type is no longer available. Choose a current appointment type.")));
      verify(repository, never()).insert(any());
    }

    @Test
    void savesCurrentCodes() {
      ValidLicenceAttributeService service = new ValidLicenceAttributeService(repository, lovService, referenceData);
      ValidLicenceAttributeRow row = new ValidLicenceAttributeRow();
      row.setScaleGradingSystemCode("C");
      row.setScalerAppointmentType("F");
      when(repository.insert(any())).thenReturn(row);
      when(lovService.getGradingCodeAppointmentTypeLovMap()).thenReturn(Map.of());
      when(lovService.getAppointmentTypeActingMap()).thenReturn(Map.of());
      assertThat(service.createValidLicenceAttribute(request("C", "f"))).isNotNull();
    }
  }

  @Nested
  @DisplayName("Inspection Question create / update")
  class Questions {
    @Mock private InspectionQuestionRepository repository;

    private InspectionQuestionCreateRequest create(List<String> inspectionTypes) {
      return new InspectionQuestionCreateRequest()
          .questionText("Is the scale level?")
          .commentRequiredInd("N")
          .sortOrderNo(1)
          .effectiveDate(EFFECTIVE)
          .expiryDate(EFFECTIVE.plusYears(5))
          .inspectionTypeCodes(inspectionTypes)
          .scalingMethodTypeCodes(List.of("W"))
          .validResponseCodes(List.of("Y", "N"));
    }

    private InspectionQuestionUpdateRequest update(List<String> inspectionTypes) {
      return new InspectionQuestionUpdateRequest()
          .questionText("Is the scale level?")
          .commentRequiredInd("N")
          .sortOrderNo(1)
          .effectiveDate(EFFECTIVE)
          .expiryDate(EFFECTIVE.plusYears(5))
          .inspectionTypeCodes(inspectionTypes)
          .scalingMethodTypeCodes(List.of("W"))
          .validResponseCodes(List.of("Y", "N"));
    }

    @Test
    void createRefusesARetiredInspectionType() {
      InspectionQuestionService service = new InspectionQuestionService(repository, referenceData);
      assertThatThrownBy(() -> service.createQuestion(create(List.of("ANN", "OLD"))))
          .isInstanceOfSatisfying(FieldValidationException.class,
              ex -> assertThat(fields(ex)).containsExactly("inspectionTypeCodes"));
      verify(repository, never()).createQuestion(any());
    }

    @Test
    void createSavesCurrentCodes() {
      InspectionQuestionService service = new InspectionQuestionService(repository, referenceData);
      when(repository.createQuestion(any())).thenReturn(new InspectionQuestion().inspectionQuestionId(4L));
      when(repository.getQuestionDetail(4L)).thenReturn(new InspectionQuestionDetail().inspectionQuestionId(4L));
      assertThat(service.createQuestion(create(List.of("ANN"))).getInspectionQuestionId()).isEqualTo(4L);
    }

    @Test
    void updateKeepsAHeldRetiredCodeButRefusesAddingOne() {
      InspectionQuestionService service = new InspectionQuestionService(repository, referenceData);
      when(repository.getQuestionDetail(4L)).thenReturn(new InspectionQuestionDetail()
          .inspectionQuestionId(4L).questionUsed(false).inspectionTypeCodes(List.of("OLD")));

      assertThat(service.updateQuestion(4L, update(List.of("OLD", "ANN")))).isNotNull();

      assertThatThrownBy(() -> service.updateQuestion(4L, update(List.of("OLD", "GONE"))))
          .isInstanceOfSatisfying(FieldValidationException.class,
              ex -> assertThat(fields(ex)).containsExactly("inspectionTypeCodes"));
    }
  }
}
