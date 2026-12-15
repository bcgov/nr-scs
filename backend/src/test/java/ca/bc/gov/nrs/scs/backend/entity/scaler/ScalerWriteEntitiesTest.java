package ca.bc.gov.nrs.scs.backend.entity.scaler;

import static org.assertj.core.api.Assertions.assertThat;

import org.hibernate.generator.EventType;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** The Create Scaler write entities' composite keys (Hibernate compares them) and the trigger-key generator. */
class ScalerWriteEntitiesTest {

  private static ScalerAssignedLicTypeEntity.Key licTypeKey(String licence, String type) {
    var key = new ScalerAssignedLicTypeEntity.Key();
    ReflectionTestUtils.setField(key, "scalerLicenceNo", licence);
    ReflectionTestUtils.setField(key, "scalerLicenceTypeCode", type);
    return key;
  }

  private static ScalerTrainingEntity.Key trainingKey(String licence, String classCode, String type) {
    var key = new ScalerTrainingEntity.Key();
    ReflectionTestUtils.setField(key, "scalerLicenceNo", licence);
    ReflectionTestUtils.setField(key, "scalerTrainingClassCode", classCode);
    ReflectionTestUtils.setField(key, "scalerTrainingTypeId", type);
    return key;
  }

  @Test
  void assignedLicTypeKey_isEqualOnLicenceAndType() {
    assertThat(licTypeKey("123A", "SCS")).isEqualTo(licTypeKey("123A", "SCS"))
        .hasSameHashCodeAs(licTypeKey("123A", "SCS"))
        .isNotEqualTo(licTypeKey("124A", "SCS"))
        .isNotEqualTo(licTypeKey("123A", "WA"))
        .isNotEqualTo("123A");
  }

  @Test
  void trainingKey_isEqualOnLicenceClassAndType() {
    assertThat(trainingKey("123A", "EXAM", "2")).isEqualTo(trainingKey("123A", "EXAM", "2"))
        .hasSameHashCodeAs(trainingKey("123A", "EXAM", "2"))
        .isNotEqualTo(trainingKey("124A", "EXAM", "2"))
        .isNotEqualTo(trainingKey("123A", "UPGR", "2"))
        .isNotEqualTo(trainingKey("123A", "EXAM", "3"))
        .isNotEqualTo("123A");
  }

  @Test
  void triggerAssignedIdGenerator_leavesTheKeyOutOfTheInsert_andReadsItBack() {
    var generator = new TriggerAssignedIdGenerator();

    assertThat(generator.getEventTypes()).containsExactly(EventType.INSERT);
    assertThat(generator.generatedOnExecution()).isTrue();
    assertThat(generator.referenceColumnsInSql(null)).isFalse();
    assertThat(generator.writePropertyValue()).isFalse();
    assertThat(generator.getReferencedColumnValues(null)).isEmpty();
  }
}
