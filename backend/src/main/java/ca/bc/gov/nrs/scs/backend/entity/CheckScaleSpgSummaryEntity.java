package ca.bc.gov.nrs.scs.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

/**
 * A {@code CHECK_SCALE_SPG_SUMMARY} row (a summary check scale's species / product / grade roll-up), for
 * inserting one — the JPA port of {@code scs_check_scale_spg_summry_pkg.insert_rec}: every column it
 * inserted. The trigger {@code SCS_CSSM_BR_IU_TRG} sets the timestamps and revision count, so they are not
 * mapped. {@code delete_rec} is a JPQL bulk {@code DELETE} on the key ({@code CheckScaleWriteRepository}).
 */
@Entity
@Table(name = "CHECK_SCALE_SPG_SUMMARY")
@IdClass(CheckScaleSpgSummaryEntity.Key.class)
public class CheckScaleSpgSummaryEntity {

  @Id
  @Column(name = "CHECK_SCALE_ID")
  private Long checkScaleId;

  @Id
  @Column(name = "SCALE_SPECIES_CODE", length = 4)
  private String scaleSpeciesCode;

  @Id
  @Column(name = "SCALE_PRODUCT_CODE", length = 4)
  private String scaleProductCode;

  @Id
  @Column(name = "SCALE_GRADE_CODE", length = 4)
  private String scaleGradeCode;

  @Column(name = "ORIGINAL_SCALE_PIECE_CNT")
  private Integer originalScalePieceCnt;

  @Column(name = "ORIGINAL_SCALE_NET_VOLUME")
  private Double originalScaleNetVolume;

  @Column(name = "ORIGINAL_SCALE_NET_VALUE")
  private Double originalScaleNetValue;

  @Column(name = "CHECK_SCALE_PIECE_CNT")
  private Integer checkScalePieceCnt;

  @Column(name = "CHECK_SCALE_NET_VOLUME")
  private Double checkScaleNetVolume;

  @Column(name = "CHECK_SCALE_NET_VALUE")
  private Double checkScaleNetValue;

  @Column(name = "ENTRY_USERID", updatable = false)
  private String entryUserid;

  @Column(name = "UPDATE_USERID")
  private String updateUserid;

  protected CheckScaleSpgSummaryEntity() {
    // JPA
  }

  @SuppressWarnings("java:S107") // one argument per column the package took
  public static CheckScaleSpgSummaryEntity forInsert(
      Long checkScaleId,
      String speciesCode,
      String productCode,
      String gradeCode,
      Integer originalPieces,
      Double originalNetVolume,
      Double originalNetValue,
      Integer checkPieces,
      Double checkNetVolume,
      Double checkNetValue,
      String userId) {
    CheckScaleSpgSummaryEntity entity = new CheckScaleSpgSummaryEntity();
    entity.checkScaleId = checkScaleId;
    entity.scaleSpeciesCode = speciesCode;
    entity.scaleProductCode = productCode;
    entity.scaleGradeCode = gradeCode;
    entity.originalScalePieceCnt = originalPieces;
    entity.originalScaleNetVolume = originalNetVolume;
    entity.originalScaleNetValue = originalNetValue;
    entity.checkScalePieceCnt = checkPieces;
    entity.checkScaleNetVolume = checkNetVolume;
    entity.checkScaleNetValue = checkNetValue;
    entity.entryUserid = userId;
    entity.updateUserid = userId;
    return entity;
  }

  /** The primary key: check scale, species, product and grade. */
  public static class Key implements Serializable {
    private Long checkScaleId;
    private String scaleSpeciesCode;
    private String scaleProductCode;
    private String scaleGradeCode;

    public Key() {
      // JPA
    }

    @Override
    public boolean equals(Object other) {
      return other instanceof Key key
          && Objects.equals(checkScaleId, key.checkScaleId)
          && Objects.equals(scaleSpeciesCode, key.scaleSpeciesCode)
          && Objects.equals(scaleProductCode, key.scaleProductCode)
          && Objects.equals(scaleGradeCode, key.scaleGradeCode);
    }

    @Override
    public int hashCode() {
      return Objects.hash(checkScaleId, scaleSpeciesCode, scaleProductCode, scaleGradeCode);
    }
  }
}
