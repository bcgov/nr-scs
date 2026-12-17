package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.padClientNumber;
import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.trimToNull;

import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import ca.bc.gov.nrs.scs.backend.domain.scaler.Scaler;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerAddressRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceStatus;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceType;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceTypeEntry;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerSummaryCore;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerTombstoneRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerUpdateCommand;
@Repository
public class ScalerRepository extends AbstractRepository {


  private static final String SCALER_VW_PKG = "scs_scaler_vw_pkg";
  private static final String COL_SCALER_LICENCE_NO = "scaler_licence_no";


  /** The Summary tab's reads, through JPA ({@link ScalerReadRepository}); the methods below delegate. */
  private final ScalerReadRepository readRepository;

  /** The Summary tab's writes, through JPA ({@link ScalerWriteRepository}); the methods below delegate. */
  private final ScalerWriteRepository writeRepository;

  public ScalerRepository(
      JdbcTemplate jdbcTemplate,
      ScalerReadRepository readRepository,
      ScalerWriteRepository writeRepository) {
    super(jdbcTemplate);
    this.readRepository = readRepository;
    this.writeRepository = writeRepository;
  }

  public Scaler getScaler(String scalerLicenceNo) {
    return readRepository.getScaler(scalerLicenceNo);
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
    return readRepository.getScalerSummaryCore(scalerLicenceNo);
  }

  public List<ScalerLicenceTypeEntry> getScalerSummaryLicenceTypes(String scalerLicenceNo) {
    return readRepository.getScalerSummaryLicenceTypes(scalerLicenceNo);
  }

  public ScalerLicenceStatus getScalerSummaryStatus(String scalerLicenceNo) {
    return readRepository.getScalerSummaryStatus(scalerLicenceNo);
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
    return readRepository.getScalerAddress(scalerLicenceNo);
  }

  // -------------------------------------------------------------------------
  // UPDATE  — scs_scaler_pkg + scs_scaler_assignd_lic_typ_pkg, ported to JPA
  //           (ScalerWriteRepository); appointment/exam additions orchestrated by ScalerService
  // -------------------------------------------------------------------------

  /**
   * Updates the core scaler row and reconciles assigned licence types.
   * {@code persistedLicenceCancelledDate} is bound instead of anything from the command — the
   * cancel date is read-only via the general update (owned by {@link #updateLicenceCancelledDate}).
   */
  public void updateScaler(ScalerUpdateCommand cmd, LocalDate persistedLicenceCancelledDate) {
    writeRepository.updateScaler(cmd, persistedLicenceCancelledDate);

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
   * the full scaler and re-runs {@code scs_scaler_pkg.update_rec} with its other columns as stored
   * ({@link ScalerWriteRepository#updateLicenceCancelledDate}). Returns {@code null} if the scaler is
   * absent.
   */
  public Scaler updateLicenceCancelledDate(String scalerLicenceNo, LocalDate licenceCancelledDate) {
    if (writeRepository.updateLicenceCancelledDate(scalerLicenceNo, licenceCancelledDate) == 0) {
      return null;
    }
    return getScaler(scalerLicenceNo);
  }

  // -------------------------------------------------------------------------
  // PRIVATE HELPERS — assigned licence type
  // -------------------------------------------------------------------------

  public void insertAssignedLicType(String licNo, String typeCode) {
    writeRepository.insertAssignedLicType(licNo, typeCode);
  }

  private void createAssignedLicTypeIfAbsent(String licNo, String typeCode) {
    if (!writeRepository.assignedLicTypeExists(licNo, typeCode)) {
      insertAssignedLicType(licNo, typeCode);
    }
  }

  public void deleteAssignedLicTypeIfPresent(String licNo, String typeCode) {
    if (writeRepository.assignedLicTypeExists(licNo, typeCode)) {
      writeRepository.deleteAssignedLicType(licNo, typeCode);
    }
  }

  // -------------------------------------------------------------------------
  // PRIVATE HELPERS — ResultSet mappers
  // -------------------------------------------------------------------------

  /** Core {@code scs_scaler_pkg} row + audit columns, pending the licence-type/appointment/exam loads. */

  // -------------------------------------------------------------------------
  // PRIVATE HELPERS — summary mappers
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // SEARCH
  // -------------------------------------------------------------------------

  public ScalerTombstoneRecord getScalerTombstone(String scalerLicenceNo) {
    return readRepository.getScalerTombstone(scalerLicenceNo);
  }
}
