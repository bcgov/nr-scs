# AGENTS.md

Repository facts for automated coding assistants. Teams may edit or remove this file.

## Layout
- `backend/` (Java 21, Spring Boot, Maven; Oracle via PL/SQL packages), `frontend/` (Vite, React, Caddy); E2E suite in `frontend/e2e/`
- OpenShift templates (not Helm): `backend/openshift.deploy.yml`, `frontend/openshift.deploy.yml`. No database template: SCS uses the shared Oracle.
- Workflows: `.github/workflows/` (PR deploys via `reusable-deploy.yml`, smoke tests via `reusable-tests.yml`)

## Build, test, run
- Backend (`cd backend`): `mvn clean install` (regenerates OpenAPI code), `mvn test`, `SPRING_PROFILES_ACTIVE=local mvn spring-boot:run` (values in the gitignored `src/main/resources/application-local.yml`; keys listed in `backend/.env.example`)
- Frontend (`cd frontend`): `npm ci`, `npm start` (Vite on :3000, proxies `/api` to :8080), `npm run build`, `npm run lint`, `npm run test:unit`
- E2E (`cd frontend`): `npm run test:e2e` against a running local stack and seeded Oracle; see `frontend/e2e/README.md`
- Containers: `docker compose up` builds and runs both images (Oracle is external)
- Deploys to OpenShift run from GitHub Actions (PR open, merge), not from a workstation

## Shared actions
- Uses bcgov shared actions and workflows (`bcgov/action-*`, `bcgov/actions/*`, `bcgov/actions-openshift/*`, `bcgov/quickstart-openshift-helpers`). Use them as provided; don't copy or fork them.
- Never pin `@main`. Pin bcgov shared actions to a published release SHA with a `# vX.Y.Z` comment.

## Settings
- Automated agents must not change repository or organization settings. Settings changes are made by a person on the team (team-run setup scripts: see #2858).

## Technical overview

The rest of this file is the technical overview carried over from `bcgov-c/nr-scs` (the Polaris/WAR repo), updated for Spring Boot on OpenShift.

### Big picture
- SCS is a split app: a Java 21 Spring Boot backend in `backend/` and a React 19 + Vite frontend in `frontend/`, deployed as two containers.
- This repo is a modernization of the legacy Struts/Java/JSP SCS application; the original code is in `nr-scs-original/nr-scs-main/`.
- Backend is **Spring Boot (jar, embedded Undertow)**. Entry point: `backend/src/main/java/ca/bc/gov/nrs/scs/backend/ScsApiApplication.java`. Everything is one application context (the WAR's root/servlet split is gone).
- API requests live under `/api/*` (`ApiBasePathConfig` prefixes every `@RestController`). The SPA is served by the frontend's Caddy in deployed zones (falling back to `index.html` for client routes) and by Vite locally; both send only `/api` to the backend. The backend serves no SPA routes: any address it doesn't handle is a 404 in the `{ code, message }` shape (`GlobalApiExceptionHandler`), and `/` redirects to its placeholder `index.html`.

### Legacy modernization context
- legacy code is git ignored but should be saved locally by the developer under nr-scs-original/ for analysis and comparison while developing
- The legacy app is Struts 1 + Tiles + JSP: `nr-scs-original/nr-scs-main/src/main/webapp/WEB-INF/web.xml` maps `org.apache.struts.action.ActionServlet` to `*.do`, with flows defined in `WEB-INF/struts-config.xml` and `WEB-INF/tiles-defs.xml`.
- When recreating old behavior, trace the legacy chain `ui/action/` -> `ui/form/` -> `domain/bo/` -> `webapp/jsp/`; a representative example is `ui/action/reports/ScalerRegisterAction.java`, `ui/form/reports/ScalerRegisterForm.java`, `domain/bo/ScalerRegisterReportBo.java`, and `jsp/body/reports/scalerRegister.jsp`.
- Use `nr-scs-original/nr-scs-main/src/main/webapp/jsp/common/scsMenu.jsp` to recover original menu labels and grouping when modern navigation looks incomplete.
- Use `nr-scs-original/nr-scs-main/src/main/webapp/WEB-INF/tiles-defs.xml` to understand legacy scaler/scale-site tabs and record subviews.
- Legacy “create” screens may live under `jsp/body/maintain/` rather than a `create/` folder; for example `createScaler.jsp` and `updateScaler.jsp` are both there.

### Backend patterns
- Treat `backend/src/main/resources/openapi/root.yaml` plus `openapi/paths/*.yaml` and `openapi/schemas/*.yaml` as the source of truth.
- Controllers typically implement generated interfaces, e.g. `backend/src/main/java/.../controller/ScalerController.java` implements `ScalerApi`.
- Normal backend flow is controller -> service -> repository -> Oracle PL/SQL package calls; see `ScalerController.java`, `ScalerService.java`, `ScalerRepository.java`.
- Writes, and reads with business logic in PL/SQL, go through the Oracle packages: `JdbcTemplate` + `CallableStatement` (`AbstractRepository`). The exceptions are Create Scaler, Delete Scaler and the scaler record's tab writes, which go through JPA as ports of the packages' `insert_rec` / `update_rec` / `delete_rec`: Summary, Appointments and Exams / Upgrades (`ScalerWriteRepository`), Performance Remarks (`PerformanceRemarkRepository`), Authorizations and their conditions / job functions / forest products / sites (`ScalerAuthorizationWriteRepository`), Check Scales and Summary Check Scales (`CheckScaleWriteRepository`, shared with the scale site's screens) and risk assessments (`RiskQuestionnaireWriteRepository`, shared with scale sites). Their write-side base is `AbstractJpaWriteRepository`: inserts are `persist` + `flush` then detach, updates and deletes are JPQL bulk statements, and a constraint violation becomes `DuplicateKeyException` (unique) or `DataIntegrityViolationException`, as `JdbcTemplate` translated the package's. Those procedures were plain DML with no revision-count check, and the logic lives in the tables' `BEFORE INSERT OR UPDATE` triggers, which still fire. So the entities (`entity/scaler/`, `entity/`) write only the columns the packages wrote. They leave the ids, the licence number, the timestamps, `revision_count` (and the triggers' other columns, e.g. a remark's `logged_userid`) to the triggers, and read the keys back (`@TriggerAssigned`). The user columns are `UserStampedEntity`'s (`stampUser`), and the trigger-set timestamps and revision count, mapped read-only for the reads, are `AuditedEntity`'s. View entities read only through `Tuple` projections carry no getters. The re-selects that stayed on the packages (an authorization's `select_rec`, the association lists its delete is driven by) still do. Before porting another write, read its package and the table's trigger. Port the package's logic into Java, and never duplicate what a trigger sets. Other writes (the scale site's own screens, maintenance screens, letters through `SCS_CRYSTAL_REPORTS_PKG`) still go through the packages.
- Read-only search screens use Spring Data JPA, as nr-cbr's searches do: an `@Immutable` entity on the view (`entity/`), a bare `Repository` + `JpaSpecificationExecutor` (no save/delete), and a Specification for the criteria (`specification/`), paged, sorted and counted in the database. Example: Client search — `ClientViewEntity`, `ClientViewRepository`, `ClientSearchSpecifications`, `ClientService`; tested against H2 with `@DataJpaTest` (`ClientSearchJpaTest`). Scaler search follows it (`ScalerSearchEntity`, `ScalerSearchService`, `ScalerSearchJpaTest`); its view `SCS_QUERIES_SCALARS_VW` is not granted to the proxy account, so the entity is that view written out over the granted tables with `@Subselect` (checked row-for-row against the package on DEV). Scale site search too (`ScaleSiteSearchEntity`, `ScaleSiteSearchService`, `ScaleSiteSearchJpaTest`): its view `SCS_SCALE_SITE_SEARCH_VW` is granted, so the entity maps it directly (`@Table`), and the Scale Site # suggestions read it as well. The Mark Site Designation search (`MarkSiteDesignationSearchEntity` on `SCS_HAUL_MARK_AUTH_SRCH_VW`) and the scaler / scale site risk assessment searches (`*RiskAssessmentSearchEntity` on `SCS_RISK_SCALER_VW` / `SCS_RISK_SCALE_SITE_VW`) follow it; the risk assessment detail and its save paths still read through the package. Every Queries search takes `sortBy`/`sortDirection` lists (header multi-sort, no Primary/Secondary Sort selects) and pages in the database. This replaces package searches capped at MAXR rows, whose cap applied before their ORDER BY. `spring.jpa.hibernate.ddl-auto` stays `none`: SCS owns no tables.
- The scaler record's Summary tab reads through JPA (`ScalerReadRepository`; `ScalerRepository`'s `getScaler`, `getScalerSummaryCore`, `getScalerSummaryLicenceTypes`, `getScalerSummaryStatus`, `getScalerAddress` and `getScalerTombstone` delegate to it): a port of the package calls, held to them. It reads the same granted views (`SCS_SCALER_TOMBSTONE_VW`, `SCS_SCALER_VW`, `SCS_SLCT_SLCD_LOV_VW`, `SCS_SCALER_LICENSE_STATUS_VW`, `SCS_SCALER_ADDRESS_VW`; `@Immutable` entities in `entity/`) and the four scaler tables, matches the licence with `LIKE` as `search_recs` did (`=` for `select_rec`), sorts as the calls' sort codes did and takes the first row where they did. It reads results with `getResultList()`, never `getResultStream()` (a stream reads the cursor lazily, and outside a transaction Oracle has closed the ResultSet by then: ORA-17010; `NoResultStreamTest` enforces it). It selects into `Tuple` projections, never managed entities, because package writes over JDBC in the same transaction must be visible to the read that follows. The other scaler tabs' reads follow it, one `*ReadRepository` per JDBC repository, whose read methods delegate to it: Appointments, Exams / Upgrades, Performance Remarks (`select_rec` / `search_recs` on their tables), the Authorizations list's base rows (`SCALER_AUTHORIZATION`, its `STATUS` sort kept against `SYSDATE`; the sites and letter still come from the packages), Check Scales and Summary Check Scales (`SCS_CHECK_SCALE_SUMMARY_VW`, `SCS_SUMMARY_CHECK_SCALE_VW`) and Risk Rating (`SCS_RISK_SUMMARY_VW`). The Check Scales statistics (`scs_calc_check_scale_pkg`) are a computation and stay in PL/SQL. `AbstractJpaReadRepository` holds what they share: `Where` (the packages' `LIKE` / `=` criteria, added only for a given value), `first`, and the JDBC mappers' timestamp conversions (`utc`, `wallClock`). When porting another read, do the same: read the package body and the view, keep its `LIKE` / `NVL` semantics, sort and first-row behaviour.
- Code tables (`THE.*_CODE`, `SCALER_APPOINTMENT_TYPE`, `SCALER_TRAINING_TYPE`) are read through Hibernate too: `@Immutable` entities in `entity/code/` extending `CodeTableEntity`, one generic query in `CodeTableRepository` (rows in effect now, by description), cached with `@Cacheable` in `LovService` (Caffeine, 24 h, `CacheConfig`). Static-LOV table keys map to entities in `CodeTable`; add a table there, not a package call. Maintenance screens that write a code table through its package must `@CacheEvict` the matching cache (see `AppointmentTypeService`, `ExamUpgradeService`). Region/district, the grading-code and species/product/grade cross-references and authorization templates are not code tables and still come from their view packages (`LovRepository`).
- One transaction manager covers both: `JpaTransactionManager` (`DataSourceConfig`), which also binds the JdbcTemplate connection, so a `@Transactional` method mixing the two is one Oracle transaction.
- Embedded reports: all thirteen report definitions render in-process with JasperReports 6.21, as nr-cbr does. That is the four letters (`service/report/EmbeddedLetterRenderer`, through `LetterService`) and the nine reports (`EmbeddedReportRenderer`, through `ReportService`). Both formats are produced: PDF, and XLS with POI's `JRXlsExporter`, served as `application/vnd.ms-excel` like the server's. Templates are `backend/src/main/resources/reports/SCS_REP0xx*.jrxml`, the legacy report server's own (`scs-legacy/trunk/source/jasper-server`), with the logo in `reports/images/`. They carry no SQL: `ReportDataRepository` calls `SCS_CRYSTAL_REPORTS_PKG` in named notation, with exactly the arguments the server's `queryString` passed (so the procedures' defaults still apply), and passes rows as maps. `ReportRenderer.fit` matches columns to fields case-insensitively and converts values to the field's class, as the server's JDBC data source did. A subreport goes to its parent as `SRn_REPORT` + `SRn_ROWS`, where `SRn_ROWS` is either the rows or a key-to-rows function the template calls per row. Per-row procedure calls (Scaler Register's `PRC_REP005_SUB`, `PRC_REP026_SUB`) are prefetched four at a time. The registers' "main rows filtered by key" subreports get the rows already fetched, grouped by key. Fills over 2,000 rows page out to a swap file (`JRSwapFileVirtualizer`), and XLS starts a new sheet every 65,000 rows. `REPORTS_EMBEDDED` (`reports.embedded`) lists the definitions rendered this way, all thirteen by default. Drop one to send it back to the report server (`JasperServerClient`). The templates name Arial, which `jasperreports_extension.properties` draws as the bundled Liberation Sans (`resources/fonts/`). `jasperreports.properties` turns on legacy text measuring so wrapped text lays out as the server's did.
- DB writes commonly pass the authenticated user from `SecurityContextHolder`; see `ScalerRepository.currentUserId()`.
- Keep API errors in the OpenAPI shape `{ code, message }` via `backend/src/main/java/.../exception/GlobalApiExceptionHandler.java`.
- `backend/generated/` is disposable generator output and should not be committed; if you promote a generated class into `src/main/java`, add it to `backend/generated/.openapi-generator-ignore`.
- `ScsApiApplication.main` calls `OracleTlsCompatibility.allowRsaKeyExchange()` before Spring starts: the shared Oracle database accepts only `TLS_RSA_WITH_AES_256_CBC_SHA`, which Java 21.0.12+ disables. Without it every connection fails with `ORA-17967 ... handshake_failure`. Keep the runtime on Java 21 (pinned in `renovate.json`) until the database offers ECDHE ciphers.
- Declare any `BeanPostProcessor` `@Bean` method `static` (see `WebConfig.methodValidationPostProcessor`). A non-static one instantiates its config class early, and whatever that class injects is created before the auto-proxy creators exist, losing `@Transactional` and method-security proxies. Startup logs `BeanPostProcessorChecker` warnings when this happens; there should be none.

### Backend workflow
- Backend config is `backend/src/main/resources/application.yml`; every deploy-time value is an environment variable (documented in `backend/.env.example`). Local credentials go in a gitignored `application-local.yml` or `backend/.env`, never in `application.yml`.
- The DB is a HikariCP pool (`config/DataSourceConfig.java`, bean `scsDataSource`) built from `spring.datasource.*`: Oracle over TCPS in deployed zones (trust store from the init container in `backend/openshift.deploy.yml`), or `DATABASE_URL` for a plain-TCP local/E2E database.
- Local runs sign in through BC Gov SSO like every deployed zone (dev `KEYCLOAK_*` values, `http://localhost:3000/authCallback` registered on the CSS integration). Mock auth (`SECURITY_JWT_ENABLED=false`) exists only for the E2E suite and is refused at startup unless `APP_ENVIRONMENT` is `LOCAL` or `DEV`; never set those on OpenShift.
- From `backend/`, use `mvn clean install` to regenerate/build OpenAPI-backed code, `mvn test` for tests, and `mvn spring-boot:run` to run locally.

### Frontend patterns
- Routes are declared in `frontend/src/routes/routePaths.tsx`
- The side nav shows only the pages released to the business for testing: `RELEASED_NAV_PATHS` in `frontend/src/routes/navigation.ts`, applied by `LayoutSideNav` before the permission filter. Every entry is released at present (the set is built from the whole menu); to hide pages again, set it to an explicit list of paths, and release a page by adding its path there. Hidden pages keep their routes, so they still open by URL and from in-page links. `VITE_SHOW_ALL_NAV=true` (`frontend/.env.local`) shows the whole menu, for local work and the E2E suite.
- If a React page’s behavior is unclear, inspect the matching legacy JSP/action first; current page titles, field labels, and sort options often mirror those screens closely.
- Protected pages are wrapped in `frontend/src/routes/ProtectedRoute.tsx`; sign-in goes through `frontend/src/services/keycloak.ts` (oidc-client-ts).
- App-wide providers are composed in `frontend/src/main.tsx` (React Query, preferences, theme, notifications, page title, auth); add cross-cutting state there.
- Service calls are centralized in `frontend/src/services/`; `frontend/src/services/APIs.ts` derives the API base path from `frontend/src/utils/appBasePath.ts` (`/api` in Vite dev mode, context-relative in bundled mode).
- Preserve the offline/PWA request flow in `frontend/src/config/pwa/` rather than bypassing it for cached or queued requests.
- Reports are a full-stack pattern: pages build payloads, call a service, then preview a Blob or queue email; see `frontend/src/pages/Reports/ScalerRegister/index.tsx`, `frontend/src/services/reports.service.ts`, and `backend/src/main/java/.../service/ReportService.java`.
- Pages follow nr-cbr's layouts. The page-level classes are in `styles/_cbr-layout.scss`: `record-page__tabs` / `record-page__pane` for the grey pane, `criteria-grid` / `criteria-actions` for search and report criteria, and `page-title-actions`. Record pages follow nr-cbr's Structure page; the Scaler record (`pages/View/Scaler`) is the example. Each has a "Scaler 1234"-style title with a breadcrumb, and icon tabs over the grey pane. Each section is a `components/core/RecordCard`: an icon and title, its Add/Edit action in the header as a tertiary button, then the content. Show fields as `ReadOnlyField`s in `record-card__fields` (four columns). Put tables in `record-card__table-scroll`, with row actions as ghost Edit / danger--ghost Delete. Show an empty list as a `record-card__empty` sentence. The shared `AuthorizationsTabShell` (`card`) and `RiskRatingTabView` (`cardIcon`) draw cards only when asked, so pages that haven't opted in keep the old flat panels.
- Editing follows nr-cbr: edit in place, with no edit modal and no separate edit page.
  - A card's header carries "Edit {card title}" (tertiary, small, Edit icon), hidden while editing.
  - Clicking it turns the card's values into its form, in the same card: `.record-edit` (grey inputs, the card's grid).
  - Under the fields, at the right: Cancel (tertiary, small) and Save changes (primary, small, "Saving…").
  - Example: the Scaler record's Summary (`SummaryTab` and `ScalerEditForm`, `ScalerForm layout="inline"`).
  - Old `/…/edit/:id` routes open the view with the editor open.
  - Row edits in lists and delete confirmations stay dialogs.
  - A page whose Edit covers the whole page puts Edit in the title bar; in edit mode the title bar shows only Cancel / Save changes.
- Delete never sits inside an edit form or a record's view/edit dialog.
  - A record opened from a table row (a tab's list, a maintenance list) is deleted from that row: an Actions column, last, with Edit (ghost, sm, Edit icon) and Delete (danger--ghost, sm, TrashCan), each behind its permission, and no column for a role holding neither (`PerformanceRemarksTab`, `components/Maintenance/MaintenanceRowActions`).
  - A record reached from a search is deleted from its search result row, as nr-cbr's Site Search deletes a site: `SearchResultsTable`'s `renderRowActions` gives an "Actions" column, last and unsorted, drawn only for a role that may delete, with Delete (danger--ghost, sm, TrashCan) → a confirm `Dialog` worded as nr-cbr's site delete ("Delete scaler" / "Are you sure you would like to delete scaler 0001? This cannot be undone."; Cancel and Delete held while it runs) → a success toast and the search re-run, or an error toast with the server's reason (`notify`). The server checks first and refuses with a 409 naming what blocks the delete (`ScalerDeleteBlockers`), the foreign keys only as the backstop. Scaler is the example (`pages/Queries/Scalers/useScalerDelete`); its record page has no Delete.
  - A record page (authorizations, Check Scale, MSD, inspections) has Delete in its title bar: `danger--tertiary`, md, TrashCan, last in `page-title-actions`. Record pages have no Back button; the breadcrumb is the way back, and other title actions are tertiary with an icon.
- A record's audit trail (UC-SYS-005) is `components/core/AuditFields`, in place of legacy's "Who Did It" popup. It shows Created On, Created By, Updated On and Updated By as cells of the record card's own field grid, placed last, with no divider and no Revision Count. Use `layout="standalone"` where the values are not in a card grid (the dialogs). Times are in Pacific time. It shows to IDIR users only, and is hidden while the card is being edited.
- A link that opens another record in a new tab is `components/core/ExternalLink` (nr-cbr's): a trailing launch icon, `target="_blank"`, `rel="noopener noreferrer"` and a visually-hidden "(opens in a new tab)". `PermissionLink` / `ScalerLicenceLink` take `newTab`; the check scale tables' licence # columns use it. A new tab carries no breadcrumb trail.
- Breadcrumbs follow the way the user came (`context/breadcrumbTrail`).
  - Every `PageTitle` shows the trail its page was reached with, or its own default crumbs, and publishes "that trail + this page", including the current `?tab=`.
  - `PermissionLink` (and so `ScaleSiteLink` / `ScalerLicenceLink`) carries the trail in the link's state automatically. Buttons that leave a record for another page use `useTrailNavigate()`.
  - Use those for new record-to-record links, not a plain `<a href>` or `useNavigate`.
  - `useTabRouting` keeps the trail across tab switches.
  - A search used as a picker dialog renders `PageTitle trail={false}`.
- Dialogs follow nr-cbr (its MonitorDialog / DestructiveModal) through `components/core/Dialog`.
  - It is a Carbon Modal with no Carbon footer, which doesn't close on an outside click and puts focus in its first field.
  - Variants: `form` (about 60% wide), `confirm` (small) and `wide` (a search picker).
  - Fields go in `scs-dialog__fields`, and a comment in `scs-dialog__wide`.
  - `DialogActions` holds the buttons, bottom-right: Cancel (tertiary), then Add / Save (primary), or Delete (danger) in a confirm with "Are you sure you want to delete this record?".
  - Don't use `window.confirm`.
  - Adding a check scale from a record (Add Check Scale) opens the create form in a dialog on that record; the Create-menu route keeps the page.
  - Adding an authorization from a record is not a dialog: "Add Authorization" goes to the "Add Scaler Authorization" / "Add Scale Site Authorization" page, prefilled (`?scalerLicenceNo=` / `?scaleSiteIdNmbr=`), through `useTrailNavigate`, so its breadcrumb and Cancel lead back to the record and tab, and the new record keeps that trail.
- The Scaler Authorization, Scale Site Authorization and Mark Site Designation create pages ("Add …") are one step: every section shows at once (no "Add Conditions" step), their lists and mandatory conditions load with the page, Scale Sites shows only while District Wide is No, and Save validates the whole form in one pass (errors inline, the banner only for API failures). `pages/authorizations/useCreatePageExit` holds their Cancel and post-save navigation.
- Statuses show as chips: `components/core/StatusTag`, with colours from `utils/statusTag.ts`, keyed on the status as nr-cbr's `siteStatus`/`inspectionStatus` are. Valid/Active is green; Expired/Cancelled is red; Suspended is magenta; anything unknown is grey.
- Coded dropdowns use `components/core/FormSelect` (Carbon `Select`; `options: {value, text}[]`, `onChange(value)`), or `DistrictSelect` for Reg / Dist. The Scaler form (`components/Form/ScalerForm`) is the worked example.
  - Placeholder: the blank option reads "Select…" in forms. Search filters pass their own `placeholder` ("Any district", "All").
  - Retired values: a value no longer among `options` (an expired code, an obsolete org unit) shows as a disabled, selected "{retiredText ?? value} (no longer available)" option with a warning, not as a blank. Pass the record's name as `retiredText` (`DistrictSelect` drops an "OBSOLETE - " prefix). Pass `optionsReady={false}` while the list loads.
  - Validate on save with `selectFieldError(value, currentOptions, { label, noun? })` from `utils/selectOptions`, which uses `isCurrentOption`: "{Label} is required." / "{Label} is no longer available. Choose a current {noun}.". For Reg / Dist, `useCurrentDistricts()` gives the option list from DistrictSelect's cached query; pass `ready ? options : undefined`.
  - Asterisks follow the rule: `requiredLabelIf(required, text)` (`utils/requiredLabel`), with `required` taken from the same function the form validates with (see `computeRequiredKeys` in `ScalerForm/logic.ts`). Label a section that is optional right now "(optional)".
  - Backend: every save that takes an org unit or a code-table code calls `service/ReferenceDataValidator`. Use `requireCurrentDistrict` / `requireCurrentCode(CodeTable, …)` to throw, or `check…` plus `throwIfAny` to collect errors. They throw `FieldValidationException`, a 400 `VALIDATION_ERROR` whose `fieldErrors[]` the form maps onto its inputs. Example: `ScalerService.validateReferenceData`.
- Runtime routing/base-path behavior is driven by `frontend/src/utils/appBasePath.ts`; the app is served from `/` in every zone, with API calls to `/api` (Vite's `BASE_URL` is the fallback).

### Frontend workflow
- Dev server is on port 3000 and proxies `/api` to `http://localhost:8080`.
- From `frontend/`, common commands are `npm install`, `npm start`, `npm run build`, `npm run lint`, `npm run test:unit`, `npm run test:browser`, and `npm run test:e2e`.
- One `npm install` in `frontend/` covers the app *and* the Playwright E2E suite in `frontend/e2e/` — that suite has no `package.json` of its own (see "End-to-end (E2E) suite" below).
- Use the `@` alias for `./src`; import ordering is enforced by `frontend/eslint.config.js`.

### End-to-end (E2E) suite (`frontend/e2e/`)
- A **BDD** suite: `.feature` files under `frontend/e2e/features/` are the executable spec; `playwright-bdd` (`bddgen`) compiles them into native Playwright tests against the step layer in `frontend/e2e/steps/`. Read `frontend/e2e/README.md` before touching it — it carries the stack start-up order, the seeded Oracle Docker image, and the seed patches.
- **It is not a separate npm package.** Its two deps (`@playwright/test`, `playwright-bdd`) and all its scripts live in `frontend/package.json`; run everything from `frontend/`. Each script passes `--config e2e/playwright.config.ts`, and both Playwright and playwright-bdd resolve relative paths against that config's directory, so generated output stays under `e2e/`.
- Commands (all from `frontend/`): `npm run test:e2e` (everything except `@generation`), `npm run test:e2e:generation` (real Jasper renders, `--workers=1`, **must** stay serial), `npm run test:e2e:all` (both), `npm run test:e2e:headed` / `:ui`, `npm run e2e:bddgen`, `npm run typecheck:e2e`, `npm run e2e:report`.
- It runs against an **already-running** stack — it starts no servers. Bring up the Docker Oracle DB, then the backend on `:8080`, then the frontend on `:3000` with `VITE_MOCK_USER=true`, in that order.
- **Playwright never type-checks** (esbuild strips types). `npm run typecheck:e2e` is the only static gate over `steps/`, `pages/`, `fixtures/`, `preflight/` — run it before a PR.
- Edit `features/` and `steps/`; `e2e/.features-gen/` is regenerated output and is git-ignored. After editing a `.feature`, re-run `npm run e2e:bddgen` — a bare `npx playwright test` reuses the stale generated spec.
- `eslint.config.js` deliberately ignores `e2e/`: it is Node-side test code with its own tsconfig and conventions, gated by `typecheck:e2e` instead.
- Per-UC coverage and defects are tracked **inside each UC folder** (`features/<domain>/<uc>/coverage.md` + `defects.md`), not in a central list — that keeps parallel authoring conflict-free. Legends: `e2e/coverage-guide.md`, `e2e/defects-guide.md`.
- The use-case Gherkin these scenarios are grounded in lives in the team's private planning repository; the suite cites use cases and slices by ID (e.g. `UC-RSK-006-S05`).

### Testing gotchas
- Backend controller tests use standalone MockMvc and must mirror `WebConfig`’s `ObjectMapper` modules (`JsonNullableModule`, `JavaTimeModule`); see `backend/src/test/java/ca/bc/gov/nrs/scs/backend/controller/ScalerControllerTest.java`.
- Generated backend models use `JsonNullable`; forgetting that in tests or manual serialization is a common failure.
- Frontend tests are split between node and browser Vitest projects; browser tests rely on DOM shims in `frontend/src/config/tests/setup-browser.ts`.

### Repository Structure

- **`frontend/`**: React + TypeScript SPA. Uses **Vite** for build and development.
- **`frontend/e2e/`**: Playwright + BDD end-to-end suite (not a separate npm package — see above).
- **`backend/`**: Spring Boot REST API (`scs-backend` jar, container built from `backend/Dockerfile`).
- **`backend/openshift.deploy.yml`, `frontend/openshift.deploy.yml`**: OpenShift templates applied by `.github/workflows/reusable-deploy.yml`.

### Authentication and Authorization (BC Gov SSO / Keycloak, roles from FAM)

Migrated from FAM/Cognito following nr-cbr's pattern.

### Frontend Integration
- **oidc-client-ts**: `frontend/src/services/keycloak.ts` runs Authorization Code + PKCE against the realm (`VITE_KEYCLOAK_URL`, `VITE_KEYCLOAK_CLIENT_ID`), with `kc_idp_hint` `azureidir` (IDIR) / `bceidbusiness`. The redirect is `<origin>/authCallback`, handled by `pages/AuthCallback`; every zone's exact URL must be registered on the CSS integration. The API gets the **access** token.
- **Session expiry** (nr-cbr's flow): `userToken()` renews the access token before each call and, if it cannot be renewed (the Keycloak session timed out), ends the session — clears it and returns to sign-in — rather than sending the call unsigned (`context/auth/refreshSession.ts`). Any 401 does the same when a session is stored (`services/APIs.ts`). `components/SessionTimeout` warns after 20 minutes idle and signs out at 25 ("Stay logged in" renews); the landing page then says why ("You've been logged out").
- **Runtime Config**: `config.js` (`window.config`), merged over `import.meta.env` by `src/env.ts`. Written at container start by `frontend/docker-entrypoint.sh` from the Deployment's env vars; locally the values come from `.env.local`.
- **Mock Auth (E2E only)**: `VITE_MOCK_USER=true` in `frontend/.env.local`, honoured only by the Vite dev server; see `frontend/e2e/README.md`.

### Backend Security
- **JWT Validation**: `JWTService` validates the Keycloak access token: signature against `<KEYCLOAK_ISSUER_URI>/protocol/openid-connect/certs`, issuer, and `azp` == `KEYCLOAK_CLIENT_ID` (the realm is shared, so issuer + signature alone do not prove the token was minted for SCS). Identity: `idir_user_guid` / `bceid_user_guid` (principal), `idir_username` / `bceid_username` (audit user id, never a GUID). The CSS integration must map these into the access token.
- **Roles**: Authorities are extracted from `client_roles` (plus `resource_access.<client-id>.roles`, minus FAM `FAM:` bookkeeping entries) and matched against the eleven `SCS_` roles in `constants/Roles.java`. FAM delivers the two external roles client-scoped, in its `<ROLE>_FOREST_CLIENT-<clientNumber>` format (e.g. `SCS_OWNER_FOREST_CLIENT-00001074`); the base role becomes the authority and the client number becomes data scope. Only that format is accepted (`JWTService.scopedClientNumber`, `authUtils.ts`): a bare `<ROLE>_<clientNumber>` grants nothing.
- **Permissions**: each role is expanded into functional permissions (`constants/Permissions.java`) by `security/RolePermissions.java`, in the two authentication filters. Permissions are granted as additional authorities alongside the roles.
- **Enforcement, two layers**:
  1. `SecurityConfig.java` gates `/api/**` on holding *any* recognized role — a coarse gate only.
  2. `@RequiresPermission(Permissions.X)` on **every** controller handler decides what that role may do. `ControllerAuthorizationConventionTest` fails the build if a handler is un-annotated, names an unknown permission, or gates a write on a read permission — which is what makes the coarse gate safe.
- **Data scoping** is separate from all of the above: `security/ClientScopeInterceptor` refuses a client-restricted (external) caller any record outside their forest client, on every endpoint taking `scalerLicenceNo`/`scaleSiteIdNmbr`.
- **A Scale Site Owner sees other people's scalers as licence numbers only** (business decision 2026-12-15, privacy): the licence numbers of scalers with an in-force authorization at the owner's sites, and nothing else about them. Its own client's scaler (an owner who is personally a licensed scaler) is listed in full and opens with its Summary tab only, as in legacy (no address cards, no Exams / Upgrades): it holds `SCALER_READ` for that, and `ClientScopeGuard` refuses it every other scaler record. Scaler licence links render as plain text for an owner except its own row on the Scalers page; the Scalers search returns licence-only rows and takes the licence # criterion alone (`ScalerSearchService`, `OwnerAuthorizedScalers`), the Scalers page lists them straight away with no search form, and the Authorized Scalers tab drops the scaler's name. The Clients and Scalers pages likewise list a client-restricted user's (owner or Industry Scaler) own client and own scaler straight away, with no search form, under a "Client" / "Scaler" heading that names the client. `SecurityContextUtils.seesScalerLicencesOnly()` / `authUtils.seesScalerLicencesOnly()` decide it. Don't show an owner a scaler's name, address or other details anywhere.
- **Frontend**: `context/auth/permissions.ts` mirrors the same matrix; `ProtectedRoute` takes a required permission, `routes/navigation.ts` entries carry one, and `components/PermissionGate` hides in-page controls.
- **Enabled roles**: **all eleven.** The roll-out is complete — there is no longer a "recognized but welcome-only" state, and a role reaching only the welcome page is now a bug rather than a waiting state (`RolePermissionsTest.RollOutComplete` asserts it). `SCS_SYS_ADMIN` is not a hand-authored column at all — it maps straight to `ALL_PERMISSIONS`. The other ten take one of three shapes:
  1. **its own list** — `SCS_INDUSTRY_SCALER`, `SCS_OWNER`, `SCS_CHECK_SCALER`, `SCS_CE_TECHNICIAN`;
  2. **a shared list** — `readOnlyInternalColumn()` for `SCS_CLERICAL` / `SCS_REGIONAL_MANAGER`, and `scalingManagerColumn()` for `SCS_DIST_SCALING_MANAGER` / `SCS_REGIONAL_SCALING_MANAGER`, because §3 gives each group identical cells (the `(dist)` / `(rgn)` / `(ltd)` qualifiers that differ are org-unit *breadth*, not permissions);
  3. **a shared list plus one** — `SCS_DIST_MANAGER` is the read-only list ∪ `SCALER_LICENCE_CANCEL`, which §4 gives it and the others not; `SCS_BRANCH_SYS_SUPPORT` is the read-only list ∪ `CHECK_SCALE_QUERY`, legacy parity (legacy granted it `checkScaleView`; business decision 2026-12-14).
- **Where the reasoning lives**: `security/RolePermissions.java`. Every column has a javadoc recording its §3 cells, the §3-vs-§4 conflicts it resolves, and the legacy evidence used — `MenuUtils` role→menu maps and the `webade:ifUserCanPerformAction` gates in `scsMenu.jsp` decided several of them. Read the column before changing it.
- **Scaler record tabs** (legacy `ui/taglib/Tab.java` drew a tab only for a role holding its `action_lnk.sql` action): every internal role sees all of them, as in legacy; the Scale Site Owner only Summary, on its own scaler, as in legacy; the Industry Scaler all of them, Risk Rating included — legacy withheld that one, but the client's 2026-09-02 spec grants this role read on its own scaler's risk assessments.
- **Risk assessment follows the record it hangs off**, not §3 — the matrix has one risk row and no scaler-subject row at all, so an assessment is treated as another tab and takes the level the role holds on that record's other tabs (full read → query/read; any tab create/update/delete → create/update). **Withheld from the two external roles**: the assessment search and read-by-id are keyed on `riskQuestionnaireId`, so `ClientScopeInterceptor` cannot scope them and an external caller could read any client's assessment by id. `ClientScopeInterceptorTest` fails the build on exactly that, and the class javadoc lists the four endpoints and the scoping work needed to lift the restriction.

### Key Technical Components

- **Startup Warmup**: `WarmUpService.java` primes the database connection pool.
- **JWKS Warmup**: `JWTService.java` eagerly fetches and caches the realm's public keys on startup.
- **Logging**: Spring Boot default logging; levels in `application.yml` (`APP_LOG_LEVEL` for `ca.bc.gov.nrs.scs`).

### OpenAPI + AI Workflow (Backend)

This project uses OpenAPI as the contract and OpenAPI Generator to produce Java API interfaces and model classes.

### Utility and helper reuse guidelines

- Before adding any new utility/helper function, first search `backend/src/main/java` (especially `util/`, `service/`, and `repository/`) for an existing implementation with the same or near-identical behavior.
- Small shared backend helper functions should generally go into `backend/src/main/java/ca/bc/gov/nrs/scs/backend/util/SCSUtils.java` first (for example: blank checks, trim/uppercase normalization, `JsonNullable` unwraps, and date-order validation).
- Prefer reusing or extending an existing shared helper when the logic is an exact or low-level primitive match before introducing any new helper name.
- Do **not** create a new helper with slightly different naming if the behavior already exists; align on the existing shared primitive instead.
- Do **not** create a new utility class for every new concern. Split helpers out of `SCSUtils` only after a persistent, cohesive pattern emerges and the extracted class clearly improves discoverability.
- If you promote a repeated local helper into a shared utility, update the existing call sites in the same slice when practical so duplication does not remain half-migrated.
- Goal: avoid helper proliferation and semantic drift so the codebase does not accumulate duplicate normalization/validation utilities that later require cleanup refactors.

### 1. Goals
- Keep the OpenAPI spec (`root.yaml` + split YAML files) as the **source of truth**.
- Generate stubs/models locally via Maven (`backend/generated/`).
- Only "promote" generated files to hand-maintained source in `backend/src/main/java` when necessary.
- Avoid duplicate class errors by using `backend/generated/.openapi-generator-ignore` for promoted files.

### 2. Standard Workflow
1.  **Draft**: Create new `paths/*.yaml` or `schemas/*.yaml` files based on PL/SQL or business requirements.
2.  **Integrate**: Reference the new files in `backend/src/main/resources/openapi/root.yaml`.
3.  **Generate**: Run `mvn clean install` in the `backend` folder.
4.  **Promote (Optional)**: If custom annotations or complex manual changes are needed, move files from `backend/generated/src/main/java/...` to `backend/src/main/java/...`.
5.  **Ignore**: If promoted, add the file path to `backend/generated/.openapi-generator-ignore` (relative to the `generated` folder).
6.  **Implement**: Create a controller that implements the generated interface and adds the service/repository logic.

### 3. Commit Rules
- **Commit**: YAML spec files, promoted Java code, controller/service implementations.
- **Do NOT Commit**: Anything under `backend/generated/` (these are ignored by Git).

### Troubleshooting

- **Blank Screen**: Ensure `getAppBasePath()` is returning `/` (the app is served from the root in every zone).
- **401 Unauthorized**: the backend's `KEYCLOAK_ISSUER_URI` / `KEYCLOAK_CLIENT_ID` must equal the frontend's `VITE_KEYCLOAK_URL` / `VITE_KEYCLOAK_CLIENT_ID` (the backend logs the `azp` it rejected).
- **404 on Refresh**: Caddy falls back to `index.html` for any path that is not a file and not under `/api` (`frontend/Caddyfile`).
