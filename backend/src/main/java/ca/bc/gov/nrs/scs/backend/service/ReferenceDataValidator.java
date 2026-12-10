package ca.bc.gov.nrs.scs.backend.service;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.getNullable;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.isBlank;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.upperOrNull;

import ca.bc.gov.nrs.scs.backend.entity.code.CodeTable;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException;
import ca.bc.gov.nrs.scs.backend.exception.FieldValidationException.FieldErrorDetail;
import ca.bc.gov.nrs.scs.backend.model.RegionDistrictLov;
import ca.bc.gov.nrs.scs.backend.model.StaticLov;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Checks, on save, that a coded value the user picked from a dropdown is still a current choice: an
 * org unit in the Reg / Dist list, or a code in effect in its code table. The frontend's selects list
 * only current values, so a record holding a retired one (an expired code, an obsolete region) shows
 * it as "(no longer available)" and its form refuses the save; this is the same rule on the server, so
 * a request cannot keep or set a retired value. Legacy behaved the same way by accident: its drop list
 * had no option for the stored value, so the form posted a blank and failed "required".
 *
 * <p>Every save that takes an org unit or a code-table code calls it. Two shapes:
 * <ul>
 *   <li>{@code require…} throws a {@link FieldValidationException} with the one field error — the
 *       400 {@code VALIDATION_ERROR} whose {@code fieldErrors[]} the frontend maps onto its inputs;</li>
 *   <li>{@code check…} returns the error instead, for a caller collecting several before throwing
 *       once with {@link #throwIfAny}.</li>
 * </ul>
 * The lists come from {@link LovService}'s caches (the same lists the dropdowns show), so a check costs
 * no database round trip once warm.
 */
@Component
public class ReferenceDataValidator {

  private final LovService lovService;

  public ReferenceDataValidator(LovService lovService) {
    this.lovService = lovService;
  }

  /**
   * The org unit must be one of the current districts ({@code scs_reg_dist_lov_vw}, the Reg / Dist
   * dropdown). Null fails "{label} is required."; a retired or unknown unit fails
   * "{label} is no longer available. Choose a current district."
   */
  public Optional<FieldErrorDetail> checkCurrentDistrict(Long orgUnitNo, String field, String label) {
    if (orgUnitNo == null) {
      return Optional.of(required(field, label));
    }
    String code = String.valueOf(orgUnitNo);
    boolean current = currentDistricts().stream()
        .map(row -> getNullable(row.getCode()))
        .filter(Objects::nonNull)
        .anyMatch(c -> code.equals(c.trim()));
    return current
        ? Optional.empty()
        : Optional.of(new FieldErrorDetail(field, noLongerAvailable(label, "district")));
  }

  /** {@link #checkCurrentDistrict}, thrown. */
  public void requireCurrentDistrict(Long orgUnitNo, String field, String label) {
    checkCurrentDistrict(orgUnitNo, field, label).ifPresent(ReferenceDataValidator::throwOne);
  }

  /**
   * The code must be in effect now in its code table (the rows the static LOV for {@code table}
   * lists), compared case-insensitively. Blank fails "{label} is required."; an expired or unknown
   * code fails "{label} is no longer available. Choose a current {label, lower-case}."
   */
  public Optional<FieldErrorDetail> checkCurrentCode(
      CodeTable table, String code, String field, String label) {
    if (isBlank(code)) {
      return Optional.of(required(field, label));
    }
    String wanted = upperOrNull(code);
    List<StaticLov> rows = lovService.getStaticLov(table.tableKey());
    boolean current = rows.stream()
        .map(row -> upperOrNull(getNullable(row.getCode())))
        .anyMatch(wanted::equals);
    return current
        ? Optional.empty()
        : Optional.of(new FieldErrorDetail(field, noLongerAvailable(label, label.toLowerCase())));
  }

  /** {@link #checkCurrentCode}, thrown. */
  public void requireCurrentCode(CodeTable table, String code, String field, String label) {
    checkCurrentCode(table, code, field, label).ifPresent(ReferenceDataValidator::throwOne);
  }

  /**
   * For a multi-value coded field (job functions, exemptions, species rows): an error for each code the
   * save adds — one not in {@code kept}, the record's saved codes — that is not in effect in
   * {@code table}: "{label} {code} is no longer available. Choose a current {noun}.". A saved code whose
   * row has since expired passes: the multi-selects keep it so it round-trips (dropping it would delete
   * the association), so refusing it would block every edit of the record. Blank codes are skipped.
   *
   * @param kept the record's saved codes; null or empty on create, where every code is new
   */
  public List<FieldErrorDetail> checkAddedCodes(
      CodeTable table, Collection<String> codes, Collection<String> kept, String field, String label,
      String noun) {
    if (codes == null || codes.isEmpty()) {
      return List.of();
    }
    Set<String> keptCodes = kept == null
        ? Set.of()
        : kept.stream().map(c -> upperOrNull(c)).filter(Objects::nonNull).collect(Collectors.toSet());
    return codes.stream()
        .filter(code -> !isBlank(code))
        .filter(code -> !keptCodes.contains(upperOrNull(code)))
        .distinct()
        .filter(code -> checkCurrentCode(table, code, field, label).isPresent())
        .map(code -> new FieldErrorDetail(field, noLongerAvailable(label + " " + code.trim(), noun)))
        .toList();
  }

  /** Throws one {@link FieldValidationException} carrying every collected error; no-op when empty. */
  public static void throwIfAny(List<FieldErrorDetail> errors) {
    if (errors != null && !errors.isEmpty()) {
      throw new FieldValidationException(errors);
    }
  }

  private List<RegionDistrictLov> currentDistricts() {
    List<RegionDistrictLov> rows = lovService.getRegionDistrictLov(null, null);
    return rows == null ? List.of() : rows;
  }

  private static FieldErrorDetail required(String field, String label) {
    return new FieldErrorDetail(field, label + " is required.");
  }

  private static String noLongerAvailable(String label, String noun) {
    return label + " is no longer available. Choose a current " + noun + ".";
  }

  private static void throwOne(FieldErrorDetail error) {
    throw new FieldValidationException(List.of(error));
  }
}
