package ca.bc.gov.nrs.scs.backend.entity.scaler;

import static java.lang.annotation.ElementType.FIELD;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

import java.lang.annotation.Retention;
import java.lang.annotation.Target;
import org.hibernate.annotations.IdGeneratorType;

/** Marks an {@code @Id} whose value a database trigger assigns on insert ({@link TriggerAssignedIdGenerator}). */
@IdGeneratorType(TriggerAssignedIdGenerator.class)
@Retention(RUNTIME)
@Target(FIELD)
public @interface TriggerAssigned {}
