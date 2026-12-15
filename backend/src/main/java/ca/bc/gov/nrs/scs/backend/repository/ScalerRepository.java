package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils.currentUserIdOrSystem;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.padClientNumber;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.trimToNull;

import java.sql.ResultSet;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord;
import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.Scaler;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerAddressRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceStatus;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceType;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceTypeEntry;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerSummaryCore;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerTombstoneRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
@Repository
public class ScalerRepository extends AbstractRepository {

  private static final Logger logger = LoggerFactory.getLogger(ScalerRepository.class);

  private static final String SCALER_PKG = "scs_scaler_pkg";
  private static final String SCALER_LICENSE_STTS_VW_PKG = "SCS_SCALER_LICENSE_STTS_VW_PKG";
  private static final String SLCT_SLCD_LOV_VW_PKG = "scs_slct_slcd_lov_vw_pkg";
  private static final String SCALER_VW_PKG = "scs_scaler_vw_pkg";
  private static final String SCALER_ADDRESS_VW_PKG = "scs_scaler_address_vw_pkg";
  private static final String SCALER_ASSIGND_LIC_TYP_PKG = "scs_scaler_assignd_lic_typ_pkg";
  private static final String SCALER_TRAINING_PKG = "scs_scaler_training_pkg";
  private static final String SCALER_LICENCE_ATTRIBT_PKG = "scs_scaler_licence_attribt_pkg";
  private static final String COL_SCALER_LICENCE_NO = "scaler_licence_no";
  private static final String COL_ISSUED_DATE = "issued_date";
  private static final String COL_EXPIRY_DATE = "expiry_date";
  private static final String COL_ENTRY_USERID = "entry_userid";
  private static final String COL_UPDATE_USERID = "update_userid";
  private static final String COL_ENTRY_TIMESTAMP = "entry_timestamp";
  private static final String COL_UPDATE_TIMESTAMP = "update_timestamp";
  private static final String COL_REVISION_COUNT = "revision_count";


  public ScalerRepository(JdbcTemplate jdbcTemplate) {
    super(jdbcTemplate);
  }

  /**
   * Deletes the core scaler row via {@code scs_scaler_pkg.delete_rec} (procedure, single IN param —
   * verified against {@code scs_scaler_pkg.pks:67}). The scaler's intrinsic sub-records
   * (assigned licence types, appointment, exam) are cleared first by {@link ca.bc.gov.nrs.scs.backend.service.ScalerService};
   * dependent records the cascade does not clear raise {@code ORA-02292} here.
   */
  public void deleteScaler(String scalerLicenceNo) {
    executeVoidCall(buildDeleteRecCall(SCALER_PKG, 1),
        cs -> ParameterBinder.fromStart(cs)
            .string(scalerLicenceNo)); // in_scaler_licence_no
  }

  public Scaler getScaler(String scalerLicenceNo) {
    CoreScalerRow core = queryCursorCall(buildSelectRecCall(SCALER_PKG, 1),
        cs -> cs.setString(2, scalerLicenceNo),
        rs -> rs.next() ? mapCoreScalerRow(rs) : null);

    if (core == null) {
      return null;
    }

    // 2. Load assigned licence types — scs_scaler_assignd_lic_typ_pkg.search_recs
    //    (p_scaler_licence_no, p_scaler_licence_type_code, p_entry_userid, p_update_userid)
    List<ScalerLicenceType> licTypes = queryCursorCall(
        buildSearchRecsCall(SCALER_ASSIGND_LIC_TYP_PKG, 4),
        cs -> ParameterBinder.afterReturn(cs)
            .string(scalerLicenceNo)
            .nullString()   // p_scaler_licence_type_code — return all types
            .nullString()   // p_entry_userid — not filtering
            .nullString(),  // p_update_userid — not filtering
        rs -> {
          List<ScalerLicenceType> types = new ArrayList<>();
          while (rs.next()) {
            ScalerLicenceType type = ScalerLicenceType.fromCode(rs.getString("scaler_licence_type_code"));
            if (type != null) types.add(type);
          }
          return types;
        });

    // 3. Load appointment — scs_scaler_licence_attribt_pkg.search_recs
    //    Params: (attributeId, licenceNo, appointmentType, gradingSystemCode, orgUnitNo,
    //             provinceWideInd, issuedDate, expiryDate, cancellationDate,
    //             cancellationReasonTxt, entryUserid, updateUserid)
    ScalerAppointmentRecord appt = queryCursorCall(
        buildSearchRecsCall(SCALER_LICENCE_ATTRIBT_PKG, 12),
        cs -> ParameterBinder.afterReturn(cs)
            .nullNumeric()           // p_scaler_licence_attribut_d — not filtering
            .string(scalerLicenceNo)
            .nullString()            // p_scaler_appointment_type — not filtering
            .nullString()            // p_scale_grading_system_code — not filtering
            .nullNumeric()           // p_org_unit_no — not filtering
            .nullString()            // p_province_wide_ind — not filtering
            .nullDate()              // p_issued_date — not filtering
            .nullDate()              // p_expiry_date — not filtering
            .nullDate()              // p_cancellation_date — not filtering
            .nullString()            // p_cancellation_reason_txt — not filtering
            .nullString()            // p_entry_userid — not filtering
            .nullString(),           // p_update_userid — not filtering
        rs -> rs.next() ? mapAppointmentRow(rs) : null);

    // 4. Load exam only when no appointment (legacy: appointment wins) —
    //    scs_scaler_training_pkg.search_recs
    //    Params: (licenceNo, trainingClassCode, trainingTypeId, completionDate, entryUserid, updateUserid)
    ScalerExamRecord exam = appt != null ? null : queryCursorCall(
        buildSearchRecsCall(SCALER_TRAINING_PKG, 6),
        cs -> ParameterBinder.afterReturn(cs)
            .string(scalerLicenceNo)
            .nullString()    // p_scaler_training_class_code — not filtering
            .nullString()    // p_scaler_training_type_id — not filtering
            .nullDate()      // p_completion_date — not filtering
            .nullString()    // p_entry_userid — not filtering
            .nullString(),   // p_update_userid — not filtering
        rs -> rs.next() ? mapExamRow(rs) : null);

    return new Scaler(
        core.scalerLicenceNo(),
        core.clientNumber(),
        core.orgUnitNo(),
        core.issuedDate(),
        core.expiryDate(),
        core.oathTakenInd(),
        core.licenceCancelledDate(),
        licTypes,
        appt,
        exam,
        core.entryTimestamp(),
        core.entryUserid(),
        core.updateTimestamp(),
        core.updateUserid(),
        core.revisionCount());
  }

  // -------------------------------------------------------------------------
  // GET SUMMARY — scs_scaler_vw_pkg + scs_slct_slcd_lov_vw_pkg
  //               + SCS_SCALER_LICENSE_STTS_VW_PKG
  // -------------------------------------------------------------------------

  /**
   * The licence numbers of every scaler belonging to a forest client, for access decisions. Reads
   * {@code scs_scaler_vw_pkg} ({@code scaler} + {@code org_unit}) — the one source that sees them all.
   *
   * <p><b>Not {@link #searchScalers}</b>: its {@code scs_queries_scalars_vw} inner-joins eleven tables
   * (training, licence type, licence attributes, appointment type, client location), so a scaler missing
   * any one vanishes — it returned 5 of 776 on the seeded data. An invisible scaler reads as "this client
   * has none", ignoring every authorization they hold.
   */
  public Set<String> listLicenceNumbersForClient(String clientNumber) {
    return queryCursorCall(buildSearchRecsCall(SCALER_VW_PKG, 11),
        cs -> ParameterBinder.afterReturn(cs)
            .nullString()                             // p_scaler_licence_no
            .string(padClientNumber(clientNumber))    // p_client_number
            .nullString()    // p_org_unit_name
            .nullDate()      // p_issued_date
            .nullDate()      // p_expiry_date
            .nullString()    // p_oath_taken_ind
            .nullDate()      // p_licence_cancelled_date
            .nullString()    // p_entry_userid
            .nullString()    // p_update_userid
            .intValue(1)     // p_primary_sort
            .intValue(2),    // p_secondary_sort
        rs -> {
          Set<String> licences = new LinkedHashSet<>();
          while (rs != null && rs.next()) {
            String licence = trimToNull(rs.getString(COL_SCALER_LICENCE_NO));
            if (licence != null) {
              licences.add(licence);
            }
          }
          return licences;
        });
  }

  public ScalerSummaryCore getScalerSummaryCore(String scalerLicenceNo) {
    return queryCursorCall(buildSearchRecsCall(SCALER_VW_PKG, 11),
        cs -> ParameterBinder.afterReturn(cs)
            .string(scalerLicenceNo)
            .nullString()    // p_client_number
            .nullString()    // p_org_unit_name
            .nullDate()      // p_issued_date
            .nullDate()      // p_expiry_date
            .nullString()    // p_oath_taken_ind
            .nullDate()      // p_licence_cancelled_date
            .nullString()    // p_entry_userid
            .nullString()    // p_update_userid
            .intValue(1)     // p_primary_sort
            .intValue(2),    // p_secondary_sort
        rs -> rs.next() ? mapScalerSummaryCoreRow(rs) : null);
  }

  public List<ScalerLicenceTypeEntry> getScalerSummaryLicenceTypes(String scalerLicenceNo) {
    // PL/SQL signature: FUNCTION search_recs(p_code, p_scaler_licence_no, p_description)
    return queryCursorCall(buildSearchRecsCall(SLCT_SLCD_LOV_VW_PKG, 3),
        cs -> ParameterBinder.afterReturn(cs)
            .nullString()           // p_code
            .string(scalerLicenceNo) // p_scaler_licence_no
            .nullString(),          // p_description
        rs -> {
          List<ScalerLicenceTypeEntry> out = new ArrayList<>();
          while (rs.next()) {
            out.add(mapScalerSummaryLicenceTypeRow(rs));
          }
          return out;
        });
  }

  public ScalerLicenceStatus getScalerSummaryStatus(String scalerLicenceNo) {
    return queryCursorCall(buildSearchRecsCall(SCALER_LICENSE_STTS_VW_PKG, 4),
        cs -> ParameterBinder.afterReturn(cs)
            .string(scalerLicenceNo)
            .nullString()    // p_scaler_license_status
            .nullNumeric()   // p_primary_sort
            .nullNumeric(),  // p_secondary_sort
        rs -> {
          if (!rs.next()) {
            return null;
          }
          String raw = rs.getString("scaler_license_status");
          ScalerLicenceStatus status = ScalerLicenceStatus.fromCode(raw);
          if (status == null && raw != null && !raw.isBlank()) {
            // The view emitted a status outside ScalerLicenceStatus — it's dropped from the wire.
            // If this fires, add the new value to the enum (see the enum's Javadoc).
            logger.warn("Unmapped scaler licence status '{}' for licence {} — omitted from the summary.",
                raw, scalerLicenceNo);
          }
          return status;
        });
  }

  // -------------------------------------------------------------------------
  // GET ADDRESS — scs_scaler_address_vw_pkg (single read-only row per licence)
  // -------------------------------------------------------------------------

  /**
   * Reads the read-only address/contact record for a scaler from
   * {@code scs_scaler_address_vw_pkg.search_recs}. Verified against the package source: 18 IN
   * params (16 filter columns + p_primary_sort + p_secondary_sort), cursor returns 16 columns. We
   * filter by licence only and pass the remaining filters as null; the view yields one row.
   */
  public ScalerAddressRecord getScalerAddress(String scalerLicenceNo) {
    return queryCursorCall(buildSearchRecsCall(SCALER_ADDRESS_VW_PKG, 18),
        cs -> ParameterBinder.afterReturn(cs)
            .string(scalerLicenceNo) // p_scaler_licence_no
            .nullString()    // p_company
            .nullString()    // p_last_name
            .nullString()    // p_first_name
            .nullString()    // p_business_phone
            .nullString()    // p_home_phone
            .nullString()    // p_cell_phone
            .nullString()    // p_fax_number
            .nullString()    // p_email_address
            .nullString()    // p_address1
            .nullString()    // p_address2
            .nullString()    // p_address3
            .nullString()    // p_city
            .nullString()    // p_province
            .nullString()    // p_country
            .nullString()    // p_postal_code
            .intValue(1)     // p_primary_sort
            .intValue(2),    // p_secondary_sort
        rs -> rs.next() ? mapScalerAddressRow(rs) : null);
  }

  // -------------------------------------------------------------------------
  // UPDATE  — scs_scaler_pkg + SCS_SCALER_ASSIGND_LIC_TYP_PKG
  //           (appointment/exam additions orchestrated by ScalerService)
  // -------------------------------------------------------------------------

  /**
   * Updates the core scaler row and reconciles assigned licence types.
   * {@code persistedLicenceCancelledDate} is bound instead of anything from the command — the
   * cancel date is read-only via the general update (owned by {@link #updateLicenceCancelledDate}).
   */
  public void updateScaler(ScalerUpdateCommand cmd, LocalDate persistedLicenceCancelledDate) {
    final String userId = currentUserIdOrSystem();
    queryCursorCall(buildUpdateRecCall(SCALER_PKG, 9),
        cs -> ParameterBinder.afterReturn(cs)
            .string(cmd.scalerLicenceNo())            // in_scaler_licence_no
            .string(cmd.clientNumber())               // in_client_number
            .longValue(cmd.orgUnitNo())               // in_org_unit_no
            .date(cmd.issuedDate())                   // in_issued_date
            .date(cmd.expiryDate())                   // in_expiry_date
            .string(YesNo.toCode(cmd.oathTakenInd())) // in_oath_taken_ind
            .date(persistedLicenceCancelledDate)      // in_licence_cancelled_date — carried forward
            .string(userId)                           // in_entry_userid (required by signature)
            .string(userId),                          // in_update_userid
        rs -> null); // cursor returned but not needed — ScalerService reloads after orchestration

    // 2. Reconcile licence types — add missing, remove unchecked
    for (ScalerLicenceType type : List.of(ScalerLicenceType.SCS, ScalerLicenceType.WA)) {
      if (cmd.licenceTypes().contains(type)) {
        createAssignedLicTypeIfAbsent(cmd.scalerLicenceNo(), type.name());
      } else {
        deleteAssignedLicTypeIfPresent(cmd.scalerLicenceNo(), type.name());
      }
    }
  }

  /**
   * Sets (or clears) only the scaler's licence cancelled date, preserving every other column.
   * Mirrors the legacy {@code ScalerPerformanceRemarkSummaryAction.cancelScaler} flow, which loads
   * the full scaler and re-runs {@code scs_scaler_pkg.update_rec} (the whole row is rewritten). The
   * current column values are read back verbatim via {@code select_rec} so no value (e.g. the
   * unpadded client number) is inadvertently changed. Returns {@code null} if the scaler is absent.
   */
  public Scaler updateLicenceCancelledDate(String scalerLicenceNo, LocalDate licenceCancelledDate) {
    ScalerCoreWriteRow current = queryCursorCall(buildSelectRecCall(SCALER_PKG, 1),
        cs -> cs.setString(2, scalerLicenceNo),
        rs -> rs.next()
            ? new ScalerCoreWriteRow(
                rs.getString("client_number"),
                getLongNullable(rs, "org_unit_no"),
                getLocalDateNullable(rs, COL_ISSUED_DATE),
                getLocalDateNullable(rs, COL_EXPIRY_DATE),
                rs.getString("oath_taken_ind"))
            : null);

    if (current == null) {
      return null;
    }

    final String userId = currentUserIdOrSystem();
    queryCursorCall(buildUpdateRecCall(SCALER_PKG, 9),
        cs -> ParameterBinder.afterReturn(cs)
            .string(scalerLicenceNo)          // in_scaler_licence_no
            .string(current.clientNumber())   // in_client_number (raw, unpadded)
            .longValue(current.orgUnitNo())   // in_org_unit_no
            .date(current.issuedDate())       // in_issued_date
            .date(current.expiryDate())       // in_expiry_date
            .string(current.oathTakenInd())   // in_oath_taken_ind
            .date(licenceCancelledDate)       // in_licence_cancelled_date
            .string(userId)                   // in_entry_userid (required by signature)
            .string(userId),                  // in_update_userid
        rs -> null);

    return getScaler(scalerLicenceNo);
  }

  /** Raw scaler columns needed to re-run {@code update_rec} without changing any other field. */
  private record ScalerCoreWriteRow(
      String clientNumber,
      Long orgUnitNo,
      LocalDate issuedDate,
      LocalDate expiryDate,
      String oathTakenInd) {}

  // -------------------------------------------------------------------------
  // PRIVATE HELPERS — assigned licence type
  // -------------------------------------------------------------------------

  public void insertAssignedLicType(String licNo, String typeCode) {
    final String userId = currentUserIdOrSystem();
    queryCursorCall(buildInsertRecCall(SCALER_ASSIGND_LIC_TYP_PKG, 4),
        cs -> ParameterBinder.afterReturn(cs)
            .string(licNo)
            .string(typeCode)
            .string(userId)   // in_entry_userid
            .string(userId),  // in_update_userid
        rs -> null);
  }

  private void createAssignedLicTypeIfAbsent(String licNo, String typeCode) {
    if (!assignedLicTypeExists(licNo, typeCode)) {
      insertAssignedLicType(licNo, typeCode);
    }
  }

  public void deleteAssignedLicTypeIfPresent(String licNo, String typeCode) {
    if (assignedLicTypeExists(licNo, typeCode)) {
      // delete_rec is a procedure ({ call ... }), so IN params start at index 1.
      executeVoidCall(buildDeleteRecCall(SCALER_ASSIGND_LIC_TYP_PKG, 2),
          cs -> ParameterBinder.fromStart(cs)
              .string(licNo)
              .string(typeCode));
    }
  }

  private boolean assignedLicTypeExists(String licNo, String typeCode) {
    // search_recs: (p_scaler_licence_no, p_scaler_licence_type_code, p_entry_userid, p_update_userid)
    Boolean exists = queryCursorCall(buildSearchRecsCall(SCALER_ASSIGND_LIC_TYP_PKG, 4),
        cs -> ParameterBinder.afterReturn(cs)
            .string(licNo)
            .string(typeCode)
            .nullString()   // p_entry_userid — not filtering
            .nullString(),  // p_update_userid — not filtering
        ResultSet::next);
    return Boolean.TRUE.equals(exists);
  }

  // -------------------------------------------------------------------------
  // PRIVATE HELPERS — ResultSet mappers
  // -------------------------------------------------------------------------

  /** Core {@code scs_scaler_pkg} row + audit columns, pending the licence-type/appointment/exam loads. */
  private record CoreScalerRow(
      String scalerLicenceNo,
      String clientNumber,
      Long orgUnitNo,
      LocalDate issuedDate,
      LocalDate expiryDate,
      YesNo oathTakenInd,
      LocalDate licenceCancelledDate,
      OffsetDateTime entryTimestamp,
      String entryUserid,
      OffsetDateTime updateTimestamp,
      String updateUserid,
      Long revisionCount) {}

  private CoreScalerRow mapCoreScalerRow(ResultSet rs) throws java.sql.SQLException {
    return new CoreScalerRow(
        rs.getString(COL_SCALER_LICENCE_NO),
        padClientNumber(rs.getString("client_number")),
        getLongNullable(rs, "org_unit_no"),
        getLocalDateNullable(rs, COL_ISSUED_DATE),
        getLocalDateNullable(rs, COL_EXPIRY_DATE),
        YesNo.fromCode(rs.getString("oath_taken_ind")),
        getLocalDateNullable(rs, "licence_cancelled_date"),
        getOffsetDateTimeNullable(rs, COL_ENTRY_TIMESTAMP),
        rs.getString(COL_ENTRY_USERID),
        getOffsetDateTimeNullable(rs, COL_UPDATE_TIMESTAMP),
        rs.getString(COL_UPDATE_USERID),
        getLongNullable(rs, COL_REVISION_COUNT));
  }

  private ScalerAppointmentRecord mapAppointmentRow(ResultSet rs) throws java.sql.SQLException {
    return new ScalerAppointmentRecord(
        getLongNullable(rs, "scaler_licence_attribute_id"),
        rs.getString(COL_SCALER_LICENCE_NO),
        rs.getString("scaler_appointment_type"),
        rs.getString("scale_grading_system_code"),
        getLongNullable(rs, "org_unit_no"),
        YesNo.fromCode(rs.getString("province_wide_ind")),
        getLocalDateNullable(rs, COL_ISSUED_DATE),
        getLocalDateNullable(rs, COL_EXPIRY_DATE),
        getLocalDateNullable(rs, "cancellation_date"),
        rs.getString("cancellation_reason_txt"),
        getOffsetDateTimeNullable(rs, COL_ENTRY_TIMESTAMP),
        rs.getString(COL_ENTRY_USERID),
        getOffsetDateTimeNullable(rs, COL_UPDATE_TIMESTAMP),
        rs.getString(COL_UPDATE_USERID),
        getLongNullable(rs, COL_REVISION_COUNT));
  }

  private ScalerExamRecord mapExamRow(ResultSet rs) throws java.sql.SQLException {
    return new ScalerExamRecord(
        rs.getString(COL_SCALER_LICENCE_NO),
        rs.getString("scaler_training_class_code"),
        rs.getString("scaler_training_type_id"),
        getLocalDateNullable(rs, "completion_date"),
        getOffsetDateTimeNullable(rs, COL_ENTRY_TIMESTAMP),
        rs.getString(COL_ENTRY_USERID),
        getOffsetDateTimeNullable(rs, COL_UPDATE_TIMESTAMP),
        rs.getString(COL_UPDATE_USERID),
        getLongNullable(rs, COL_REVISION_COUNT));
  }

  // -------------------------------------------------------------------------
  // PRIVATE HELPERS — summary mappers
  // -------------------------------------------------------------------------

  private ScalerSummaryCore mapScalerSummaryCoreRow(ResultSet rs) throws java.sql.SQLException {
    return new ScalerSummaryCore(
        rs.getString(COL_SCALER_LICENCE_NO),
        padClientNumber(rs.getString("client_number")),
        rs.getString("org_unit_name"),
        getLocalDateNullable(rs, COL_ISSUED_DATE),
        getLocalDateNullable(rs, COL_EXPIRY_DATE),
        getLocalDateNullable(rs, "licence_cancelled_date"),
        YesNo.fromCode(rs.getString("oath_taken_ind")));
  }

  private ScalerLicenceTypeEntry mapScalerSummaryLicenceTypeRow(ResultSet rs) throws java.sql.SQLException {
    return new ScalerLicenceTypeEntry(
        rs.getString("code"),
        rs.getString("description"));
  }

  private ScalerAddressRecord mapScalerAddressRow(ResultSet rs) throws java.sql.SQLException {
    return new ScalerAddressRecord(
        rs.getString(COL_SCALER_LICENCE_NO),
        rs.getString("company"),
        rs.getString("last_name"),
        rs.getString("first_name"),
        rs.getString("business_phone"),
        rs.getString("home_phone"),
        rs.getString("cell_phone"),
        rs.getString("fax_number"),
        rs.getString("email_address"),
        rs.getString("address1"),
        rs.getString("address2"),
        rs.getString("address3"),
        rs.getString("city"),
        rs.getString("province"),
        rs.getString("country"),
        rs.getString("postal_code"));
  }

  // -------------------------------------------------------------------------
  // SEARCH
  // -------------------------------------------------------------------------

  public ScalerTombstoneRecord getScalerTombstone(String scalerLicenceNo) {

    return queryCursorCall(buildSearchRecsCall("scs_scaler_tombstone_vw_pkg", 7),
        cs -> ParameterBinder.afterReturn(cs)
            .nullString()            // p_district_name
            .nullString()            // p_region_name
            .string(scalerLicenceNo) // p_scaler_license_no
            .nullString()            // p_client_name
            .nullString()            // p_legal_first_name
            .nullNumeric()           // p_primary_sort
            .nullNumeric(),          // p_secondary_sort
        rs -> {
          if (rs != null && rs.next()) {
            return new ScalerTombstoneRecord(
                rs.getString("scaler_license_no"),
                rs.getString("client_name"),
                rs.getString("legal_first_name"),
                rs.getString("region_name"),
                rs.getString("district_name"));
          }
          return null;
        });
  }
}
