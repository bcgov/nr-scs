package ca.bc.gov.nrs.scs.backend.service;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.getNullable;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.trimToNull;

import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamCommand;
import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.exception.ResourceNotFoundException;
import ca.bc.gov.nrs.scs.backend.model.ScalerExamDetail;
import ca.bc.gov.nrs.scs.backend.repository.ScalerExamRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRepository;
import ca.bc.gov.nrs.scs.backend.service.mapper.ScalerExamApiMapper;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ScalerExamService {

  private final ScalerExamRepository scalerExamRepository;
  private final ScalerRepository scalerRepository;
  private final LovService lovService;

  public ScalerExamService(
      ScalerExamRepository scalerExamRepository,
      ScalerRepository scalerRepository,
      LovService lovService
  ) {
    this.scalerExamRepository = scalerExamRepository;
    this.scalerRepository = scalerRepository;
    this.lovService = lovService;
  }

  public List<ScalerExamDetail> getScalerExams(String scalerLicenceNo) {
    assertScalerExists(scalerLicenceNo);
    return scalerExamRepository.findByScalerLicenceNo(scalerLicenceNo).stream()
        .map(ScalerExamApiMapper::toDetail)
        .toList();
  }

  @Transactional
  public ScalerExamDetail createScalerExam(String scalerLicenceNo, ScalerExamCommand command) {
    assertScalerExists(scalerLicenceNo);

    NewExam exam = resolveNewExam(command);

    ScalerExamRecord created =
        scalerExamRepository.insert(scalerLicenceNo, exam.classCode(), exam.typeId(), command.completionDate());
    return ScalerExamApiMapper.toDetail(created);
  }

  /** A new exam's training type and the class code derived from it. */
  public record NewExam(String typeId, String classCode) {}

  /**
   * The checks {@link #createScalerExam} runs on a new exam, and the class code they derive, for a
   * caller inserting it itself (Create Scaler): the type is required and must be current.
   */
  public NewExam resolveNewExam(ScalerExamCommand command) {
    String typeId = trimToNull(command.scalerTrainingTypeId());
    if (typeId == null) {
      throw fieldError(EXAM_LABEL + " is required.");
    }
    // The class code is derived from the training type LOV, never trusted from the client
    // (mirrors legacy TrainingTypeDelegate.readTrainingTypeCode). The LOV lists only types in
    // effect, so a retired type is refused as ReferenceDataValidator refuses a retired code.
    String classCode = currentClassCode(typeId).orElseThrow(() -> fieldError(
        EXAM_LABEL + " is no longer available. Choose a current exam / upgrade."));
    return new NewExam(typeId, classCode);
  }

  @Transactional
  public ScalerExamDetail updateScalerExam(
      String scalerLicenceNo,
      String scalerTrainingTypeId,
      ScalerExamCommand command
  ) {
    assertScalerExists(scalerLicenceNo);

    String pathTypeId = trimToNull(scalerTrainingTypeId);
    if (pathTypeId == null) {
      throw new BadRequestException("scalerTrainingTypeId is required.");
    }
    // The training type is immutable on update — only the completion date can change.
    String bodyTypeId = trimToNull(command.scalerTrainingTypeId());
    if (bodyTypeId != null && !bodyTypeId.equals(pathTypeId)) {
      throw new BadRequestException("The training type cannot be changed on update.");
    }

    String classCode = resolveClassCode(scalerLicenceNo, pathTypeId);
    assertExamExists(scalerLicenceNo, classCode, pathTypeId);

    ScalerExamRecord updated =
        scalerExamRepository.update(scalerLicenceNo, classCode, pathTypeId, command.completionDate());
    return ScalerExamApiMapper.toDetail(updated);
  }

  @Transactional
  public void deleteScalerExam(String scalerLicenceNo, String scalerTrainingTypeId) {
    assertScalerExists(scalerLicenceNo);

    String typeId = trimToNull(scalerTrainingTypeId);
    if (typeId == null) {
      throw new BadRequestException("scalerTrainingTypeId is required.");
    }
    String classCode = resolveClassCode(scalerLicenceNo, typeId);
    assertExamExists(scalerLicenceNo, classCode, typeId);

    scalerExamRepository.delete(scalerLicenceNo, classCode, typeId);
  }

  /**
   * Deletes one of the scaler's exams (if any) for the scaler-delete cascade
   * ({@code ScalerService.deleteScaler}). Legacy {@code ScalerDb.loadScaler} loaded only the first
   * {@code scTrains.get(0)} training row and {@code ScalerDelegate.deleteScaler} deleted just that
   * one; any further exam rows are intentionally left to block the scaler's core delete via
   * ORA-02292 — so a scaler with more than one exam is not deletable, matching legacy. One writer
   * per table: the scaler service delegates here rather than touching {@code scaler_training}
   * directly. The class code comes off the record, so no LOV round-trip is needed.
   */
  @Transactional
  public void deleteFirstForScaler(String scalerLicenceNo) {
    scalerExamRepository.findByScalerLicenceNo(scalerLicenceNo).stream()
        .findFirst()
        .ifPresent(exam -> scalerExamRepository.delete(
            exam.scalerLicenceNo(), exam.scalerTrainingClassCode(), exam.scalerTrainingTypeId()));
  }

  private static final String EXAM_LABEL = "Exam / Upgrade";

  /** The class code of a training type in effect (the Exam / Upgrade dropdown's rows). */
  private Optional<String> currentClassCode(String typeId) {
    return lovService.getScalerTrainingTypeLov().stream()
        .filter(lov -> typeId.equals(getNullable(lov.getCode())))
        .map(lov -> getNullable(lov.getScalerTrainingClassCode()))
        .filter(Objects::nonNull)
        .findFirst();
  }

  /**
   * The class code of an existing exam's type, for update / delete: from the LOV, or — the type
   * since retired, which the edit form keeps (it is the row's key and cannot be changed) — from the
   * scaler's stored row, so a historical exam stays editable and deletable.
   */
  private String resolveClassCode(String scalerLicenceNo, String typeId) {
    return currentClassCode(typeId)
        .or(() -> scalerExamRepository.findByScalerLicenceNo(scalerLicenceNo).stream()
            .filter(exam -> typeId.equals(exam.scalerTrainingTypeId()))
            .map(ScalerExamRecord::scalerTrainingClassCode)
            .filter(Objects::nonNull)
            .findFirst())
        .orElseThrow(() -> new BadRequestException(
            "Unknown exam / upgrade training type: " + typeId));
  }

  private static FieldValidationException fieldError(String message) {
    return new FieldValidationException(List.of(new FieldErrorDetail("scalerTrainingTypeId", message)));
  }

  private void assertScalerExists(String scalerLicenceNo) {
    if (scalerRepository.getScalerSummaryCore(scalerLicenceNo) == null) {
      throw new ResourceNotFoundException(
          "No scaler found with licence number " + scalerLicenceNo);
    }
  }

  private void assertExamExists(String scalerLicenceNo, String classCode, String typeId) {
    if (scalerExamRepository.findById(scalerLicenceNo, classCode, typeId) == null) {
      throw new ResourceNotFoundException(
          "No exam " + typeId + " found for scaler " + scalerLicenceNo);
    }
  }

}
