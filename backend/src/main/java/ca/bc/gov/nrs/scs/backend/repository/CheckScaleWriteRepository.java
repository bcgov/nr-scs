package ca.bc.gov.nrs.scs.backend.repository;

import static ca.bc.gov.nrs.scs.backend.security.SecurityContextUtils.currentUserIdOrSystem;

import ca.bc.gov.nrs.scs.backend.domain.checkscale.CheckScaleParams;
import ca.bc.gov.nrs.scs.backend.domain.checkscale.SummaryCheckScaleSpgRowCommand;
import ca.bc.gov.nrs.scs.backend.domain.shared.YesNo;
import ca.bc.gov.nrs.scs.backend.entity.CheckScaleEntity;
import ca.bc.gov.nrs.scs.backend.entity.CheckScaleSpgSummaryEntity;
import org.springframework.stereotype.Repository;

/**
 * The check scale's writes through JPA — a faithful port of {@code scs_check_scale_pkg} and
 * {@code scs_check_scale_spg_summry_pkg} {@code insert_rec} / {@code update_rec} / {@code delete_rec},
 * shared by the scaler's and the scale site's Check Scales and Summary Check Scales screens.
 *
 * <p><b>What the packages did.</b> {@code insert_rec} is a plain {@code INSERT} of its parameters,
 * {@code update_rec} a plain {@code UPDATE … SET <every column but entry_userid> WHERE check_scale_id = :id},
 * each then {@code RETURN select_rec(id)}; {@code scs_check_scale_pkg.delete_rec} deletes the check
 * scale's {@code CHECK_SCALE_SPG_SUMMARY} rows, then the {@code CHECK_SCALE} row; the SPG package's
 * {@code delete_rec} deletes one roll-up row by its key. No revision-count check, no row-count check, no
 * application error. The triggers ({@code SCS_CKSC_BR_IU_TRG}, {@code SCS_CSSM_BR_IU_TRG}) set the
 * timestamps and revision count and keep the user ids given; the check scale's assigns its id from
 * {@code check_scale_seq}. None of that is written here. Entry and update user are the signed-in user,
 * as the package calls were given them.
 */
@Repository
public class CheckScaleWriteRepository extends AbstractJpaWriteRepository {

  private static final String ID = "id";

  /** {@code scs_check_scale_pkg.insert_rec}; returns the id its trigger assigned. */
  public Long insertCheckScale(CheckScaleParams p) {
    return insert(CheckScaleEntity.builder()
        .checkScaleTypeCode(p.checkScaleTypeCode())
        .ckscType(p.ckscType())
        .partialInd(p.partialInd())
        .followedGoodPracticeInd(YesNo.toCode(p.followedGoodPractice()))
        .originalWithinStandardInd(YesNo.toCode(p.originalWithinStandard()))
        .originalScaleNetValue(p.originalScaleNetValue())
        .checkScaleNetValue(p.checkScaleNetValue())
        .chkScalerCommentTxt(p.commentTxt())
        .orgLogTallyDocNo(p.orgLogTallyDocNo())
        .orgLogTallyVer(p.orgLogTallyVer())
        .chkLogTallyDocNo(p.chkLogTallyDocNo())
        .chkLogTallyVer(p.chkLogTallyVer())
        .orgSampleLogTallyVer(p.orgSampleLogTallyVer())
        .orgSampleLogTallyDocNo(p.orgSampleLogTallyDocNo())
        .chkSampleLogTallyVer(p.chkSampleLogTallyVer())
        .chkSampleLogTallyDocNo(p.chkSampleLogTallyDocNo())
        .originalScalerLicenceNo(p.originalScalerLicenceNo())
        .checkScalerLicenceNo(p.checkScalerLicenceNo())
        .scaleSiteIdNmbr(p.scaleSiteIdNmbr())
        .timberMark(p.timberMark())
        .loadArrivalNumber(p.loadArrivalNumber())
        .weighSlipNumber(p.weighSlipNumber())
        .checkReplacesOriginalInd(YesNo.toCode(p.checkReplacesOriginal()))
        .population(p.population())
        .stratum(p.stratum())
        .samplingYear(p.samplingYear())
        .originalScaleDate(p.originalScaleDate())
        .originalScaleReturnNo(p.originalScaleReturnNo())
        .originalScaleTotalTops(p.originalScaleTotalTops())
        .originalScaleTotalButts(p.originalScaleTotalButts())
        .originalScaleTotalLength(p.originalScaleTotalLength())
        .chkScaleDate(p.chkScaleDate())
        .chkScaleReturnNo(p.chkScaleReturnNo())
        .chkScaleTotalTops(p.chkScaleTotalTops())
        .chkScaleTotalButts(p.chkScaleTotalButts())
        .chkScaleTotalLength(p.chkScaleTotalLength())
        .build(currentUserIdOrSystem()))
        .getCheckScaleId();
  }

  /**
   * {@code scs_check_scale_pkg.update_rec}: every column it took but the id (its key, rewritten unchanged)
   * and {@code entry_userid} (never written). Returns the rows updated.
   */
  public int updateCheckScale(Long checkScaleId, CheckScaleParams p) {
    return execute(entityManager().createQuery("""
            UPDATE CheckScaleEntity c
            SET c.checkScaleTypeCode = :checkScaleTypeCode,
                c.ckscType = :ckscType,
                c.partialInd = :partialInd,
                c.followedGoodPracticeInd = :followedGoodPracticeInd,
                c.originalWithinStandardInd = :originalWithinStandardInd,
                c.originalScaleNetValue = :originalScaleNetValue,
                c.checkScaleNetValue = :checkScaleNetValue,
                c.chkScalerCommentTxt = :chkScalerCommentTxt,
                c.orgLogTallyDocNo = :orgLogTallyDocNo,
                c.orgLogTallyVer = :orgLogTallyVer,
                c.chkLogTallyDocNo = :chkLogTallyDocNo,
                c.chkLogTallyVer = :chkLogTallyVer,
                c.orgSampleLogTallyVer = :orgSampleLogTallyVer,
                c.orgSampleLogTallyDocNo = :orgSampleLogTallyDocNo,
                c.chkSampleLogTallyVer = :chkSampleLogTallyVer,
                c.chkSampleLogTallyDocNo = :chkSampleLogTallyDocNo,
                c.originalScalerLicenceNo = :originalScalerLicenceNo,
                c.checkScalerLicenceNo = :checkScalerLicenceNo,
                c.scaleSiteIdNmbr = :scaleSiteIdNmbr,
                c.timberMark = :timberMark,
                c.loadArrivalNumber = :loadArrivalNumber,
                c.weighSlipNumber = :weighSlipNumber,
                c.checkReplacesOriginalInd = :checkReplacesOriginalInd,
                c.population = :population,
                c.stratum = :stratum,
                c.samplingYear = :samplingYear,
                c.originalScaleDate = :originalScaleDate,
                c.originalScaleReturnNo = :originalScaleReturnNo,
                c.originalScaleTotalTops = :originalScaleTotalTops,
                c.originalScaleTotalButts = :originalScaleTotalButts,
                c.originalScaleTotalLength = :originalScaleTotalLength,
                c.chkScaleDate = :chkScaleDate,
                c.chkScaleReturnNo = :chkScaleReturnNo,
                c.chkScaleTotalTops = :chkScaleTotalTops,
                c.chkScaleTotalButts = :chkScaleTotalButts,
                c.chkScaleTotalLength = :chkScaleTotalLength,
                c.updateUserid = :user
            WHERE c.checkScaleId = :id""")
        .setParameter("checkScaleTypeCode", p.checkScaleTypeCode())
        .setParameter("ckscType", p.ckscType())
        .setParameter("partialInd", p.partialInd())
        .setParameter("followedGoodPracticeInd", YesNo.toCode(p.followedGoodPractice()))
        .setParameter("originalWithinStandardInd", YesNo.toCode(p.originalWithinStandard()))
        .setParameter("originalScaleNetValue", p.originalScaleNetValue())
        .setParameter("checkScaleNetValue", p.checkScaleNetValue())
        .setParameter("chkScalerCommentTxt", p.commentTxt())
        .setParameter("orgLogTallyDocNo", p.orgLogTallyDocNo())
        .setParameter("orgLogTallyVer", p.orgLogTallyVer())
        .setParameter("chkLogTallyDocNo", p.chkLogTallyDocNo())
        .setParameter("chkLogTallyVer", p.chkLogTallyVer())
        .setParameter("orgSampleLogTallyVer", p.orgSampleLogTallyVer())
        .setParameter("orgSampleLogTallyDocNo", p.orgSampleLogTallyDocNo())
        .setParameter("chkSampleLogTallyVer", p.chkSampleLogTallyVer())
        .setParameter("chkSampleLogTallyDocNo", p.chkSampleLogTallyDocNo())
        .setParameter("originalScalerLicenceNo", p.originalScalerLicenceNo())
        .setParameter("checkScalerLicenceNo", p.checkScalerLicenceNo())
        .setParameter("scaleSiteIdNmbr", p.scaleSiteIdNmbr())
        .setParameter("timberMark", p.timberMark())
        .setParameter("loadArrivalNumber", p.loadArrivalNumber())
        .setParameter("weighSlipNumber", p.weighSlipNumber())
        .setParameter("checkReplacesOriginalInd", YesNo.toCode(p.checkReplacesOriginal()))
        .setParameter("population", p.population())
        .setParameter("stratum", p.stratum())
        .setParameter("samplingYear", p.samplingYear())
        .setParameter("originalScaleDate", p.originalScaleDate())
        .setParameter("originalScaleReturnNo", p.originalScaleReturnNo())
        .setParameter("originalScaleTotalTops", p.originalScaleTotalTops())
        .setParameter("originalScaleTotalButts", p.originalScaleTotalButts())
        .setParameter("originalScaleTotalLength", p.originalScaleTotalLength())
        .setParameter("chkScaleDate", p.chkScaleDate())
        .setParameter("chkScaleReturnNo", p.chkScaleReturnNo())
        .setParameter("chkScaleTotalTops", p.chkScaleTotalTops())
        .setParameter("chkScaleTotalButts", p.chkScaleTotalButts())
        .setParameter("chkScaleTotalLength", p.chkScaleTotalLength())
        .setParameter("user", currentUserIdOrSystem())
        .setParameter(ID, checkScaleId));
  }

  /**
   * {@code scs_check_scale_pkg.delete_rec}: the check scale's SPG summary rows, then the check scale, in
   * that order. Nothing to delete is not an error.
   */
  public void deleteCheckScale(Long checkScaleId) {
    execute(entityManager().createQuery(
            "DELETE FROM CheckScaleSpgSummaryEntity s WHERE s.checkScaleId = :id")
        .setParameter(ID, checkScaleId));
    execute(entityManager().createQuery("DELETE FROM CheckScaleEntity c WHERE c.checkScaleId = :id")
        .setParameter(ID, checkScaleId));
  }

  /** {@code scs_check_scale_spg_summry_pkg.insert_rec}: one roll-up row of the check scale. */
  public void insertSpgSummaryRow(Long checkScaleId, SummaryCheckScaleSpgRowCommand row) {
    insert(CheckScaleSpgSummaryEntity.forInsert(
        checkScaleId,
        row.speciesCode(),
        row.productCode(),
        row.gradeCode(),
        row.originalPieces(),
        row.originalNetVolume(),
        row.originalNetValue(),
        row.checkPieces(),
        row.checkNetVolume(),
        row.checkNetValue(),
        currentUserIdOrSystem()));
  }

  /** {@code scs_check_scale_spg_summry_pkg.delete_rec}: one roll-up row by its key; none is not an error. */
  public void deleteSpgSummaryRow(Long checkScaleId, String species, String product, String grade) {
    execute(entityManager().createQuery("""
            DELETE FROM CheckScaleSpgSummaryEntity s
            WHERE s.checkScaleId = :id AND s.scaleSpeciesCode = :species
              AND s.scaleProductCode = :product AND s.scaleGradeCode = :grade""")
        .setParameter(ID, checkScaleId)
        .setParameter("species", species)
        .setParameter("product", product)
        .setParameter("grade", grade));
  }
}
