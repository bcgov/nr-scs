package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.padClientNumber;

import ca.bc.gov.nrs.scs.backend.domain.appointment.ScalerAppointmentRecord;
import ca.bc.gov.nrs.scs.backend.domain.examupgrade.ScalerExamRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.Scaler;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerAddressRecord;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceStatus;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceType;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerLicenceTypeEntry;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerSummaryCore;
import ca.bc.gov.nrs.scs.backend.domain.scaler.ScalerTombstoneRecord;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import jakarta.persistence.Tuple;
import jakarta.persistence.TypedQuery;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Repository;

/**
 * The scaler record's Summary tab reads, through JPA — a faithful port of the package calls they replace:
 * the record header ({@code scs_scaler_tombstone_vw_pkg}), the Summary display ({@code scs_scaler_vw_pkg},
 * {@code scs_slct_slcd_lov_vw_pkg}, {@code scs_scaler_license_stts_vw_pkg},
 * {@code scs_scaler_address_vw_pkg}) and the edit form's load ({@code scs_scaler_pkg.select_rec} and the
 * {@code search_recs} of {@code scs_scaler_assignd_lic_typ_pkg}, {@code scs_scaler_licence_attribt_pkg} and
 * {@code scs_scaler_training_pkg}).
 *
 * <h2>What "faithful" holds to</h2>
 * <ul>
 *   <li><b>The same source.</b> Each view-backed read queries the same view (granted to
 *       {@code FSA_SCS_READ_WRITE_ROLE}), so whatever the view works out — the licence status against
 *       {@code SYSDATE}, the address's company-or-person split — stays in Oracle. The edit-form reads
 *       query the same four tables.</li>
 *   <li><b>The same match.</b> Every {@code search_recs} filters
 *       {@code ((p IS NULL AND col IS NULL) OR col LIKE NVL(p, col))}: a null criterion filters nothing,
 *       and a given one is a {@code LIKE}, not an equality, so wildcards in it work as they did. Each
 *       method builds that predicate only when the licence is given. {@code select_rec} matches on
 *       {@code =}, and so does its port.</li>
 *   <li><b>The same order, and the same row.</b> Each query sorts as the call's sort codes did (none where
 *       the call passed none), and a caller that took the cursor's first row takes the first row here.</li>
 *   <li><b>The same values.</b> Rows map as the JDBC mappers mapped them: client numbers padded, Y/N
 *       indicators decoded, timestamps read in the JVM's zone and labelled UTC.</li>
 * </ul>
 *
 * <p><b>Projections, never managed entities.</b> Every query selects columns into a {@link Tuple}, so
 * nothing joins the persistence context. The writes are JPA bulk statements
 * ({@link ScalerWriteRepository}) or package calls over JDBC in the same transaction, and a managed entity
 * read before such a write would be handed back unchanged after it; a projection always reads the row
 * as it now is.
 */
@Repository
public class ScalerReadRepository extends AbstractJpaReadRepository {

  private static final Logger LOGGER = LoggerFactory.getLogger(ScalerReadRepository.class);

  private static final String LICENCE = "licence";

  // -------------------------------------------------------------------------------- record header

  /**
   * {@code scs_scaler_tombstone_vw_pkg.search_recs} with only the licence given and no sort: the first
   * row of {@code SCS_SCALER_TOMBSTONE_VW} whose licence matches, in the view's own order.
   */
  public ScalerTombstoneRecord getScalerTombstone(String scalerLicenceNo) {
    return first(licenceQuery("""
        SELECT v.scalerLicenseNo AS licence, v.clientName AS clientName,
               v.legalFirstName AS legalFirstName, v.regionName AS regionName,
               v.districtName AS districtName
        FROM ScalerTombstoneViewEntity v""", "v.scalerLicenseNo", "", scalerLicenceNo))
        .map(t -> new ScalerTombstoneRecord(
            t.get(LICENCE, String.class),
            t.get("clientName", String.class),
            t.get("legalFirstName", String.class),
            t.get("regionName", String.class),
            t.get("districtName", String.class)))
        .orElse(null);
  }

  // ------------------------------------------------------------------------------- Summary display

  /**
   * {@code scs_scaler_vw_pkg.search_recs} with only the licence given, sorted by its codes 1 then 2
   * (licence, client number): the first matching row of {@code SCS_SCALER_VW}.
   */
  public ScalerSummaryCore getScalerSummaryCore(String scalerLicenceNo) {
    return first(licenceQuery("""
        SELECT v.scalerLicenceNo AS licence, v.clientNumber AS clientNumber,
               v.orgUnitName AS orgUnitName, v.issuedDate AS issuedDate,
               v.expiryDate AS expiryDate, v.licenceCancelledDate AS licenceCancelledDate,
               v.oathTakenInd AS oathTakenInd
        FROM ScalerViewEntity v""", "v.scalerLicenceNo",
        " ORDER BY v.scalerLicenceNo, v.clientNumber", scalerLicenceNo))
        .map(t -> new ScalerSummaryCore(
            t.get(LICENCE, String.class),
            padClientNumber(t.get("clientNumber", String.class)),
            t.get("orgUnitName", String.class),
            t.get("issuedDate", LocalDate.class),
            t.get("expiryDate", LocalDate.class),
            t.get("licenceCancelledDate", LocalDate.class),
            YesNo.fromCode(t.get("oathTakenInd", String.class))))
        .orElse(null);
  }

  /**
   * {@code scs_slct_slcd_lov_vw_pkg.search_recs} with only the licence given: every matching row of
   * {@code SCS_SLCT_SLCD_LOV_VW}, ordered by description, as the package orders them.
   */
  public List<ScalerLicenceTypeEntry> getScalerSummaryLicenceTypes(String scalerLicenceNo) {
    return licenceQuery("""
        SELECT v.code AS code, v.description AS description
        FROM ScalerLicenceTypeViewEntity v""", "v.scalerLicenceNo", " ORDER BY v.description",
        scalerLicenceNo)
        .getResultList()
        .stream()
        .map(t -> new ScalerLicenceTypeEntry(t.get("code", String.class), t.get("description", String.class)))
        .toList();
  }

  /**
   * {@code scs_scaler_license_stts_vw_pkg.search_recs} with only the licence given and no sort: the
   * first matching row of {@code SCS_SCALER_LICENSE_STATUS_VW}. A status outside
   * {@link ScalerLicenceStatus} is dropped and logged, as before.
   */
  public ScalerLicenceStatus getScalerSummaryStatus(String scalerLicenceNo) {
    return first(licenceQuery("""
        SELECT v.scalerLicenseStatus AS status FROM ScalerLicenceStatusViewEntity v""",
        "v.scalerLicenceNo", "", scalerLicenceNo))
        .map(t -> {
          String raw = t.get("status", String.class);
          ScalerLicenceStatus status = ScalerLicenceStatus.fromCode(raw);
          if (status == null && raw != null && !raw.isBlank()) {
            // The view emitted a status outside ScalerLicenceStatus — it's dropped from the wire.
            // If this fires, add the new value to the enum (see the enum's Javadoc).
            LOGGER.warn("Unmapped scaler licence status '{}' for licence {} — omitted from the summary.",
                raw, scalerLicenceNo);
          }
          return status;
        })
        .orElse(null);
  }

  /**
   * {@code scs_scaler_address_vw_pkg.search_recs} with only the licence given, sorted by its codes 1 then
   * 2 (licence, company): the first matching row of {@code SCS_SCALER_ADDRESS_VW}.
   */
  public ScalerAddressRecord getScalerAddress(String scalerLicenceNo) {
    return first(licenceQuery("""
        SELECT v.scalerLicenceNo AS licence, v.company AS company, v.lastName AS lastName,
               v.firstName AS firstName, v.businessPhone AS businessPhone, v.homePhone AS homePhone,
               v.cellPhone AS cellPhone, v.faxNumber AS faxNumber, v.emailAddress AS emailAddress,
               v.address1 AS address1, v.address2 AS address2, v.address3 AS address3, v.city AS city,
               v.province AS province, v.country AS country, v.postalCode AS postalCode
        FROM ScalerAddressViewEntity v""", "v.scalerLicenceNo",
        " ORDER BY v.scalerLicenceNo, v.company", scalerLicenceNo))
        .map(t -> new ScalerAddressRecord(
            t.get(LICENCE, String.class),
            t.get("company", String.class),
            t.get("lastName", String.class),
            t.get("firstName", String.class),
            t.get("businessPhone", String.class),
            t.get("homePhone", String.class),
            t.get("cellPhone", String.class),
            t.get("faxNumber", String.class),
            t.get("emailAddress", String.class),
            t.get("address1", String.class),
            t.get("address2", String.class),
            t.get("address3", String.class),
            t.get("city", String.class),
            t.get("province", String.class),
            t.get("country", String.class),
            t.get("postalCode", String.class)))
        .orElse(null);
  }

  // ------------------------------------------------------------------------------ the edit form's load

  /**
   * The scaler as the edit form loads it, in the four steps the package calls took:
   * <ol>
   *   <li>{@code scs_scaler_pkg.select_rec}: the {@code SCALER} row whose licence {@code =} the one given
   *       (an exact match, unlike the {@code search_recs} below); none, and there is no scaler;</li>
   *   <li>{@code scs_scaler_assignd_lic_typ_pkg.search_recs}: the licence types it holds, in no order (the
   *       package has none), dropping a code outside {@link ScalerLicenceType};</li>
   *   <li>{@code scs_scaler_licence_attribt_pkg.search_recs}: its first appointment, the package ordering
   *       by expiry date descending — Oracle's {@code DESC}, which puts no expiry first;</li>
   *   <li>{@code scs_scaler_training_pkg.search_recs}: its first exam, read only when there is no
   *       appointment (legacy: the appointment wins), in no order (the package has none).</li>
   * </ol>
   */
  public Scaler getScaler(String scalerLicenceNo) {
    if (scalerLicenceNo == null) {
      return null; // select_rec's "= NULL" matches no row
    }
    Optional<Tuple> core = first(query("""
        SELECT s.scalerLicenceNo AS licence, s.clientNumber AS clientNumber, s.orgUnitNo AS orgUnitNo,
               s.issuedDate AS issuedDate, s.expiryDate AS expiryDate, s.oathTakenInd AS oathTakenInd,
               s.licenceCancelledDate AS licenceCancelledDate, s.entryTimestamp AS entryTimestamp,
               s.entryUserid AS entryUserid, s.updateTimestamp AS updateTimestamp,
               s.updateUserid AS updateUserid, s.revisionCount AS revisionCount
        FROM ScalerEntity s""", new Where().eq("s.scalerLicenceNo", LICENCE, scalerLicenceNo), ""));
    if (core.isEmpty()) {
      return null;
    }
    Tuple scaler = core.get();

    List<ScalerLicenceType> licenceTypes = licenceQuery("""
        SELECT t.scalerLicenceTypeCode AS code FROM ScalerAssignedLicTypeEntity t""",
        "t.scalerLicenceNo", "", scalerLicenceNo)
        .getResultList()
        .stream()
        .map(t -> ScalerLicenceType.fromCode(t.get("code", String.class)))
        .filter(Objects::nonNull)
        .toList();

    ScalerAppointmentRecord appointment = first(licenceQuery(ScalerAppointmentReadRepository.SELECT,
        "a.scalerLicenceNo", ScalerAppointmentReadRepository.ORDER_BY, scalerLicenceNo))
        .map(ScalerAppointmentReadRepository::map)
        .orElse(null);

    ScalerExamRecord exam = appointment != null ? null : first(licenceQuery(ScalerExamReadRepository.SELECT,
        "t.scalerLicenceNo", "", scalerLicenceNo))
        .map(ScalerExamReadRepository::map)
        .orElse(null);

    return new Scaler(
        scaler.get(LICENCE, String.class),
        padClientNumber(scaler.get("clientNumber", String.class)),
        scaler.get("orgUnitNo", Long.class),
        scaler.get("issuedDate", LocalDate.class),
        scaler.get("expiryDate", LocalDate.class),
        YesNo.fromCode(scaler.get("oathTakenInd", String.class)),
        scaler.get("licenceCancelledDate", LocalDate.class),
        licenceTypes,
        appointment,
        exam,
        utc(scaler.get("entryTimestamp", LocalDateTime.class)),
        scaler.get("entryUserid", String.class),
        utc(scaler.get("updateTimestamp", LocalDateTime.class)),
        scaler.get("updateUserid", String.class),
        scaler.get("revisionCount", Long.class));
  }

  // ------------------------------------------------------------------------------------- helpers

  /**
   * {@code select} with the packages' licence criterion — {@code AND <column> LIKE :licence} when the
   * licence is given, nothing when it is not (the package's {@code col LIKE NVL(p, col)} then matches
   * every row) — then {@code orderBy}.
   */
  private TypedQuery<Tuple> licenceQuery(
      String select, String licenceColumn, String orderBy, String scalerLicenceNo) {
    return query(select, new Where().like(licenceColumn, LICENCE, scalerLicenceNo), orderBy);
  }
}
