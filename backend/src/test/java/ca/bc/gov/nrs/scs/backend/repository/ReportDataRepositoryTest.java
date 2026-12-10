package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.sql.CallableStatement;
import java.sql.Clob;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import oracle.jdbc.OracleTypes;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.CallableStatementCallback;
import org.springframework.jdbc.core.CallableStatementCreator;
import org.springframework.jdbc.core.JdbcTemplate;

@DisplayName("ReportDataRepository")
class ReportDataRepositoryTest {

  @Test
  @DisplayName("maps each row to a map keyed by column label, with JDBC types the templates expect")
  void mapsRows() throws Exception {
    ResultSet rs = mock(ResultSet.class);
    ResultSetMetaData meta = mock(ResultSetMetaData.class);
    Clob clob = mock(Clob.class);
    when(clob.length()).thenReturn(4L);
    when(clob.getSubString(1, 4)).thenReturn("long");
    when(rs.getMetaData()).thenReturn(meta);
    when(meta.getColumnCount()).thenReturn(5);
    when(meta.getColumnLabel(1)).thenReturn("SCALER_AUTHORIZATION_ID");
    when(meta.getColumnLabel(2)).thenReturn("scaler_name");
    when(meta.getColumnLabel(3)).thenReturn("AUTHORIZATION_EFFECTIVE_DATE");
    when(meta.getColumnLabel(4)).thenReturn("SCALE_AUTH_CONDITION_DESC");
    when(meta.getColumnLabel(5)).thenReturn("ADDRESS_2");
    when(rs.next()).thenReturn(true, false);
    Timestamp effective = Timestamp.valueOf("2026-03-02 00:00:00");
    when(rs.getObject(1)).thenReturn(new BigDecimal("149815"));
    when(rs.getObject(2)).thenReturn("Pat Example");
    when(rs.getObject(3)).thenReturn(new java.sql.Date(effective.getTime()));
    when(rs.getObject(4)).thenReturn(clob);
    when(rs.getObject(5)).thenReturn(null);

    List<Map<String, Object>> rows = ReportDataRepository.toRows(rs);

    assertThat(rows).hasSize(1);
    Map<String, Object> row = rows.get(0);
    assertThat(row).containsEntry("SCALER_AUTHORIZATION_ID", new BigDecimal("149815"))
        .containsEntry("SCALER_NAME", "Pat Example")
        .containsEntry("AUTHORIZATION_EFFECTIVE_DATE", effective)
        .containsEntry("SCALE_AUTH_CONDITION_DESC", "long")
        .containsEntry("ADDRESS_2", null);
    assertThat(row.keySet()).containsExactly("SCALER_AUTHORIZATION_ID", "SCALER_NAME",
        "AUTHORIZATION_EFFECTIVE_DATE", "SCALE_AUTH_CONDITION_DESC", "ADDRESS_2");
  }

  @Test
  @DisplayName("no cursor is no rows")
  void nullCursor() throws Exception {
    assertThat(ReportDataRepository.toRows(null)).isEmpty();
  }

  @Test
  @DisplayName("calls the package procedure with the cursor first and the argument second")
  @SuppressWarnings("unchecked")
  void callsProcedure() throws Exception {
    JdbcTemplate jdbc = mock(JdbcTemplate.class);
    Connection connection = mock(Connection.class);
    CallableStatement cs = mock(CallableStatement.class);
    ResultSet rs = mock(ResultSet.class);
    ResultSetMetaData meta = mock(ResultSetMetaData.class);
    when(connection.prepareCall("{ call SCS_CRYSTAL_REPORTS_PKG.PRC_REP003(?, ?) }")).thenReturn(cs);
    when(cs.getObject(1)).thenReturn(rs);
    when(rs.getMetaData()).thenReturn(meta);
    when(jdbc.execute(any(CallableStatementCreator.class), any(CallableStatementCallback.class)))
        .thenAnswer(invocation -> {
          CallableStatement created =
              ((CallableStatementCreator) invocation.getArgument(0)).createCallableStatement(connection);
          return ((CallableStatementCallback<Object>) invocation.getArgument(1)).doInCallableStatement(created);
        });

    List<Map<String, Object>> rows = new ReportDataRepository(jdbc).rows("PRC_REP003", "149815");

    assertThat(rows).isEmpty();
    verify(cs).registerOutParameter(1, OracleTypes.CURSOR);
    verify(cs).setString(2, "149815");
    verify(cs).execute();
  }

  @Test
  @DisplayName("calls in named notation with only the arguments given, in order")
  @SuppressWarnings("unchecked")
  void callsWithNamedArguments() throws Exception {
    JdbcTemplate jdbc = mock(JdbcTemplate.class);
    Connection connection = mock(Connection.class);
    CallableStatement cs = mock(CallableStatement.class);
    String sql = "{ call SCS_CRYSTAL_REPORTS_PKG.PRC_REP005_SUB(P_RECORDSET => ?, P_SCALER_LICENCE_NO => ?, "
        + "P_SITE_AUTH_STATUS => ?) }";
    when(connection.prepareCall(sql)).thenReturn(cs);
    when(jdbc.execute(any(CallableStatementCreator.class), any(CallableStatementCallback.class)))
        .thenAnswer(invocation -> {
          CallableStatement created =
              ((CallableStatementCreator) invocation.getArgument(0)).createCallableStatement(connection);
          return ((CallableStatementCallback<Object>) invocation.getArgument(1)).doInCallableStatement(created);
        });
    Map<String, String> arguments = new java.util.LinkedHashMap<>();
    arguments.put("P_SCALER_LICENCE_NO", "929E");
    arguments.put("P_SITE_AUTH_STATUS", "");

    assertThat(new ReportDataRepository(jdbc).rows("PRC_REP005_SUB", arguments)).isEmpty();

    verify(cs).registerOutParameter(1, OracleTypes.CURSOR);
    verify(cs).setString(2, "929E");
    verify(cs).setString(3, "");
  }

  @Test
  @DisplayName("refuses an argument name that is not a plain P_ name")
  void refusesOtherArgumentNames() {
    JdbcTemplate jdbc = mock(JdbcTemplate.class);
    ReportDataRepository repository = new ReportDataRepository(jdbc);
    Map<String, String> args = Map.of("P_X => 1); --", "1");

    assertThatThrownBy(() -> repository.rows("PRC_REP015", args))
        .isInstanceOf(IllegalArgumentException.class);
    verifyNoInteractions(jdbc);
  }

  @Test
  @DisplayName("org unit name: the register header's lookup, none for all districts")
  @SuppressWarnings("unchecked")
  void orgUnitName() {
    JdbcTemplate jdbc = mock(JdbcTemplate.class);
    when(jdbc.query(org.mockito.ArgumentMatchers.eq("select org_unit_name from ORG_UNIT where ORG_UNIT_CODE = ?"),
        any(org.springframework.jdbc.core.RowMapper.class), org.mockito.ArgumentMatchers.eq("DPG")))
        .thenReturn(List.of(Map.of("ORG_UNIT_NAME", "Sample District")));
    ReportDataRepository repository = new ReportDataRepository(jdbc);

    assertThat(repository.orgUnitName("DPG")).containsExactly(Map.of("ORG_UNIT_NAME", "Sample District"));
    assertThat(repository.orgUnitName("")).isEmpty();
    assertThat(repository.orgUnitName(null)).isEmpty();
  }

  @Test
  @DisplayName("refuses anything but a plain package procedure name")
  void refusesOtherNames() {
    JdbcTemplate jdbc = mock(JdbcTemplate.class);
    ReportDataRepository repository = new ReportDataRepository(jdbc);

    assertThatThrownBy(() -> repository.rows("PRC_REP003(?); DROP", "1"))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> repository.rows(null, "1")).isInstanceOf(IllegalArgumentException.class);
    verifyNoInteractions(jdbc);
  }
}
