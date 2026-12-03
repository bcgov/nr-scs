package ca.bc.gov.nrs.scs.backend.entity;

import java.io.Serializable;
import java.util.Objects;

/** {@link ClientViewEntity}'s identity: client number + location code. */
public class ClientViewId implements Serializable {

  private String clientNumber;
  private String clientLocnCode;

  public ClientViewId() {
    // JPA
  }

  public ClientViewId(String clientNumber, String clientLocnCode) {
    this.clientNumber = clientNumber;
    this.clientLocnCode = clientLocnCode;
  }

  @Override
  public boolean equals(Object other) {
    if (this == other) {
      return true;
    }
    if (!(other instanceof ClientViewId that)) {
      return false;
    }
    return Objects.equals(clientNumber, that.clientNumber)
        && Objects.equals(clientLocnCode, that.clientLocnCode);
  }

  @Override
  public int hashCode() {
    return Objects.hash(clientNumber, clientLocnCode);
  }
}
