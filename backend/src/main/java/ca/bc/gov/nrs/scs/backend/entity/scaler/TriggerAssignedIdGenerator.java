package ca.bc.gov.nrs.scs.backend.entity.scaler;

import java.util.EnumSet;
import org.hibernate.dialect.Dialect;
import org.hibernate.generator.EventType;
import org.hibernate.generator.EventTypeSets;
import org.hibernate.generator.OnExecutionGenerator;

/**
 * An identifier the database assigns in a {@code BEFORE INSERT} row trigger: the column is left out of
 * the INSERT and its value is read back after it (on Oracle, {@code INSERT … RETURNING}, which sees the
 * value the trigger set). Used where SCS's triggers own the key — {@code SCS_SCLR_BR_IU_TRG} numbers a
 * scaler's licence, {@code SCS_SLAT_BR_IU_TRG} takes an appointment's id from its sequence — so Java
 * never computes it, exactly as the package inserts passed {@code NULL} and read the key back.
 */
public class TriggerAssignedIdGenerator implements OnExecutionGenerator {

  @Override
  public EnumSet<EventType> getEventTypes() {
    return EventTypeSets.INSERT_ONLY;
  }

  /** The column is not written: the trigger sets it. */
  @Override
  public boolean referenceColumnsInSql(Dialect dialect) {
    return false;
  }

  @Override
  public boolean writePropertyValue() {
    return false;
  }

  /** Nothing is referenced in the SQL ({@link #referenceColumnsInSql} is false), so there are no values. */
  @Override
  public String[] getReferencedColumnValues(Dialect dialect) {
    return new String[0];
  }
}
