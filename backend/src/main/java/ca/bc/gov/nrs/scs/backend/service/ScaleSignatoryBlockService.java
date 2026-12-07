package ca.bc.gov.nrs.scs.backend.service;

import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import ca.bc.gov.nrs.scs.backend.exception.BadRequestException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictRollupLov;
import ca.bc.gov.nrs.scs.backend.model.ScaleSignatoryBlock;
import ca.bc.gov.nrs.scs.backend.model.ScaleSignatoryBlockCreateRequest;
import ca.bc.gov.nrs.scs.backend.model.ScaleSignatoryBlockUpdateRequest;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSignatoryBlockRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.getNullable;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.trimToNull;

@Service
public class ScaleSignatoryBlockService {

  private static final int MAX_NAME_LENGTH = 40;

  private static final String REG_DIST_FIELD = "orgUnitNo";
  private static final String REG_DIST_LABEL = "Reg / Dist";

  private final ScaleSignatoryBlockRepository repository;
  private final LovService lovService;

  public ScaleSignatoryBlockService(ScaleSignatoryBlockRepository repository, LovService lovService) {
    this.repository = repository;
    this.lovService = lovService;
  }

  public List<ScaleSignatoryBlock> searchSignatureBlocks(
      Long scaleSignatoryBlockId,
      Long orgUnitNo,
      Long rollupRegionNo,
      String lastName,
      String firstName,
      String middleName,
      String signatureTitle) {

    List<ScaleSignatoryBlock> results = repository.searchSignatureBlocks(
        scaleSignatoryBlockId,
        orgUnitNo,
        rollupRegionNo,
        trimToNull(lastName),
        trimToNull(firstName),
        trimToNull(middleName),
        trimToNull(signatureTitle));

    results.forEach(this::applyFullName);
    return results;
  }

  public ScaleSignatoryBlock getSignatureBlock(Long scaleSignatoryBlockId) {
    ScaleSignatoryBlock block = repository.getSignatureBlock(scaleSignatoryBlockId);
    SCSUtils.requireFound(block, "No signature block found with id " + scaleSignatoryBlockId);
    applyFullName(block);
    return block;
  }

  public ScaleSignatoryBlock createSignatureBlock(ScaleSignatoryBlockCreateRequest request) {
    if (request == null) {
      throw new BadRequestException("Request body is required.");
    }

    SignatoryNames names = validateSignatoryNames(
        request.getOrgUnitNo(),
        request.getFirstName(),
        request.getMiddleName(),
        request.getLastName(),
        request.getSignatureTitle());

    ScaleSignatoryBlock created = repository.createSignatureBlock(
        request.getOrgUnitNo(),
        names.firstName(),
        names.middleName(),
        names.lastName(),
        names.signatureTitle());

    if (created == null || created.getScaleSignatoryBlockId() == null) {
      throw new BadRequestException("Signature block could not be created.");
    }

    applyFullName(created);
    return created;
  }

  public ScaleSignatoryBlock updateSignatureBlock(
      Long scaleSignatoryBlockId,
      ScaleSignatoryBlockUpdateRequest request) {
    if (request == null) {
      throw new BadRequestException("Request body is required.");
    }

    SignatoryNames names = validateSignatoryNames(
        request.getOrgUnitNo(),
        request.getFirstName(),
        request.getMiddleName(),
        request.getLastName(),
        request.getSignatureTitle());

    ScaleSignatoryBlock existing = repository.getSignatureBlock(scaleSignatoryBlockId);
    SCSUtils.requireFound(existing, "No signature block found with id " + scaleSignatoryBlockId);

    ScaleSignatoryBlock updated = repository.updateSignatureBlock(
        scaleSignatoryBlockId,
        request.getOrgUnitNo(),
        names.firstName(),
        names.middleName(),
        names.lastName(),
        names.signatureTitle());

    if (updated == null) {
      throw new BadRequestException("Signature block could not be updated.");
    }

    applyFullName(updated);
    return updated;
  }

  public void deleteSignatureBlock(Long scaleSignatoryBlockId) {
    ScaleSignatoryBlock existing = repository.getSignatureBlock(scaleSignatoryBlockId);
    SCSUtils.requireFound(existing, "No signature block found with id " + scaleSignatoryBlockId);
    repository.deleteSignatureBlock(scaleSignatoryBlockId);
  }

  private void applyFullName(ScaleSignatoryBlock block) {
    if (block == null) {
      return;
    }
    block.setFullName(buildFullName(block.getLastName(), block.getFirstName(), block.getMiddleName()));
  }

  private String buildFullName(
          String lastName,
          String firstName,
          String middleName) {
    String last = trimToNull(lastName);
    String first = trimToNull(firstName);
    String middle = trimToNull(middleName);

    StringBuilder fullName = new StringBuilder();
    if (last != null) {
      fullName.append(last);
    }
    if (first != null) {
      if (fullName.length() > 0) {
        fullName.append(", ");
      }
      fullName.append(first);
    }
    if (middle != null) {
      if (fullName.length() > 0) {
        fullName.append(" ");
      }
      fullName.append(middle);
    }
    return trimToNull(fullName.toString());
  }

  /** The trimmed name fields of a signature block create / update request, once validated. */
  private record SignatoryNames(
      String firstName, String middleName, String lastName, String signatureTitle) {}

  /**
   * Shared create / update validation: the first name, last name and position are required, the
   * middle name optional, all four at most {@value #MAX_NAME_LENGTH} characters once trimmed, and
   * the Reg / Dist must be supplied.
   */
  private SignatoryNames validateSignatoryNames(
      Long orgUnitNo,
      String firstName,
      String middleName,
      String lastName,
      String signatureTitle) {
    String first = requireTrimmed(firstName, "First Name is required.");
    String last = requireTrimmed(lastName, "Last Name is required.");
    String title = requireTrimmed(signatureTitle, "Position is required.");
    String middle = trimToNull(middleName);

    requireOrgUnit(orgUnitNo);
    validateLength(first, MAX_NAME_LENGTH, "First Name must be 40 characters or fewer.");
    validateLength(middle, MAX_NAME_LENGTH, "Middle Name must be 40 characters or fewer.");
    validateLength(last, MAX_NAME_LENGTH, "Last Name must be 40 characters or fewer.");
    validateLength(title, MAX_NAME_LENGTH, "Position must be 40 characters or fewer.");
    return new SignatoryNames(first, middle, last, title);
  }

  /**
   * The Reg / Dist must be supplied and must be a current org unit of the signatory dropdown's list —
   * the region / district roll-up ({@code scs_reg_dist_all_lov_vw}: regions, districts and branches,
   * which a signatory may sign for; DEV holds blocks on regions 1904 / 1905 / 1910). That is a wider
   * list than {@link ReferenceDataValidator#checkCurrentDistrict}'s districts-only view, so the check is
   * made here against the roll-up, with the same field-error shape and wording. A block held against an
   * obsolete org unit (e.g. 17, "OBSOLETE - Clearwater Forest District") has to move to a current one
   * before it is saved again.
   */
  private void requireOrgUnit(Long orgUnitNo) {
    if (orgUnitNo == null) {
      throw new FieldValidationException(
          List.of(new FieldErrorDetail(REG_DIST_FIELD, REG_DIST_LABEL + " is required.")));
    }
    List<RegionDistrictRollupLov> current = lovService.getRegionDistrictRollupLov(null, null, null);
    boolean isCurrent = current != null && current.stream()
        .map(row -> getNullable(row.getCode()))
        .filter(Objects::nonNull)
        .anyMatch(orgUnitNo::equals);
    if (!isCurrent) {
      throw new FieldValidationException(List.of(new FieldErrorDetail(REG_DIST_FIELD,
          REG_DIST_LABEL + " is no longer available. Choose a current region or district.")));
    }
  }

  private void validateLength(String value, int maxLength, String message) {
    if (value != null && value.length() > maxLength) {
      throw new BadRequestException(message);
    }
  }

  private String requireTrimmed(String value, String message) {
    String normalized = trimToNull(value);
    if (normalized == null) {
      throw new BadRequestException(message);
    }
    return normalized;
  }
}
