package ca.bc.gov.nrs.scs.backend.service;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.requireDateOrder;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentCommand;
import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.Scaler;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerCreateCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceType;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerAddressRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceStatus;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceTypeEntry;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerSummaryCore;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerSummaryRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerTombstoneRecord;
import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.exception.ConflictException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.Client;
import ca.bc.gov.nrs.scs.backend.model.ScalerAddress;
import ca.bc.gov.nrs.scs.backend.model.ScalerSummary;
import ca.bc.gov.nrs.scs.backend.model.ScalerTombstone;
import ca.bc.gov.nrs.scs.backend.repository.ClientRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerWriteRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerSearchRepository;
import ca.bc.gov.nrs.scs.backend.security.ClientScopeGuard;
import ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils;
import ca.bc.gov.nrs.scs.backend.service.mapper.ScalerAddressApiMapper;
import ca.bc.gov.nrs.scs.backend.service.mapper.ScalerApiMapper;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ScalerService {

  private static final String NO_SCALER_FOUND = "No scaler found with licence number ";
  private static final Logger logger = LoggerFactory.getLogger(ScalerService.class);

  private final ScalerRepository scalerRepository;
  private final ClientRepository clientRepository;
  private final ScalerExamService scalerExamService;
  private final ScalerAppointmentService scalerAppointmentService;
  private final ClientScopeGuard clientScopeGuard;
  private final ScalerSearchRepository scalerSearchRepository;
  private final ReferenceDataValidator referenceData;
  private final ScalerWriteRepository scalerWriteRepository;
  private final ScalerDeleteBlockers deleteBlockers;

  public ScalerService(
      ScalerRepository scalerRepository,
      ClientRepository clientRepository,
      ScalerExamService scalerExamService,
      ScalerAppointmentService scalerAppointmentService,
      ClientScopeGuard clientScopeGuard,
      ScalerSearchRepository scalerSearchRepository,
      ReferenceDataValidator referenceData,
      ScalerWriteRepository scalerWriteRepository,
      ScalerDeleteBlockers deleteBlockers) {
    this.scalerRepository = scalerRepository;
    this.clientRepository = clientRepository;
    this.scalerExamService = scalerExamService;
    this.scalerAppointmentService = scalerAppointmentService;
    this.clientScopeGuard = clientScopeGuard;
    this.scalerSearchRepository = scalerSearchRepository;
    this.referenceData = referenceData;
    this.scalerWriteRepository = scalerWriteRepository;
    this.deleteBlockers = deleteBlockers;
  }

  @Transactional
  public Scaler createScaler(ScalerCreateCommand cmd) {
    validateWrite(
        cmd.issuedDate(), cmd.expiryDate(),
        cmd.licenceTypes(), cmd.appointment(), cmd.exam(),
        true); // new scaler — appointment/exam XOR always applies
    validateReferenceData(cmd.orgUnitNo(), cmd.appointment());

    if (!clientExists(cmd.clientNumber())) {
      throw new BadRequestException(
          "No client found for client number " + cmd.clientNumber() + " at location 00.");
    }

    // UX pre-check only — SCLR_UK remains the enforcement (this check is inherently racy).
    if (clientHasScaler(cmd.clientNumber())) {
      throw new FieldValidationException(List.of(
          new FieldErrorDetail("clientNumber", "A scaler already exists for this client.")));
    }

    // The first appointment or exam is checked before anything is written: the same checks the
    // appointment / exam services run (legacy ran them after the scaler insert and rolled it back on a
    // failure, which ends the same way).
    ScalerExamService.NewExam newExam = cmd.appointment() == null && cmd.exam() != null
        ? scalerExamService.resolveNewExam(cmd.exam())
        : null;
    if (cmd.appointment() != null) {
      scalerAppointmentService.validateNewAppointment(cmd.appointment());
    }

    // The inserts, through JPA (ScalerWriteRepository) — a port of the package calls, in their
    // order: the scaler (its trigger numbers the licence), its licence types, then the appointment or
    // exam (legacy ScalerDelegate.saveApptExam: the appointment wins if both were sent).
    String licNo = scalerWriteRepository.insertScaler(cmd);

    for (ScalerLicenceType licType : cmd.licenceTypes()) {
      scalerWriteRepository.insertAssignedLicType(licNo, licType.name());
    }

    if (cmd.appointment() != null) {
      scalerWriteRepository.insertAppointment(licNo, cmd.appointment());
    } else if (newExam != null) {
      scalerWriteRepository.insertTraining(
          licNo, newExam.classCode(), newExam.typeId(), cmd.exam().completionDate());
    }

    return scalerRepository.getScaler(licNo);
  }

  public Scaler getScaler(String scalerLicenceNo) {
    Scaler scaler = scalerRepository.getScaler(scalerLicenceNo);
    SCSUtils.requireFound(scaler, NO_SCALER_FOUND + scalerLicenceNo);
    // Not assertClientAccess(scaler.clientNumber()): that compares employers only, so it refuses a
    // Scale Site Owner reading a scaler authorized at a site their client owns — the access
    // roles-permissions.md §4 grants them and ClientScopeInterceptor already admitted. The guard owns
    // that rule; this is defence in depth against the same rule, not a second stricter one.
    clientScopeGuard.assertScalerRecordInScope(scalerLicenceNo, scaler.clientNumber());
    return scaler;
  }

  /**
   * Updates a scaler with legacy {@code ScalerAction.update} semantics: the appointment/exam
   * mutual exclusion applies only when the scaler has no prior appointment or exam
   * ({@code ScalerBo.appointmentOrExamExists()}); {@code clientNumber} and
   * {@code licenceCancelledDate} are read-only via this operation (identity is fixed once created;
   * cancellation is owned by {@link #updateLicenceCancelledDate}).
   */
  @Transactional
  public Scaler updateScaler(ScalerUpdateCommand cmd) {
    Scaler existing = scalerRepository.getScaler(cmd.scalerLicenceNo());
    SCSUtils.requireFound(existing, NO_SCALER_FOUND + cmd.scalerLicenceNo());

    validateWrite(
        cmd.issuedDate(), cmd.expiryDate(),
        cmd.licenceTypes(), cmd.appointment(), cmd.exam(),
        !existing.hasAppointmentOrExam()); // XOR only when no prior appointment/exam (legacy gate)
    // Also refuses keeping a retired org unit (e.g. an obsolete region): legacy's Reg / Dist list had
    // no option for it, so its form posted a blank and failed "required".
    validateReferenceData(cmd.orgUnitNo(), cmd.appointment());

    if (!Objects.equals(cmd.clientNumber(), existing.clientNumber())) {
      throw new BadRequestException(
          "Client number cannot be changed on update.");
    }

    if (cmd.licenceCancelledDateProvided()
        && !Objects.equals(cmd.licenceCancelledDate(), existing.licenceCancelledDate())) {
      throw new BadRequestException(
          "Licence cancelled date cannot be changed here — use the licence-cancelled-date operation.");
    }

    scalerRepository.updateScaler(cmd, existing.licenceCancelledDate());

    persistAppointmentOrExam(cmd.scalerLicenceNo(), cmd.appointment(), cmd.exam());

    return scalerRepository.getScaler(cmd.scalerLicenceNo());
  }

  /**
   * Sets (or clears) the scaler's Licence Cancelled Date — the Performance Remarks tab "cancel date"
   * form (legacy {@code cancelScaler}). Preserves all other scaler columns and re-applies the legacy
   * rule that the cancelled date must be on or after the scaler effective (issued) date.
   */
  @Transactional
  public Scaler updateLicenceCancelledDate(String scalerLicenceNo, LocalDate licenceCancelledDate) {
    Scaler existing = scalerRepository.getScaler(scalerLicenceNo);
    SCSUtils.requireFound(existing, NO_SCALER_FOUND + scalerLicenceNo);

    requireDateOrder(
        existing.issuedDate(),
        licenceCancelledDate,
        "Licence cancelled date must be on or after the scaler effective date.");

    return scalerRepository.updateLicenceCancelledDate(scalerLicenceNo, licenceCancelledDate);
  }

  /**
   * Deletes a scaler, if nothing depends on it — nr-cbr's site delete pattern ({@code
   * SiteService.delete}). <b>A hard delete, and not recoverable</b>, as legacy's.
   *
   * <p>First the scaler's records are checked ({@link ScalerDeleteBlockers}): authorizations, check
   * scales, summary check scales, performance remarks, risk assessments, and a second appointment or
   * exam. Any of them refuses the delete with a 409 naming what is in the way, which the screen shows
   * as it is — rather than the database's {@code ORA-02292}, which says nothing a user can act on.
   *
   * <p>Then legacy's {@code ScalerDelegate.deleteScaler} cascade, in one transaction (there is no DB
   * {@code ON DELETE CASCADE}): the assigned licence types, the first appointment and the first exam,
   * then the scaler row — through JPA ({@code ScalerWriteRepository}), as a port of the four
   * {@code delete_rec} calls, which were plain {@code DELETE}s on tables with no delete trigger. The check is read-then-delete, not a lock; the foreign keys stay the backstop,
   * for a record added in between and for the other systems' tables SCS cannot read (log tallies,
   * weigh slips, scale summaries).
   */
  @Transactional
  public void deleteScaler(String scalerLicenceNo) {
    Scaler scaler = getScaler(scalerLicenceNo); // load-first; 404 when absent
    String licence = scaler.scalerLicenceNo() != null ? scaler.scalerLicenceNo() : scalerLicenceNo;

    Optional<String> refusal = deleteBlockers.refusal(licence);
    if (refusal.isPresent()) {
      throw new ConflictException(refusal.get());
    }

    // Legacy's cascade, through JPA (ScalerWriteRepository): the licence types, the first appointment and
    // the first exam, then the scaler row.
    for (ScalerLicenceType licenceType : scaler.licenceTypes()) {
      scalerWriteRepository.deleteAssignedLicType(licence, licenceType.name());
    }
    scalerWriteRepository.deleteFirstAppointment(licence);
    scalerWriteRepository.deleteFirstTraining(licence);

    try {
      scalerWriteRepository.deleteScaler(licence);
    } catch (DataIntegrityViolationException ex) {
      // The foreign keys' backstop (ORA-02292): a record added since the check, or one in another
      // system's table that SCS cannot read.
      logger.debug("Scaler {} delete blocked by dependent records (ORA-02292).", SCSUtils.sanitizeForLog(scalerLicenceNo), ex);
      throw new ConflictException("Scaler " + licence + " is still referenced by other records, such as "
          + "log tallies, weigh slips or scale summaries, and cannot be deleted.");
    }
  }

  /**
   * Legacy {@code ScalerDelegate.saveApptExam}. Delegates to the owning table services
   * ({@link ScalerAppointmentService} / {@link ScalerExamService}) — one writer per table — which
   * validate and persist. The appointment command was already org-unit-gated by
   * {@code ScalerApiMapper.toAppointmentCommand}.
   */
  private void persistAppointmentOrExam(
      String licNo, ScalerAppointmentCommand appointment, ScalerExamCommand exam) {
    if (appointment != null) {
      scalerAppointmentService.createScalerAppointment(licNo, appointment);
    } else if (exam != null) {
      scalerExamService.createScalerExam(licNo, exam);
    }
  }

  /**
   * Whether a scaler exists for the given licence number (legacy {@code
   * ScalerVwDelegate.checkScalerExists}). Unlike {@link #getScaler}/{@link #getScalerSummary}, which
   * are get-or-404, this returns a boolean for callers doing referential validation. Blank input is
   * treated as "not found".
   */
  public boolean scalerExists(String scalerLicenceNo) {
    if (SCSUtils.isBlank(scalerLicenceNo)) {
      return false;
    }
    // Licence numbers are stored upper-case, so fold the caller's value before looking it up:
    // typing `001b` must find `001B` rather than reporting the scaler as non-existent.
    return scalerRepository.getScalerSummaryCore(SCSUtils.upperOrNull(scalerLicenceNo)) != null;
  }

  public ScalerSummary getScalerSummary(String scalerLicenceNo) {
    ScalerSummaryCore core = scalerRepository.getScalerSummaryCore(scalerLicenceNo);
    SCSUtils.requireFound(core, NO_SCALER_FOUND + scalerLicenceNo);
    // Owner-aware, for the reason given on getScaler above — the Summary tab is one of the three the
    // owner reads on a scaler authorized at their site.
    clientScopeGuard.assertScalerRecordInScope(scalerLicenceNo, core.clientNumber());

    List<ScalerLicenceTypeEntry> licenceTypes =
        scalerRepository.getScalerSummaryLicenceTypes(scalerLicenceNo);
    ScalerLicenceStatus status = scalerRepository.getScalerSummaryStatus(scalerLicenceNo);

    return ScalerApiMapper.toSummary(new ScalerSummaryRecord(core, licenceTypes, status));
  }

  /**
   * Reads the read-only address/contact record for a scaler. Mirrors the legacy
   * {@code ScalerDelegate.loadScalerAddress}, which returns {@code null} (and renders the page
   * neutrally) when the view yields no row rather than treating a missing address as an error.
   * The controller maps {@code null} to a 204 No Content.
   */
  public ScalerAddress getScalerAddress(String scalerLicenceNo) {
    ScalerAddressRecord address = scalerRepository.getScalerAddress(scalerLicenceNo);
    return address != null ? ScalerAddressApiMapper.toResponse(address) : null;
  }

  public ScalerTombstone getScalerTombstone(String scalerLicenceNo) {
    ScalerTombstoneRecord tombstone = scalerRepository.getScalerTombstone(scalerLicenceNo);
    SCSUtils.requireFound(tombstone, "No scaler tombstone found for licence number " + scalerLicenceNo);
    return ScalerApiMapper.toTombstone(tombstone);
  }

  /**
   * Business rules shared by create and update. {@code enforceApptExamXor} is true on create and,
   * on update, only when the persisted scaler has no prior appointment or exam — legacy
   * {@code ScalerBo.validateAssignedLicType} gated by {@code appointmentOrExamExists()}. When the
   * gate is off, the sections are optional (a filled one adds a new row) but still require Scaling.
   */
  private void validateWrite(
      LocalDate issuedDate,
      LocalDate expiryDate,
      List<ScalerLicenceType> licenceTypes,
      ScalerAppointmentCommand appointment,
      ScalerExamCommand exam,
      boolean enforceApptExamXor) {

    boolean hasScaling = licenceTypes.contains(ScalerLicenceType.SCS);
    boolean hasWaste = licenceTypes.contains(ScalerLicenceType.WA);
    boolean hasAppointment = appointment != null;
    boolean hasExam = exam != null;

    if (licenceTypes.isEmpty()) {
      throw new BadRequestException("At least one licence type is required.");
    }

    if (enforceApptExamXor && hasScaling && hasAppointment == hasExam) {
      throw new BadRequestException(
          "When Scaling is selected, exactly one of appointment or exam is required.");
    }

    if (!hasScaling && (hasAppointment || hasExam)) {
      throw new BadRequestException(
          "Appointment or exam details can only be provided when Scaling is selected.");
    }

    if (hasWaste && expiryDate == null) {
      throw new BadRequestException(
          "Licence expiry date is required when Waste is selected.");
    }

    requireDateOrder(
        issuedDate,
        expiryDate,
        "Scaler effective date must be on or before the licence expiry date.");

    // Appointment-internal rules (province-wide/district, date order, duration) are owned by
    // ScalerAppointmentService and run when persistAppointmentOrExam delegates to it.
  }

  /**
   * The scaler's Reg / Dist must be a current district, and so must the appointment's district when it
   * carries one of its own (on this form it is the scaler's, applied when not province-wide). Field
   * errors are keyed to the request ({@code orgUnitNo}), which the form maps onto its Reg / Dist select.
   */
  private void validateReferenceData(Long orgUnitNo, ScalerAppointmentCommand appointment) {
    List<FieldErrorDetail> errors = new ArrayList<>();
    referenceData.checkCurrentDistrict(orgUnitNo, "orgUnitNo", "Reg / Dist").ifPresent(errors::add);
    if (appointment != null
        && appointment.orgUnitNo() != null
        && !appointment.orgUnitNo().equals(orgUnitNo)) {
      referenceData
          .checkCurrentDistrict(appointment.orgUnitNo(), "appointment.orgUnitNo", "Appointment District")
          .ifPresent(errors::add);
    }
    ReferenceDataValidator.throwIfAny(errors);
  }

  /** Mirrors SCLR_UK, matched by the exact value the insert would store. */
  private boolean clientHasScaler(String clientNumber) {
    return clientNumber != null && scalerSearchRepository.existsByClientNumber(clientNumber);
  }

  private boolean clientExists(String clientNumber) {
    List<Client> clients =
        clientRepository.searchClients(
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            clientNumber,
            "00",
            1,
            1);
    return clients != null && !clients.isEmpty();
  }

}
