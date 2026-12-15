package ca.bc.gov.nrs.scs.backend.security;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.sanitizeForLog;

import static ca.bc.gov.nrs.scs.backend.util.SCSUtils.trimToNull;

import ca.bc.gov.nrs.scs.backend.constants.Roles;
import ca.bc.gov.nrs.scs.backend.exception.ForbiddenException;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteAuthorizedScalerRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScaleSiteRepository;
import ca.bc.gov.nrs.scs.backend.repository.ScalerRepository;
import ca.bc.gov.nrs.scs.backend.util.SCSUtils;
import java.time.LocalDate;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Resolves the forest client that owns a scaler or scale site and refuses a client-restricted caller
 * anything outside their own. The one place that knows how to get from a record id to its client.
 *
 * <p>Used by {@link ClientScopeInterceptor} for the ~34 endpoints addressed by
 * {@code scalerLicenceNo}/{@code scaleSiteIdNmbr}, and directly by the few services whose endpoint
 * identifies a record by some other id and so cannot be covered from the path (the scaler- and
 * scale-site-authorization detail reads, and the inspection reads and writes, which reach their record
 * through the authorization's or inspection's own scaler/site).
 *
 * <p>Every method is a no-op for internal (unrestricted) users, so callers need no guard of their own.
 *
 * <h2>Scope is per role, not one predicate for every external caller</h2>
 *
 * <table border="1">
 *   <caption>Which records a client-restricted role reaches</caption>
 *   <tr><th></th><th>Scalers</th><th>Scale sites</th></tr>
 *   <tr><td>{@link Roles#SCS_INDUSTRY_SCALER}</td>
 *       <td>their own client's <b>only</b></td>
 *       <td>their own client's, <b>plus</b> any site one of its scalers is authorized at</td></tr>
 *   <tr><td>{@link Roles#SCS_OWNER}</td>
 *       <td>their own client's <b>only</b></td>
 *       <td>their own client's <b>only</b></td></tr>
 * </table>
 *
 * <p>The industry scaler's bridge is {@code roles-permissions.md} §4's "view scale sites they are
 * authorized to scale at": an industry scaler employed by one company is routinely authorized at sites
 * owned by another.
 *
 * <p><b>The owner reaches its own client's scaler record, and no other.</b> The business decided on
 * 2026-12-15 that a Scale Site Owner may see only the <i>licence number</i> of the scalers currently
 * authorized at its sites — what the public Harvest Billing System page shows — and nothing else about
 * them: a scaler is a person, and their name, address and exam history are personal information. So the
 * Scalers search lists those licence numbers and nothing more ({@code ScalerSearchService}), and this
 * guard refuses their records, the one authorized at the owner's own site included. The owner's OWN
 * scaler record (an owner who is personally a licensed scaler) is its own data and opens like the
 * Industry Scaler's (decided 2026-12-15). This replaces the 2026-08-20 rule that let an owner open the
 * full record of any scaler authorized at one of its sites.
 *
 * <p><b>A caller holding both roles gets the industry scaler's reach</b>, because the scope is resolved
 * per role and unioned. That is wider than either role alone, and wide enough to combine one role's
 * permission with the other's reach — the owner's {@code SCALE_SITE_SUMMARY_READ} on a site reached by
 * the industry scaler's authorization bridge, say. FAM delivers one external role per account today, so nothing
 * exercises it. Closing it properly means resolving scope per <i>permission</i> rather than per role
 * (the interceptor knows the handler, so it can read its {@code @RequiresPermission}); that is a
 * larger change and is deliberately left until an account needs both.
 */
@Component
public class ClientScopeGuard {

  private static final Logger LOGGER = LoggerFactory.getLogger(ClientScopeGuard.class);

  private static final String DENIED = "You do not have access to this record.";

  private final ScalerRepository scalerRepository;
  private final ScaleSiteRepository scaleSiteRepository;
  private final ScaleSiteAuthorizedScalerRepository authorizedScalerRepository;

  public ClientScopeGuard(
      ScalerRepository scalerRepository,
      ScaleSiteRepository scaleSiteRepository,
      ScaleSiteAuthorizedScalerRepository authorizedScalerRepository) {
    this.scalerRepository = scalerRepository;
    this.scaleSiteRepository = scaleSiteRepository;
    this.authorizedScalerRepository = authorizedScalerRepository;
  }

  /**
   * Refuses (403) unless the given scaler belongs to the caller's forest client. An unknown licence
   * number is refused too rather than reported missing — see {@link ClientScopeInterceptor} for why a
   * restricted caller gets no existence oracle.
   */
  public void assertScalerInScope(String scalerLicenceNo) {
    if (!SecurityContextUtils.isClientRestricted()) {
      return;
    }
    var summary = scalerRepository.getScalerSummaryCore(scalerLicenceNo);
    if (summary == null) {
      LOGGER.warn("Client-restricted caller requested unknown scaler '{}' — denying.",
          sanitizeForLog(scalerLicenceNo));
      throw new ForbiddenException(DENIED);
    }
    assertScalerRecordInScope(scalerLicenceNo, summary.clientNumber());
  }

  /**
   * {@link #assertScalerInScope} for a caller that has already loaded the scaler and so knows its forest
   * client: the same rule, without re-reading the row to find out.
   *
   * <p>Every client-restricted role reaches its own client's scaler and no other — the owner's licence
   * numbers of the scalers at its sites are a listing, not access to their records.
   */
  public void assertScalerRecordInScope(String scalerLicenceNo, String recordClientNumber) {
    if (!SecurityContextUtils.isClientRestricted()) {
      return;
    }
    if (SecurityContextUtils.currentUserClientNumber().equals(recordClientNumber)) {
      return;
    }
    if (LOGGER.isWarnEnabled()) {
      LOGGER.warn("Client-restricted caller refused scaler '{}'.", sanitizeForLog(scalerLicenceNo));
    }
    throw new ForbiddenException(DENIED);
  }

  /**
   * Refuses (403) unless the caller's forest client owns the scale site, or — for a
   * {@link Roles#SCS_INDUSTRY_SCALER} — has a scaler authorized to scale at it.
   *
   * <p>The second case is what makes roles-permissions.md §4's "view scale sites they are authorized
   * to scale at" work: an industry scaler employed by one company is routinely authorized at sites
   * owned by another, so owner-only scoping would deny exactly the records the role exists to read.
   * Legacy applied no client scoping here at all (see {@code auth-access-scope-design.md}); this keeps
   * SEC-7's deep-link protection while restoring the intended access. It is withheld from the owner
   * on purpose — see the role table on this class.
   */
  public void assertScaleSiteInScope(String scaleSiteIdNmbr) {
    if (!SecurityContextUtils.isClientRestricted()) {
      return;
    }
    var summary = scaleSiteRepository.getScaleSiteSummaryCore(scaleSiteIdNmbr);
    if (summary == null) {
      LOGGER.warn("Client-restricted caller requested unknown scale site '{}' — denying.",
          sanitizeForLog(scaleSiteIdNmbr));
      throw new ForbiddenException(DENIED);
    }

    String callerClient = SecurityContextUtils.currentUserClientNumber();
    if (callerClient.equals(summary.ownerClientNumber())) {
      return;
    }
    if (SecurityContextUtils.hasRole(Roles.SCS_INDUSTRY_SCALER)
        && isAuthorizedAtSite(callerClient, scaleSiteIdNmbr)) {
      return;
    }
    throw new ForbiddenException(DENIED);
  }

  /**
   * {@link #assertScaleSiteInScope} for a service guard that must run <b>before</b> the record's own
   * not-found check, so a restricted caller cannot use the id as an existence oracle.
   *
   * <p>Pass the site of the record just loaded, or {@code null} when it was not found. A null site
   * refuses a restricted caller (403, indistinguishable from another client's record) and is a no-op
   * for an internal user, whose {@code requireFound} then reports the 404 it should. That reproduces
   * for id-addressed endpoints the 403-before-404 behaviour {@link ClientScopeInterceptor} gets for
   * free by running before the handler.
   */
  public void assertRecordSiteInScope(String scaleSiteIdNmbr) {
    if (!SecurityContextUtils.isClientRestricted()) {
      return;
    }
    if (trimToNull(scaleSiteIdNmbr) == null) {
      LOGGER.warn("Client-restricted caller requested a record that does not exist — denying "
          + "rather than reporting it missing.");
      throw new ForbiddenException(DENIED);
    }
    assertScaleSiteInScope(scaleSiteIdNmbr);
  }

  /**
   * {@link #assertScalerInScope} for a service guard that must run before the record's own not-found
   * check. Same contract as {@link #assertRecordSiteInScope}, on the scaler side.
   */
  public void assertRecordScalerInScope(String scalerLicenceNo) {
    if (!SecurityContextUtils.isClientRestricted()) {
      return;
    }
    if (trimToNull(scalerLicenceNo) == null) {
      LOGGER.warn("Client-restricted caller requested a record that does not exist — denying "
          + "rather than reporting it missing.");
      throw new ForbiddenException(DENIED);
    }
    assertScalerInScope(scalerLicenceNo);
  }

  /**
   * Whether any scaler of {@code clientNumber} holds a currently in-force authorization at the site.
   * Two bounded queries intersected on licence number. Only reached when the client does not own it.
   *
   * <p>Both must read a view that sees <i>every</i> row, never one built for a search or display screen:
   * a row those drop is indistinguishable here from "not authorized". See each repository method.
   */
  private boolean isAuthorizedAtSite(String clientNumber, String scaleSiteIdNmbr) {
    Set<String> clientLicences = scalerRepository.listLicenceNumbersForClient(clientNumber);

    if (clientLicences.isEmpty()) {
      LOGGER.warn("Client '{}' has no scalers — cannot be authorized at site '{}'.",
          sanitizeForLog(clientNumber), sanitizeForLog(scaleSiteIdNmbr));
      return false;
    }

    LocalDate today = LocalDate.now(SCSUtils.BC_ZONE);
    return authorizedScalerRepository.listAuthorizationCoverageForSite(scaleSiteIdNmbr).stream()
        .filter(coverage -> coverage.isInForce(today))
        .map(coverage -> trimToNull(coverage.scalerLicenceNo()))
        .anyMatch(licence -> licence != null && clientLicences.contains(licence));
  }
}
