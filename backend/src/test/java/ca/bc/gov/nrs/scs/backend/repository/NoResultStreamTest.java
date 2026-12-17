package ca.bc.gov.nrs.scs.backend.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * No JPA query reads its results as a stream. {@code getResultStream()} reads the cursor lazily, and
 * outside a transaction (the record reads run without one) Hibernate releases the connection as soon as the
 * statement has run, so on Oracle the ResultSet is closed before the first row is read: ORA-17010 "Closed
 * ResultSet". H2 does not reproduce that, and {@code @DataJpaTest} runs every test in a transaction, so the
 * repository tests cannot catch it. Use {@code getResultList()}.
 */
class NoResultStreamTest {

  @Test
  void noMainSourceCallsGetResultStream() throws IOException {
    try (Stream<Path> sources = Files.walk(Path.of("src/main/java"))) {
      List<Path> offenders = sources
          .filter(path -> path.toString().endsWith(".java"))
          .filter(NoResultStreamTest::callsGetResultStream)
          .toList();
      assertThat(offenders).as("use getResultList(), not getResultStream()").isEmpty();
    }
  }

  private static boolean callsGetResultStream(Path path) {
    try {
      return Files.readString(path).contains(".getResultStream(");
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }
}
