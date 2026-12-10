package ca.bc.gov.nrs.scs.backend.repository;

import java.sql.Clob;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Rows for the embedded letters, from {@code SCS_CRYSTAL_REPORTS_PKG}: the procedures the legacy
 * report server's templates called from their {@code queryString}, now called here so the templates
 * carry no SQL.
 *
 * <p>Every procedure has the same shape, {@code PRC_x(P_RECORDSET IN OUT REPORT_TYPE, P_y IN
 * VARCHAR2)}, and only opens the cursor. A row comes back as a map keyed by its column label, which
 * is the template's {@code $F{...}} name: {@code NUMBER} as {@link java.math.BigDecimal},
 * {@code DATE} as {@link java.sql.Timestamp}, text as {@link String} (a {@code CLOB} read out to
 * one).
 */
@Repository
public class ReportDataRepository extends AbstractRepository {

  private static final String CRYSTAL_REPORTS_PKG = "SCS_CRYSTAL_REPORTS_PKG";

  /** A procedure name is spliced into the call, so only a plain package-procedure name is let in. */
  private static final Pattern PROCEDURE = Pattern.compile("PRC_[A-Z0-9_]+");

  /** Argument names are spliced in too (named notation), so only plain {@code P_...} names. */
  private static final Pattern ARGUMENT = Pattern.compile("P_[A-Z0-9_]+");

  public ReportDataRepository(JdbcTemplate jdbcTemplate) {
    super(jdbcTemplate);
  }

  /**
   * The rows of {@code SCS_CRYSTAL_REPORTS_PKG.<procedure>(cursor, argument)}.
   *
   * @param procedure the procedure, e.g. {@code PRC_REP003}
   * @param argument  its one input — the letter id or the signature block id, as the report server
   *                  was sent it ({@code ""} is {@code NULL} to Oracle)
   */
  public List<Map<String, Object>> rows(String procedure, String argument) {
    if (procedure == null || !PROCEDURE.matcher(procedure).matches()) {
      throw new IllegalArgumentException("Not a report procedure: " + procedure);
    }
    return queryCursorCall(
        buildProcedureCall(CRYSTAL_REPORTS_PKG, procedure, 2),
        cs -> cs.setString(2, argument),
        ReportDataRepository::toRows);
  }

  /**
   * The rows of {@code SCS_CRYSTAL_REPORTS_PKG.<procedure>(P_RECORDSET => cursor, P_x => ..., ...)},
   * in named notation, as the report server's templates called it: an argument the server did not
   * pass is left out here too, so the procedure's own default applies to it exactly as before.
   *
   * @param arguments the procedure's arguments by name, in call order, as the report server was sent
   *                  them ({@code ""} is {@code NULL} to Oracle)
   */
  public List<Map<String, Object>> rows(String procedure, Map<String, String> arguments) {
    if (procedure == null || !PROCEDURE.matcher(procedure).matches()) {
      throw new IllegalArgumentException("Not a report procedure: " + procedure);
    }
    List<Map.Entry<String, String>> named = new ArrayList<>(arguments.entrySet());
    StringBuilder call = new StringBuilder("{ call ").append(CRYSTAL_REPORTS_PKG).append('.')
        .append(procedure).append("(P_RECORDSET => ?");
    for (Map.Entry<String, String> argument : named) {
      if (!ARGUMENT.matcher(argument.getKey()).matches()) {
        throw new IllegalArgumentException("Not a procedure argument: " + argument.getKey());
      }
      call.append(", ").append(argument.getKey()).append(" => ?");
    }
    call.append(") }");
    return queryCursorCall(call.toString(), cs -> {
      for (int i = 0; i < named.size(); i++) {
        cs.setString(i + 2, named.get(i).getValue());
      }
    }, ReportDataRepository::toRows);
  }

  /**
   * The name of the org unit with this code, as the registers' header subreports read it
   * ({@code select org_unit_name from ORG_UNIT where ORG_UNIT_CODE = ?}): one row, or none when the
   * code is blank ("all districts") or unknown.
   */
  public List<Map<String, Object>> orgUnitName(String orgUnitCode) {
    if (orgUnitCode == null || orgUnitCode.isBlank()) {
      return List.of();
    }
    return getJdbcTemplate().query(
        "select org_unit_name from ORG_UNIT where ORG_UNIT_CODE = ?",
        (rs, i) -> Collections.<String, Object>singletonMap("ORG_UNIT_NAME", rs.getString(1)),
        orgUnitCode);
  }

  static List<Map<String, Object>> toRows(ResultSet rs) throws SQLException {
    List<Map<String, Object>> rows = new ArrayList<>();
    if (rs == null) {
      return rows;
    }
    ResultSetMetaData meta = rs.getMetaData();
    int columns = meta.getColumnCount();
    while (rs.next()) {
      Map<String, Object> row = new LinkedHashMap<>();
      for (int i = 1; i <= columns; i++) {
        row.put(meta.getColumnLabel(i).toUpperCase(), value(rs.getObject(i)));
      }
      rows.add(row);
    }
    return rows;
  }

  private static Object value(Object value) throws SQLException {
    if (value instanceof Clob clob) {
      return clob.getSubString(1, (int) clob.length());
    }
    if (value instanceof java.sql.Date date) {
      return new java.sql.Timestamp(date.getTime());
    }
    return value;
  }
}
