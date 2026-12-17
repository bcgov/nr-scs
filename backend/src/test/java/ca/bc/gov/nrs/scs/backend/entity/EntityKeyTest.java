package ca.bc.gov.nrs.scs.backend.entity;

import static org.assertj.core.api.Assertions.assertThat;

import ca.bc.gov.nrs.scs.backend.entity.scaler.AuthorizedForestProductEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScaleJobFunctionEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerAuthorizationConditionEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerAuthorizedSiteEntity;
import ca.bc.gov.nrs.scs.backend.entity.scaler.ScalerTrainingEntity;
import java.io.Serializable;
import java.lang.reflect.Field;
import java.time.LocalDate;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * The composite keys ({@code @IdClass}) Hibernate compares and hashes rows by: two keys are equal exactly
 * when every key column is, and a key equals nothing of another type. Each key is filled reflectively, as
 * Hibernate fills it, so a key column added later is covered too.
 */
class EntityKeyTest {

  static Stream<Class<? extends Serializable>> keys() {
    return Stream.of(
        ScalerLicenceTypeViewEntity.Key.class,
        CheckScaleSpgSummaryEntity.Key.class,
        ScalerAuthorizedSiteEntity.Key.class,
        ScalerAuthorizationConditionEntity.Key.class,
        AuthorizedForestProductEntity.Key.class,
        ScaleJobFunctionEntity.Key.class,
        ScalerTrainingEntity.Key.class);
  }

  @ParameterizedTest
  @MethodSource("keys")
  void equalWhenEveryColumnIsEqual(Class<? extends Serializable> type) throws Exception {
    Object a = filled(type, 1);
    Object b = filled(type, 1);

    assertThat(a).isEqualTo(b).hasSameHashCodeAs(b);
    assertThat(type.getDeclaredConstructor().newInstance()).isEqualTo(type.getDeclaredConstructor().newInstance());
  }

  @ParameterizedTest
  @MethodSource("keys")
  void differentWhenAnyColumnDiffers(Class<? extends Serializable> type) throws Exception {
    Object base = filled(type, 1);
    for (Field field : keyFields(type)) {
      Object changed = filled(type, 1);
      field.set(changed, sample(field.getType(), 2));
      assertThat(changed).as(field.getName()).isNotEqualTo(base);
    }
    assertThat(base).isNotEqualTo("not a key").isNotEqualTo(null);
  }

  private static Object filled(Class<?> type, int seed) throws Exception {
    Object key = type.getDeclaredConstructor().newInstance();
    for (Field field : keyFields(type)) {
      field.set(key, sample(field.getType(), seed));
    }
    return key;
  }

  private static Field[] keyFields(Class<?> type) {
    Field[] fields = Stream.of(type.getDeclaredFields())
        .filter(field -> !java.lang.reflect.Modifier.isStatic(field.getModifiers()))
        .toArray(Field[]::new);
    for (Field field : fields) {
      field.setAccessible(true);
    }
    return fields;
  }

  private static Object sample(Class<?> type, int seed) {
    if (type == Long.class) {
      return (long) seed;
    }
    if (type == Integer.class) {
      return seed;
    }
    if (type == LocalDate.class) {
      return LocalDate.of(2026, 1, seed);
    }
    if (type == String.class) {
      return "V" + seed;
    }
    throw new IllegalArgumentException("No sample for key column type " + type);
  }
}
